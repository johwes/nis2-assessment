"use strict";

// NIS-041: questionMappings for every question from RESEARCH_REDHAT_MAPPING.md section 3.
// Every bank question has exactly one mapping (no gaps, no orphans, no duplicates),
// solution references resolve, out_of_scope/ecosystem_only carry no solutionIds,
// every mapping is proposed until owner review (NIS-083), and about 60% of the
// bank stays out_of_scope or ecosystem_only (SPEC section 1.3a honesty rule).

const { describe, it } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const { validate } = require("../scripts/schema-validate");

const ROOT = path.resolve(__dirname, "..");

function loadJson(rel) {
  return JSON.parse(fs.readFileSync(path.join(ROOT, rel), "utf8"));
}

function bankQuestionIds(bank) {
  const ids = [];
  for (const domain of bank.domains || []) {
    for (const question of domain.questions || []) {
      ids.push(question.id);
    }
  }
  return ids;
}

describe("NIS-041 every question has exactly one mapping (SPEC 3.3)", () => {
  it("covers all 53 bank questions with no gaps, orphans or duplicates", () => {
    const bank = loadJson("data/nis2-assessment.json");
    const catalogue = loadJson("data/redhat-solutions.json");
    const expected = bankQuestionIds(bank);
    assert.ok(expected.length > 0, "bank must hold questions");
    const mapped = catalogue.questionMappings.map((m) => m.questionId);
    assert.deepEqual([...mapped].sort(), [...expected].sort(), "mapped ids must equal bank ids exactly");
    assert.equal(new Set(mapped).size, mapped.length, "questionMappings must not duplicate a questionId");
  });

  it("every solutionId resolves to the NIS-040 catalogue", () => {
    const catalogue = loadJson("data/redhat-solutions.json");
    const known = new Set(Object.keys(catalogue.solutions));
    for (const mapping of catalogue.questionMappings) {
      for (const id of mapping.solutionIds || []) {
        assert.ok(known.has(id), `${mapping.questionId}: unknown solutionId ${id}`);
      }
    }
  });

  it("validates against schemas/solutions.schema.json", () => {
    const schema = loadJson("schemas/solutions.schema.json");
    const catalogue = loadJson("data/redhat-solutions.json");
    const errors = validate(catalogue, schema);
    assert.deepEqual(errors, [], `schema errors: ${JSON.stringify(errors.slice(0, 3))}`);
  });
});

describe("NIS-041 coverage honesty (SPEC 1.3a, RESEARCH section 3)", () => {
  it("out_of_scope and ecosystem_only carry no solutionIds; Red Hat coverages name products", () => {
    const catalogue = loadJson("data/redhat-solutions.json");
    for (const mapping of catalogue.questionMappings) {
      if (mapping.coverage === "out_of_scope" || mapping.coverage === "ecosystem_only") {
        assert.deepEqual(mapping.solutionIds, [], `${mapping.questionId}: ${mapping.coverage} must not name solutions`);
      } else {
        assert.ok(
          Array.isArray(mapping.solutionIds) && mapping.solutionIds.length >= 1,
          `${mapping.questionId}: ${mapping.coverage} must name at least one solution`
        );
      }
      assert.ok(
        typeof mapping.howItHelps === "string" && mapping.howItHelps.trim().length >= 20,
        `${mapping.questionId}: howItHelps must explain the mapping`
      );
    }
  });

  it("every mapping stays proposed until owner review (NIS-083)", () => {
    const catalogue = loadJson("data/redhat-solutions.json");
    for (const mapping of catalogue.questionMappings) {
      assert.equal(mapping.status, "proposed", `${mapping.questionId}: status must be proposed until owner review`);
    }
  });

  it("about 60% of questions are out_of_scope or ecosystem_only", () => {
    const catalogue = loadJson("data/redhat-solutions.json");
    const total = catalogue.questionMappings.length;
    const nonProduct = catalogue.questionMappings.filter(
      (m) => m.coverage === "out_of_scope" || m.coverage === "ecosystem_only"
    ).length;
    const share = nonProduct / total;
    assert.ok(share >= 0.6, `expected >=60% out_of_scope/ecosystem_only, got ${nonProduct}/${total} (${(share * 100).toFixed(1)}%)`);
  });

  it("avoids unverified or renamed claims in mappings", () => {
    const catalogue = loadJson("data/redhat-solutions.json");
    const raw = JSON.stringify(catalogue.questionMappings);
    for (const banned of [".rhlw", "RHTAP", "Lightspeed", "NIS2 profile", "NIS2 Profile"]) {
      assert.ok(!raw.includes(banned), `mappings must not claim: ${banned}`);
    }
    assert.ok(!raw.includes("SLSA L3"), "mappings must not repeat the SLSA L3 claim (catalogue-only, Trusted Libraries)");
    assert.ok(!raw.includes("session recording"), "mappings must not claim unverified session recording");
  });
});
