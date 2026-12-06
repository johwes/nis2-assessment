"use strict";

// NIS-042: redhat-mapper.js pure core logic (SPEC 6, FR-R2 + FR-R3).
// Acceptance: gap detection and product ranking, with unit tests for ties
// and N/A. Uses node --test only, no network, no external DOM library.

const { describe, it } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const ROOT = path.resolve(__dirname, "..");

function read(rel) {
  return fs.readFileSync(path.join(ROOT, rel), "utf8");
}

function loadJson(rel) {
  return JSON.parse(fs.readFileSync(path.join(ROOT, rel), "utf8"));
}

function loadMapper() {
  const sandbox = { console };
  sandbox.window = sandbox;
  sandbox.globalThis = sandbox;
  sandbox.self = sandbox;
  vm.createContext(sandbox);
  vm.runInContext(read("js/redhat-mapper.js"), sandbox, { filename: "js/redhat-mapper.js" });
  assert.ok(sandbox.NIS2 && sandbox.NIS2.redhatMapper, "redhat-mapper.js must expose NIS2.redhatMapper");
  return sandbox.NIS2.redhatMapper;
}

// Results come from a vm sandbox whose Array/Object prototypes differ from
// this realm's, so strict deepEqual fails across realms. Round-tripping
// through JSON normalises prototypes (same pattern as scoring.test.js).
function plain(value) {
  return JSON.parse(JSON.stringify(value));
}

function tinyBank() {
  return {
    domains: [
      {
        id: "d1",
        questions: [{ id: "qa", prompt: "A" }, { id: "qb", prompt: "B" }, { id: "qc", prompt: "C" }]
      }
    ]
  };
}

function tinyCatalogue() {
  return {
    solutions: {
      "p-a": {
        name: "Product A",
        layer: "Platform",
        tagline: "A",
        capabilities: ["cap-a"],
        evidenceGenerated: ["ev-a"],
        ecosystemIntegrations: [],
        lifecycle: "ga",
        status: "proposed"
      },
      "p-b": {
        name: "Product B",
        layer: "Platform",
        tagline: "B",
        capabilities: ["cap-b"],
        evidenceGenerated: ["ev-b"],
        ecosystemIntegrations: [],
        lifecycle: "ga",
        status: "proposed"
      }
    },
    questionMappings: [
      { questionId: "qa", coverage: "redhat_core", solutionIds: ["p-a"], howItHelps: "helps A", confidence: "high", status: "proposed" },
      { questionId: "qb", coverage: "redhat_core", solutionIds: ["p-a", "p-b"], howItHelps: "helps both", confidence: "high", status: "proposed" },
      { questionId: "qc", coverage: "out_of_scope", solutionIds: [], howItHelps: "Governance responsibility.", confidence: "high", status: "proposed" }
    ]
  };
}

