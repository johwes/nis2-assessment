"use strict";

// NIS-020: scoring.js pure functions (SPEC 6, FR-S1 + FR-S2).
// Acceptance: unit tests cover empty, partial, N/A and weighted cases.
// Uses node --test only, no network, no external DOM library.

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
  return JSON.parse(read(rel));
}

function loadScoring() {
  const sandbox = { console };
  sandbox.window = sandbox;
  sandbox.globalThis = sandbox;
  sandbox.self = sandbox;
  vm.createContext(sandbox);
  vm.runInContext(read("js/scoring.js"), sandbox, { filename: "js/scoring.js" });
  assert.ok(sandbox.NIS2 && sandbox.NIS2.scoring, "scoring.js must expose NIS2.scoring");
  return sandbox.NIS2.scoring;
}

function approx(actual, expected, epsilon) {
  assert.ok(
    typeof actual === "number" && Math.abs(actual - expected) <= (epsilon || 1e-9),
    `expected ${actual} to be within ${epsilon || 1e-9} of ${expected}`
  );
}

describe("NIS-020 hygiene (SPEC 2.5, NFR-6)", () => {
  it("stays a classic script with no fetch/innerHTML", () => {
    const code = read("js/scoring.js");
    assert.doesNotMatch(code, /^\s*import\s+/m, "no ES import syntax (SPEC 2.5)");
    assert.doesNotMatch(code, /^\s*export\s+(default|const|let|var|function|class|\{)/m, "no ES export syntax");
    assert.doesNotMatch(code, /fetch\s*\(/, "no fetch() for data");
    assert.doesNotMatch(code, /innerHTML/, "no innerHTML (NFR-6)");
  });

  it("exposes the scoring API", () => {
    const scoring = loadScoring();
    for (const name of [
      "mean",
      "normalizeResponse",
      "isApplicable",
      "isAnswered",
      "scoreOf",
      "normalizeTarget",
      "domainWeight",
      "domainScore",
      "computeDomainScores",
      "overallFromDomainScores",
      "computeOverall",
      "gapForScore",
      "questionGap",
      "computeGaps",
      "summarize",
    ]) {
      assert.ok(scoring[name] !== undefined, `scoring must expose ${name}`);
    }
  });

  it("index.html loads scoring.js as a classic script", () => {
    const html = read("index.html");
    assert.ok(html.includes('src="js/scoring.js"'), "must load js/scoring.js");
    assert.doesNotMatch(html, /type\s*=\s*["']module["']/);
  });
});

describe("NIS-020 empty case (SPEC 6)", () => {
  it("empty responses yield null domain scores and null overall", () => {
    const scoring = loadScoring();
    const bank = loadJson("data/nis2-assessment.json");
    const scores = JSON.parse(JSON.stringify(scoring.computeDomainScores(bank, {})));
    assert.equal(Object.keys(scores).length, 13);
    for (const id of Object.keys(scores)) {
      assert.equal(scores[id], null, `domain ${id} must be null when empty`);
    }
    assert.equal(scoring.computeOverall(bank, {}), null);
  });

  it("empty bank yields empty scores, null overall and no gaps without throwing", () => {
    const scoring = loadScoring();
    assert.deepEqual(JSON.parse(JSON.stringify(scoring.computeDomainScores(null, {}))), {});
    assert.equal(scoring.computeOverall(null, {}), null);
    assert.equal(JSON.stringify(scoring.computeGaps(null, {}, 3.0)), "[]");
    const summary = JSON.parse(JSON.stringify(scoring.summarize(null, {}, 3.0)));
    assert.equal(summary.overall, null);
    assert.equal(summary.total, 0);
    assert.equal(summary.unanswered, 0);
  });

  it("mean of nothing is null", () => {
    const scoring = loadScoring();
    assert.equal(scoring.mean([]), null);
    assert.equal(scoring.mean(null), null);
  });
});

describe("NIS-020 partial case (SPEC 6 FR-S1)", () => {
  it("domain score is the mean of answered questions; unanswered are excluded", () => {
    const scoring = loadScoring();
    const bank = loadJson("data/nis2-assessment.json");
    const q = bank.domains[0].questions;
    const responses = {
      [q[0].id]: { score: 1, notes: "" },
      [q[1].id]: { score: 3, notes: "" },
    };
    approx(scoring.domainScore(bank.domains[0], responses), 2.0);
    // Other domains have no answers.
    assert.equal(scoring.domainScore(bank.domains[1], responses), null);
    const scores = scoring.computeDomainScores(bank, responses);
    approx(scores[bank.domains[0].id], 2.0);
    assert.equal(scores[bank.domains[1].id], null);
  });

  it("overall is the weighted mean over non-null domains", () => {
    const scoring = loadScoring();
    const bank = loadJson("data/nis2-assessment.json");
    const a = bank.domains[0].questions[0].id;
    const b = bank.domains[1].questions[0].id;
    const responses = { [a]: { score: 1 }, [b]: { score: 3 } };
    // Both domains weight 1.0: (1 + 3) / 2 = 2.
    approx(scoring.computeOverall(bank, responses), 2.0);
    // Partial: a single answered domain drives the overall.
    const single = { [a]: { score: 4 } };
    approx(scoring.computeOverall(bank, single), 4.0);
  });

  it("bare numbers and legacy shapes count as answered", () => {
    const scoring = loadScoring();
    assert.equal(scoring.isAnswered(2), true);
    assert.equal(scoring.isAnswered({ score: 0 }), true);
    assert.equal(scoring.isAnswered({ score: null }), false);
    assert.equal(scoring.isAnswered(null), false);
    assert.equal(scoring.scoreOf(3), 3);
    assert.equal(scoring.scoreOf({ score: 9 }), null);
  });
});

describe("NIS-020 N/A case (FR-A6)", () => {
  it("N/A entries are excluded from scores even when they keep a score", () => {
    const scoring = loadScoring();
    const bank = loadJson("data/nis2-assessment.json");
    const q = bank.domains[0].questions;
    const responses = {
      [q[0].id]: { score: 4, na: true, naJustification: "outsourced" },
      [q[1].id]: { score: 2, na: false, naJustification: "" },
    };
    assert.equal(scoring.isApplicable(responses[q[0].id]), false);
    assert.equal(scoring.isApplicable(responses[q[1].id]), true);
    assert.equal(scoring.isAnswered(responses[q[0].id]), false);
    assert.equal(scoring.scoreOf(responses[q[0].id]), null);
    approx(scoring.domainScore(bank.domains[0], responses), 2.0);
  });

  it("an all-N/A domain scores null and drops out of the overall", () => {
    const scoring = loadScoring();
    const bank = loadJson("data/nis2-assessment.json");
    const domain = bank.domains[0];
    const responses = {};
    for (const question of domain.questions) {
      responses[question.id] = { score: 0, na: true, naJustification: "out of scope" };
    }
    assert.equal(scoring.domainScore(domain, responses), null);
    assert.equal(scoring.computeOverall(bank, responses), null);
    assert.equal(scoring.computeGaps(bank, responses, 3.0).length, 0);
  });

  it("N/A entries never appear in the ranked gap list", () => {
    const scoring = loadScoring();
    const bank = loadJson("data/nis2-assessment.json");
    const q1 = bank.domains[0].questions[0].id;
    const q2 = bank.domains[0].questions[1].id;
    const gaps = JSON.parse(
      JSON.stringify(
        scoring.computeGaps(
          bank,
          { [q1]: { score: 0, na: true, naJustification: "x" }, [q2]: { score: 0 } },
          3.0
        )
      )
    );
    assert.equal(gaps.length, 1);
    assert.equal(gaps[0].questionId, q2);
  });
});

describe("NIS-020 weighted case (SPEC 6 overall)", () => {
  it("domainWeight defaults to 1.0 for missing or invalid weights", () => {
    const scoring = loadScoring();
    assert.equal(scoring.domainWeight({}), 1.0);
    assert.equal(scoring.domainWeight({ weight: 0 }), 1.0);
    assert.equal(scoring.domainWeight({ weight: -2 }), 1.0);
    assert.equal(scoring.domainWeight({ weight: "x" }), 1.0);
    assert.equal(scoring.domainWeight({ weight: 2.5 }), 2.5);
  });

  it("overall respects custom domain weights", () => {
    const scoring = loadScoring();
    const bank = {
      domains: [
        { id: "a", weight: 3, questions: [{ id: "qa" }] },
        { id: "b", weight: 1, questions: [{ id: "qb" }] },
      ],
    };
    const responses = { qa: { score: 0 }, qb: { score: 4 } };
    // (3*0 + 1*4) / 4 = 1.
    approx(scoring.computeOverall(bank, responses), 1.0);
    const scores = scoring.computeDomainScores(bank, responses);
    approx(scoring.overallFromDomainScores(scores, bank), 1.0);
    // Equal weights would give 2; weights must change the result.
    const flat = {
      domains: [
        { id: "a", weight: 1, questions: [{ id: "qa" }] },
        { id: "b", weight: 1, questions: [{ id: "qb" }] },
      ],
    };
    approx(scoring.computeOverall(flat, responses), 2.0);
  });
});

describe("NIS-020 gaps (FR-S2: gap = max(0, target - score), sorted desc)", () => {
  it("gap is floored at zero for scores at or above target", () => {
    const scoring = loadScoring();
    assert.equal(scoring.gapForScore(1, 3.0), 2.0);
    assert.equal(scoring.gapForScore(3, 3.0), 0);
    assert.equal(scoring.gapForScore(4, 3.0), 0);
    assert.equal(scoring.gapForScore(null, 3.0), null);
    assert.equal(scoring.questionGap({ score: 0, na: true }, 3.0), null);
  });

  it("computeGaps sorts by gap descending with a stable tie-break", () => {
    const scoring = loadScoring();
    const bank = loadJson("data/nis2-assessment.json");
    const a = bank.domains[0].questions[0].id;
    const b = bank.domains[0].questions[1].id;
    const c = bank.domains[1].questions[0].id;
    const gaps = JSON.parse(
      JSON.stringify(scoring.computeGaps(bank, { [a]: { score: 0 }, [b]: { score: 3 }, [c]: { score: 1 } }, 3.0))
    );
    assert.equal(gaps.length, 3);
    assert.deepEqual(
      gaps.map((g) => g.gap),
      [3.0, 2.0, 0]
    );
    assert.equal(gaps[0].questionId, a);
    assert.equal(gaps[0].target, 3.0);
    // Zero-gap entries are kept (floored) so the table can show strengths.
    assert.equal(gaps[2].questionId, b);
  });

  it("invalid targets fall back to the default instead of throwing", () => {
    const scoring = loadScoring();
    assert.equal(scoring.normalizeTarget("bogus", 3.0), 3.0);
    assert.equal(scoring.normalizeTarget(99, 3.0), 3.0);
    assert.equal(scoring.normalizeTarget(2.5, 3.0), 2.5);
    assert.equal(scoring.gapForScore(1, "bogus"), 2.0);
  });

  it("summarize bundles scores, gaps and counts consistently", () => {
    const scoring = loadScoring();
    const bank = loadJson("data/nis2-assessment.json");
    const total = bank.domains.reduce((n, d) => n + d.questions.length, 0);
    const q1 = bank.domains[0].questions[0].id;
    const summary = JSON.parse(
      JSON.stringify(scoring.summarize(bank, { [q1]: { score: 1 } }, 3.0))
    );
    assert.equal(summary.total, total);
    assert.equal(summary.answered, 1);
    assert.equal(summary.notApplicable, 0);
    assert.equal(summary.unanswered, total - 1);
    approx(summary.domainScores[bank.domains[0].id], 1.0);
    approx(summary.overall, 1.0);
    assert.equal(summary.gaps.length, 1);
    assert.equal(summary.gaps[0].gap, 2.0);
  });
});
