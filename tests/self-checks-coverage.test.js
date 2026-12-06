"use strict";

// NIS-092b: Populate Reality Check selfCheck for the remaining 49 questions.
// Mechanical coverage test: all 53 questions carry baseline[3] + optimised[1],
// >= 20 chars, zero neutrality hits, and the generated bundle is in sync.
// Uses node --test only.

const { describe, it } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const ROOT = path.resolve(__dirname, "..");

function loadJson(rel) {
  return JSON.parse(fs.readFileSync(path.join(ROOT, rel), "utf8"));
}

describe("NIS-092b selfCheck full coverage (53 questions x 4 checks = 212)", () => {
  it("every question carries baseline[3] + optimised[1] with >= 20 chars", () => {
    const bank = loadJson("data/nis2-assessment.json");
    const questions = bank.domains.flatMap((d) => d.questions);
    assert.equal(questions.length, 53, "bank must hold 53 questions");
    let total = 0;
    for (const q of questions) {
      assert.ok(q.selfCheck, `missing selfCheck: ${q.id}`);
      assert.equal(q.selfCheck.baseline.length, 3, `${q.id}: baseline must hold 3`);
      assert.equal(q.selfCheck.optimised.length, 1, `${q.id}: optimised must hold 1`);
      for (const text of [...q.selfCheck.baseline, ...q.selfCheck.optimised]) {
        assert.ok(typeof text === "string" && text.length >= 20, `${q.id}: check too short`);
        assert.ok(text.trim() === text && text.length > 0, `${q.id}: check must be trimmed plain text`);
      }
      total += q.selfCheck.baseline.length + q.selfCheck.optimised.length;
    }
    assert.equal(total, 212, "53 questions x 4 checks = 212");
  });

  it("bank selfChecks match content-src/self-checks.js verbatim", () => {
    const bank = loadJson("data/nis2-assessment.json");
    const { SELF_CHECKS } = require("../content-src/self-checks");
    const questions = bank.domains.flatMap((d) => d.questions);
    assert.equal(Object.keys(SELF_CHECKS).length, 53, "SELF_CHECKS must hold 53 entries");
    for (const q of questions) {
      const src = SELF_CHECKS[q.id];
      assert.ok(src, `SELF_CHECKS missing entry: ${q.id}`);
      assert.deepEqual(q.selfCheck.baseline, src.baseline, `baseline drift for ${q.id}`);
      assert.deepEqual(q.selfCheck.optimised, src.optimised, `optimised drift for ${q.id}`);
    }
  });

  it("full bank validates against the assessment schema", () => {
    const { validate } = require("../scripts/schema-validate");
    const schema = loadJson("schemas/assessment.schema.json");
    const bank = loadJson("data/nis2-assessment.json");
    assert.deepEqual(validate(bank, schema), [], "shipped bank must validate");
  });

  it("all 212 selfCheck strings pass the neutrality gate", () => {
    const { lintNeutrality, findNeutralityViolations, loadNeutralityTerms } = require("../scripts/lint");
    assert.deepEqual(lintNeutrality(), [], "shipped bank (incl. selfCheck) must be neutral");
    const bank = loadJson("data/nis2-assessment.json");
    const terms = loadNeutralityTerms();
    const selfCheckHits = findNeutralityViolations(bank, terms).filter((v) =>
      v.location.includes("selfCheck")
    );
    assert.deepEqual(selfCheckHits, [], "no neutrality hits in selfCheck strings");
  });

  it("generated classic-script bundle is in sync and carries all selfChecks", () => {
    const expected = loadJson("data/nis2-assessment.json");
    const code = fs.readFileSync(path.join(ROOT, "data/generated/nis2-assessment.js"), "utf8");
    assert.match(code, /NIS2_ASSESSMENT\s*=/);
    const factory = new Function(
      "window",
      "globalThis",
      code + "\nreturn window.NIS2_ASSESSMENT || globalThis.NIS2_ASSESSMENT;"
    );
    const fakeWindow = {};
    assert.deepEqual(factory(fakeWindow, fakeWindow), expected, "generated bundle must round-trip the JSON source");
    assert.ok(code.includes("selfCheck"), "generated bundle must carry selfCheck");
    const count = (code.match(/"baseline"/g) || []).length;
    assert.equal(count, 53, "generated bundle must carry 53 selfCheck blocks");
  });
});