describe("NIS-042 hygiene (SPEC 2.5, NFR-6)", () => {
  it("stays a classic script with no fetch/innerHTML", () => {
    const code = read("js/redhat-mapper.js");
    assert.doesNotMatch(code, /^\s*import\s+/m, "no ES import syntax (SPEC 2.5)");
    assert.doesNotMatch(code, /^\s*export\s+(default|const|let|var|function|class|\{)/m, "no ES export syntax");
    assert.doesNotMatch(code, /fetch\s*\(/, "no fetch() for data");
    assert.doesNotMatch(code, /innerHTML/, "no innerHTML (NFR-6)");
  });

  it("exposes the mapper API", () => {
    const mapper = loadMapper();
    for (const name of [
      "DEFAULT_TARGET",
      "normalizeResponse",
      "isApplicable",
      "isAnswered",
      "scoreOf",
      "normalizeTarget",
      "extractResponses",
      "mappingById",
      "findGaps",
      "rankProducts",
      "analyze"
    ]) {
      assert.ok(mapper[name] !== undefined, `mapper must expose ${name}`);
    }
  });

  it("index.html loads redhat-mapper.js as a classic script", () => {
    const html = read("index.html");
    assert.ok(html.includes('src="js/redhat-mapper.js"'), "must load js/redhat-mapper.js");
    assert.doesNotMatch(html, /type\s*=\s*["']module["']/);
  });
});

describe("NIS-042 gap detection (FR-R2: applicable question with score < target)", () => {
  it("empty and malformed inputs yield no gaps without throwing", () => {
    const mapper = loadMapper();
    assert.deepEqual(plain(mapper.findGaps(null, null, {}, 3.0)), []);
    assert.deepEqual(plain(mapper.findGaps(tinyBank(), tinyCatalogue(), {}, 3.0)), []);
    assert.deepEqual(plain(mapper.findGaps(tinyBank(), tinyCatalogue(), null, 3.0)), []);
    assert.deepEqual(plain(mapper.findGaps("bogus", "bogus", "bogus", "bogus")), []);
  });

  it("maps only gaps: unanswered and at/above-target questions are excluded", () => {
    const mapper = loadMapper();
    const gaps = plain(mapper.findGaps(
      tinyBank(),
      tinyCatalogue(),
      { qa: { score: 1 }, qb: { score: 3 }, qc: { score: 0 } },
      3.0
    ));
    const ids = gaps.map((g) => g.questionId);
    // qb scores 3.0 == target: gap is zero, not a gap (FR-R2 is score < target).
    assert.deepEqual(ids, ["qc", "qa"]);
    // Sorted by gap desc: qc (3.0) before qa (2.0).
    assert.deepEqual(gaps.map((g) => g.gap), [3.0, 2.0]);
    for (const g of gaps) {
      assert.ok(g.score < g.target, `${g.questionId}: gap must satisfy score < target`);
    }
  });

  it("excludes N/A answers even when their stored score is low (FR-A6)", () => {
    const mapper = loadMapper();
    const gaps = plain(mapper.findGaps(
      tinyBank(),
      tinyCatalogue(),
      {
        qa: { score: 0, na: true, naJustification: "outsourced" },
        qb: { score: 1 }
      },
      3.0
    ));
    assert.deepEqual(gaps.map((g) => g.questionId), ["qb"]);
    assert.equal(mapper.isApplicable({ score: 0, na: true }), false);
    assert.equal(mapper.isAnswered({ score: 0, na: true }), false);
    assert.equal(mapper.scoreOf({ score: 0, na: true }), null);
  });

  it("ignores unknown response ids and attaches mapping detail", () => {
    const mapper = loadMapper();
    const gaps = plain(mapper.findGaps(
      tinyBank(),
      tinyCatalogue(),
      { qa: { score: 0 }, "no-such-question": { score: 0 } },
      3.0
    ));
    assert.deepEqual(gaps.map((g) => g.questionId), ["qa"]);
    assert.equal(gaps[0].coverage, "redhat_core");
    assert.deepEqual(gaps[0].solutionIds, ["p-a"]);
    assert.ok(gaps[0].howItHelps.length > 0, "gap must carry howItHelps for the per-gap view");
  });

  it("accepts bare numbers and an export wrapper, and ignores computed (SPEC 3.2)", () => {
    const mapper = loadMapper();
    const bare = plain(mapper.findGaps(tinyBank(), tinyCatalogue(), { qa: 0, qb: 2 }, 3.0));
    assert.deepEqual(bare.map((g) => g.questionId), ["qa", "qb"]);
    const wrapped = plain(mapper.findGaps(
      tinyBank(),
      tinyCatalogue(),
      { responses: { qa: { score: 0 } }, computed: { domainScores: { d1: 4 }, overall: 4 } },
      3.0
    ));
    assert.deepEqual(wrapped.map((g) => g.questionId), ["qa"]);
    assert.equal(wrapped[0].score, 0, "computed must be ignored; responses are recomputed");
  });

  it("falls back to the default target instead of throwing", () => {
    const mapper = loadMapper();
    assert.equal(mapper.normalizeTarget("bogus", 3.0), 3.0);
    assert.equal(mapper.normalizeTarget(99, 3.0), 3.0);
    const gaps = plain(mapper.findGaps(tinyBank(), tinyCatalogue(), { qa: { score: 1 } }, "bogus"));
    assert.equal(gaps[0].target, 3.0);
    assert.equal(gaps[0].gap, 2.0);
  });
});

describe("NIS-042 product ranking (FR-R3: count, then severity)", () => {
  it("ranks by gap count first, then by total gap severity", () => {
    const mapper = loadMapper();
    // p-a closes qa (gap 3) and qb (gap 1): count 2, total 4.
    // p-b closes only qb (gap 1): count 1.
    const gaps = mapper.findGaps(
      tinyBank(),
      tinyCatalogue(),
      { qa: { score: 0 }, qb: { score: 2 } },
      3.0
    );
    const ranked = plain(mapper.rankProducts(gaps, tinyCatalogue()));
    assert.equal(ranked.length, 2);
    assert.equal(ranked[0].solutionId, "p-a");
    assert.equal(ranked[0].gapCount, 2);
    assert.equal(ranked[0].totalGap, 4.0);
    assert.equal(ranked[1].solutionId, "p-b");
    assert.equal(ranked[1].gapCount, 1);
  });

  it("breaks severity ties deterministically by solutionId", () => {
    const mapper = loadMapper();
    const catalogue = tinyCatalogue();
    // Both products close exactly one gap of severity 2: tie on (1, 2.0).
    const gaps = [
      { questionId: "qa", domainId: "d1", gap: 2.0, score: 1, coverage: "redhat_core", solutionIds: ["p-b"] },
      { questionId: "qb", domainId: "d1", gap: 2.0, score: 1, coverage: "redhat_core", solutionIds: ["p-a"] }
    ];
    const ranked = plain(mapper.rankProducts(gaps, catalogue));
    assert.equal(ranked.length, 2);
    assert.deepEqual(ranked.map((r) => r.solutionId), ["p-a", "p-b"]);
    // Reversed input order must give the same stable order.
    const flipped = plain(mapper.rankProducts([...gaps].reverse(), catalogue));
    assert.deepEqual(flipped.map((r) => r.solutionId), ["p-a", "p-b"]);
  });

  it("prefers higher total severity when counts tie", () => {
    const mapper = loadMapper();
    const catalogue = tinyCatalogue();
    const gaps = [
      { questionId: "qa", domainId: "d1", gap: 3.0, score: 0, coverage: "redhat_core", solutionIds: ["p-a"] },
      { questionId: "qb", domainId: "d1", gap: 1.0, score: 2, coverage: "redhat_core", solutionIds: ["p-b"] }
    ];
    const ranked = plain(mapper.rankProducts(gaps, catalogue));
    assert.deepEqual(ranked.map((r) => r.solutionId), ["p-a", "p-b"]);
    assert.ok(ranked[0].totalGap > ranked[1].totalGap);
  });

  it("carries capabilities and evidence, and drops unknown solutions", () => {
    const mapper = loadMapper();
    const catalogue = tinyCatalogue();
    const gaps = [
      { questionId: "qa", domainId: "d1", gap: 2.0, score: 1, coverage: "redhat_core", solutionIds: ["p-a", "p-ghost"] }
    ];
    const ranked = plain(mapper.rankProducts(gaps, catalogue));
    assert.equal(ranked.length, 1);
    assert.equal(ranked[0].solutionId, "p-a");
    assert.deepEqual(ranked[0].capabilities, ["cap-a"]);
    assert.ok(ranked[0].evidenceGenerated.includes("ev-a"), "ranked entry must show the evidence it generates");
    assert.equal(plain(mapper.rankProducts([], catalogue)).length, 0);
    assert.deepEqual(plain(mapper.rankProducts("bogus", catalogue)), []);
    assert.deepEqual(plain(mapper.rankProducts(gaps, null)), []);
  });

  it("N/A answers never reach the ranking (end-to-end)", () => {
    const mapper = loadMapper();
    const catalogue = tinyCatalogue();
    const withoutNa = plain(mapper.findGaps(tinyBank(), catalogue, { qa: { score: 0 }, qb: { score: 0 } }, 3.0));
    const withNa = plain(mapper.findGaps(
      tinyBank(),
      catalogue,
      { qa: { score: 0 }, qb: { score: 0, na: true, naJustification: "x" } },
      3.0
    ));
    assert.equal(withoutNa.length, 2);
    assert.equal(withNa.length, 1);
    const ranked = plain(mapper.rankProducts(withNa, catalogue));
    assert.deepEqual(ranked.map((r) => r.solutionId), ["p-a"]);
    assert.equal(ranked[0].gapCount, 1);
  });
});

describe("NIS-042 integration with the real bank and catalogue", () => {
  it("finds only true gaps and ranks them per SPEC 6", () => {
    const mapper = loadMapper();
    const bank = loadJson("data/nis2-assessment.json");
    const catalogue = loadJson("data/redhat-solutions.json");
    // Answer every question 1 with target 3: every question is a gap of 2.
    const responses = {};
    for (const domain of bank.domains) {
      for (const question of domain.questions) {
        responses[question.id] = { score: 1 };
      }
    }
    const result = plain(mapper.analyze(bank, catalogue, responses, 3.0));
    const { gaps, rankedProducts } = result;
    const total = bank.domains.reduce((n, d) => n + d.questions.length, 0);
    assert.equal(gaps.length, total);
    for (const g of gaps) {
      assert.ok(g.score < g.target);
      assert.ok(g.gap > 0);
    }
    assert.ok(rankedProducts.length > 0, "some products must rank when everything is a gap");
    for (let i = 1; i < rankedProducts.length; i++) {
      const prev = rankedProducts[i - 1];
      const cur = rankedProducts[i];
      const ordered =
        prev.gapCount > cur.gapCount ||
        (prev.gapCount === cur.gapCount && prev.totalGap > cur.totalGap) ||
        (prev.gapCount === cur.gapCount && prev.totalGap === cur.totalGap && prev.solutionId <= cur.solutionId);
      assert.ok(ordered, `ranking must be sorted at index ${i}: ${prev.solutionId} before ${cur.solutionId}`);
    }
    // Ecosystem/out-of-scope gaps carry no solutionIds, so they never rank.
    for (const entry of rankedProducts) {
      assert.ok(entry.gapCount >= 1);
      assert.ok(entry.capabilities.length >= 1, `${entry.solutionId}: capabilities must be shown (FR-R3)`);
      assert.ok(entry.evidenceGenerated.length >= 1, `${entry.solutionId}: evidence must be shown (FR-R3)`);
    }
  });

  it("analyze() reports no warnings for the shipped catalogue", () => {
    const mapper = loadMapper();
    const bank = loadJson("data/nis2-assessment.json");
    const catalogue = loadJson("data/redhat-solutions.json");
    const result = plain(mapper.analyze(bank, catalogue, { "1-1-policy-security": { score: 0 } }, 3.0));
    assert.deepEqual(result.unmappedQuestionIds, []);
    assert.deepEqual(result.warnings, []);
    assert.equal(result.totalGaps, result.gaps.length);
  });

  it("Acme Telco sample surfaces all 5 Red Hat Lightwell gaps and validated-package claims", () => {
    const mapper = loadMapper();
    const bank = loadJson("data/nis2-assessment.json");
    const catalogue = loadJson("data/redhat-solutions.json");
    const acme = loadJson("data/samples/acme-telco.json");

    const result = plain(mapper.analyze(bank, catalogue, acme.responses, acme.metadata.targetBaseline));
    assert.deepEqual(result.unmappedQuestionIds, []);
    assert.deepEqual(result.warnings, []);

    const lightwell = result.rankedProducts.find((p) => p.solutionId === "rh-lightwell");
    assert.ok(lightwell, "Acme Telco must surface rh-lightwell in rankedProducts");
    assert.equal(lightwell.name, "Red Hat Lightwell");
    assert.equal(lightwell.status, "verified");
    assert.equal(catalogue.solutions["rh-lightwell"].docsUrl, "https://www.redhat.com/en/lightwell");

    const expectedGaps = [
      "5-1-supply-chain-policy",
      "6-2-secure-development",
      "6-6-patch-management",
      "6-9-malware-protection",
      "6-10-vulnerability-disclosure",
    ];
    assert.equal(lightwell.gapCount, expectedGaps.length);
    assert.equal(lightwell.totalGap, 10);
    const actualGapIds = lightwell.gaps.map((g) => g.questionId).sort();
    assert.deepEqual(actualGapIds, [...expectedGaps].sort());

    const caps = lightwell.capabilities.join(" ");
    assert.match(caps, /Validated repository/i);
    assert.match(caps, /Remediated repository/i);
    assert.match(caps, /Predisclosure repository/i);
    assert.match(caps, /SLSA L3/);
    assert.match(caps, /SBOMs \(CycloneDX\)/);
    assert.match(caps, /VEX\/CSAF/);
    assert.match(caps, /Clearinghouse/);

    const evidence = lightwell.evidenceGenerated.join(" ");
    assert.match(evidence, /SLSA L3 build provenance/);
    assert.match(evidence, /SBOMs \(CycloneDX\)/);

    const gapById = new Map(result.gaps.map((g) => [g.questionId, g]));
    for (const gap of lightwell.gaps) {
      assert.equal(gap.score, 1, `${gap.questionId} in Acme Telco should have score 1`);
      assert.equal(gap.gap, 2, `${gap.questionId} in Acme Telco should have gap 2`);
      const fullGap = gapById.get(gap.questionId);
      assert.ok(fullGap, `${gap.questionId} must appear in result.gaps`);
      assert.match(fullGap.howItHelps, /Lightwell/i, `${gap.questionId} howItHelps should explain Lightwell's role`);
    }
  });
});
