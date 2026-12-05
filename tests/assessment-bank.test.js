"use strict";

// NIS-010: Neutral assessment bank — 13 chapters, about 52 questions (one per
// ENISA section) from content-src/enisa-intermediate.json (NIS-006 output).
// Meets SPEC C-1, C-1a, C-2: Annex section refs, 5-level authored rubrics,
// ENISA-derived evidence, controlCategory. Uses node --test only.

const { describe, it } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const { validate } = require("../scripts/schema-validate");
const { BANNED_TERMS } = require("../content-src/author-assessment");

const ROOT = path.resolve(__dirname, "..");

function loadJson(rel) {
  return JSON.parse(fs.readFileSync(path.join(ROOT, rel), "utf8"));
}

const STABLE_ID_RE = /^[A-Za-z0-9][A-Za-z0-9_-]*$/;

describe("NIS-010 bank shape (SPEC C-1: 13 chapters, about 52 questions)", () => {
  it("data/nis2-assessment.json parses with framework, levels and targets", () => {
    const bank = loadJson("data/nis2-assessment.json");
    assert.equal(bank.schemaVersion, "1.2.0");
    assert.match(bank.framework, /ENISA/);
    assert.match(bank.framework, /2024\/2690/);
    assert.equal(bank.targets.important, 2.5);
    assert.equal(bank.targets.essential, 3.0);
    const levels = bank.maturityLevels.map((m) => m.level);
    assert.deepEqual(levels, [0, 1, 2, 3, 4]);
  });

  it("has 13 domains, chapters 1-13 in order with stable ids", () => {
    const bank = loadJson("data/nis2-assessment.json");
    assert.equal(bank.domains.length, 13);
    assert.deepEqual(
      bank.domains.map((d) => d.chapter),
      [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13]
    );
    const ids = new Set();
    for (const d of bank.domains) {
      assert.match(d.id, STABLE_ID_RE, `bad domain id: ${d.id}`);
      assert.ok(!ids.has(d.id), `duplicate domain id: ${d.id}`);
      ids.add(d.id);
      assert.ok(d.title && d.title.length > 3, `empty title for chapter ${d.chapter}`);
      assert.equal(d.weight, 1.0);
      assert.ok(Array.isArray(d.questions) && d.questions.length > 0);
    }
  });

  it("has about 52 questions, one per ENISA section", () => {
    const bank = loadJson("data/nis2-assessment.json");
    const intermediate = loadJson("content-src/enisa-intermediate.json");
    const total = bank.domains.reduce((n, d) => n + d.questions.length, 0);
    assert.ok(total >= 52 && total <= 54, `expected about 52 questions, got ${total}`);
    // One question per intermediate section (53 sections: 47 subsections + 6 groups).
    const sectionIds = new Set(intermediate.sections.map((s) => s.id));
    assert.equal(total, sectionIds.size, `one question per section: bank=${total} intermediate=${sectionIds.size}`);
  });

  it("every intermediate section maps to exactly one question (stable join keys)", () => {
    const bank = loadJson("data/nis2-assessment.json");
    const intermediate = loadJson("content-src/enisa-intermediate.json");
    const bySection = new Map();
    for (const d of bank.domains) {
      for (const q of d.questions) {
        const m = /^Annex (\d{1,2}\.\d{1,2})$/.exec(q.enisaRef);
        assert.ok(m, `enisaRef must be "Annex X.Y", got: ${q.enisaRef}`);
        assert.ok(!bySection.has(m[1]), `duplicate section coverage: ${m[1]}`);
        bySection.set(m[1], q);
        assert.equal(d.chapter, Number(m[1].split(".")[0]), `question ${q.id} in wrong chapter`);
      }
    }
    for (const s of intermediate.sections) {
      assert.ok(bySection.has(s.id), `section without a question: ${s.id}`);
    }
  });

  it("question ids are unique stable keys matching the schema pattern", () => {
    const bank = loadJson("data/nis2-assessment.json");
    const ids = new Set();
    for (const d of bank.domains) {
      for (const q of d.questions) {
        assert.match(q.id, STABLE_ID_RE, `bad question id: ${q.id}`);
        assert.ok(!ids.has(q.id), `duplicate question id: ${q.id}`);
        ids.add(q.id);
      }
    }
  });
});

describe("NIS-010 question content (SPEC C-1a, C-2)", () => {
  it("each question cites its Annex section, has a prompt and controlCategory", () => {
    const bank = loadJson("data/nis2-assessment.json");
    for (const d of bank.domains) {
      for (const q of d.questions) {
        assert.match(q.enisaRef, /^Annex \d{1,2}\.\d{1,2}$/, `bad enisaRef: ${q.id}`);
        assert.ok(q.prompt && q.prompt.length >= 20, `empty prompt: ${q.id}`);
        assert.ok(
          ["technical_core", "technical_ecosystem", "governance_physical"].includes(q.controlCategory),
          `bad controlCategory for ${q.id}: ${q.controlCategory}`
        );
      }
    }
  });

  it("each question has a 5-level rubric with distinct observable levels", () => {
    const bank = loadJson("data/nis2-assessment.json");
    for (const d of bank.domains) {
      for (const q of d.questions) {
        for (const level of ["0", "1", "2", "3", "4"]) {
          assert.ok(
            typeof q.rubric[level] === "string" && q.rubric[level].length >= 20,
            `rubric ${level} too short for ${q.id}`
          );
        }
        const levels = ["0", "1", "2", "3", "4"].map((l) => q.rubric[l].trim().toLowerCase());
        assert.equal(new Set(levels).size, 5, `rubric levels must be distinct for ${q.id}`);
        assert.ok(
          !/^Initial .+?: informal steps exist for some systems or teams/.test(q.rubric["1"]),
          `NIS-017: rubric must be control-specific (not generic template) for ${q.id}`
        );
      }
    }
  });

  it("NIS-017: each question carries 1-5 concise ENISA guidance bullets and non-fragmentary evidence", () => {
    const bank = loadJson("data/nis2-assessment.json");
    for (const d of bank.domains) {
      for (const q of d.questions) {
        assert.ok(
          Array.isArray(q.guidance) && q.guidance.length >= 1 && q.guidance.length <= 5,
          `${q.id}: expected 1-5 guidance bullets`
        );
        for (const g of q.guidance) {
          assert.ok(typeof g === "string" && g.length >= 25, `${q.id}: guidance bullet too short`);
          assert.ok(/^[A-Z]/.test(g), `${q.id}: guidance must start with an uppercase sentence: ${g}`);
          assert.ok(!/[,;:]$|\b(?:and|or)$/i.test(g), `${q.id}: guidance must not be a list fragment: ${g}`);
        }
        for (const e of q.auditEvidence) {
          assert.ok(!/[:;]$/.test(e), `${q.id}: auditEvidence must not end with colon/semicolon fragment: ${e}`);
        }
      }
    }
  });

  it("each question has 2-5 audit evidence items (SPEC C-2)", () => {
    const bank = loadJson("data/nis2-assessment.json");
    for (const d of bank.domains) {
      for (const q of d.questions) {
        assert.ok(Array.isArray(q.auditEvidence), `no auditEvidence for ${q.id}`);
        assert.ok(
          q.auditEvidence.length >= 2 && q.auditEvidence.length <= 5,
          `${q.id}: expected 2-5 evidence items, got ${q.auditEvidence.length}`
        );
        for (const item of q.auditEvidence) {
          assert.ok(typeof item === "string" && item.length >= 10, `empty evidence for ${q.id}`);
        }
        assert.equal(
          new Set(q.auditEvidence.map((e) => e.toLowerCase())).size,
          q.auditEvidence.length,
          `duplicate evidence for ${q.id}`
        );
      }
    }
  });

  it("evidence is adapted from the ENISA intermediate blocks (SPEC C-1a)", () => {
    const bank = loadJson("data/nis2-assessment.json");
    const intermediate = loadJson("content-src/enisa-intermediate.json");
    const haystack = intermediate.requirements
      .flatMap((r) => r.evidence)
      .map((e) => e.toLowerCase());
    for (const d of bank.domains) {
      for (const q of d.questions) {
        const hits = q.auditEvidence.filter((item) => {
          const probe = item.toLowerCase().slice(0, 60);
          return haystack.some((h) => h.includes(probe) || probe.includes(h.slice(0, 60)));
        });
        // Sections 7.1/9.1 carry a single ENISA block, so one verbatim hit plus
        // one authored implementation-record item is accepted; all other
        // sections must carry at least two ENISA-derived items.
        const minimum = q.id.startsWith("7-1-") || q.id.startsWith("9-1-") ? 1 : 2;
        assert.ok(
          hits.length >= minimum,
          `${q.id}: expected >=${minimum} ENISA-derived evidence items, got ${hits.length}`
        );
      }
    }
  });

  it("control categories split technical and governance per SPEC 1.3a", () => {
    const bank = loadJson("data/nis2-assessment.json");
    const counts = { technical_core: 0, technical_ecosystem: 0, governance_physical: 0 };
    for (const d of bank.domains) {
      for (const q of d.questions) {
        counts[q.controlCategory] += 1;
      }
    }
    const total = counts.technical_core + counts.technical_ecosystem + counts.governance_physical;
    assert.ok(counts.governance_physical / total >= 0.45, `governance share too low: ${JSON.stringify(counts)}`);
    assert.ok(counts.technical_core >= 15, `expected a strong technical core: ${JSON.stringify(counts)}`);
    assert.ok(counts.technical_ecosystem >= 2, `expected ecosystem items: ${JSON.stringify(counts)}`);
  });
});

describe("NIS-010 neutrality and contracts", () => {
  it("bank contains no vendor or product names", () => {
    const raw = fs.readFileSync(path.join(ROOT, "data/nis2-assessment.json"), "utf8");
    for (const term of BANNED_TERMS) {
      assert.ok(!raw.includes(term), `assessment bank must not contain: ${term}`);
    }
    // Scaffold-level terms (kept in sync with tests/scaffold.test.js).
    for (const term of ["Red Hat", "RedHat", "OpenShift", "Ansible", "RHEL"]) {
      assert.ok(!raw.includes(term), `assessment bank must not contain: ${term}`);
    }
  });

  it("bank validates against schemas/assessment.schema.json", () => {
    const schema = loadJson("schemas/assessment.schema.json");
    const bank = loadJson("data/nis2-assessment.json");
    const errors = validate(bank, schema);
    assert.deepEqual(errors, [], `schema errors: ${JSON.stringify(errors.slice(0, 3))}`);
  });

  it("generated classic-script bundle round-trips the JSON source", () => {
    const expected = loadJson("data/nis2-assessment.json");
    const code = fs.readFileSync(path.join(ROOT, "data/generated/nis2-assessment.js"), "utf8");
    assert.match(code, /NIS2_ASSESSMENT\s*=/);
    const factory = new Function(
      "window",
      "globalThis",
      code + "\nreturn window.NIS2_ASSESSMENT || globalThis.NIS2_ASSESSMENT;"
    );
    const fakeWindow = {};
    assert.deepEqual(factory(fakeWindow, fakeWindow), expected);
  });
});
