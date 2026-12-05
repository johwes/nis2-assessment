"use strict";

// NIS-003: JSON Schemas match SPEC section 3 and reject invalid documents.
// Uses the dependency-free validator in scripts/schema-validate.js.

const { describe, it } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const { validate } = require("../scripts/schema-validate");

const ROOT = path.resolve(__dirname, "..");

function loadJson(rel) {
  return JSON.parse(fs.readFileSync(path.join(ROOT, rel), "utf8"));
}

function assertValid(document, schema, label) {
  const errors = validate(document, schema);
  assert.deepEqual(errors, [], `${label}: expected valid, got ${JSON.stringify(errors.slice(0, 5))}`);
}

function assertInvalid(document, schema, label) {
  const errors = validate(document, schema);
  assert.ok(errors.length > 0, `${label}: expected at least one validation error`);
  return errors;
}

function clone(value) {
  return JSON.parse(JSON.stringify(value));
}

// --- Minimal valid fixtures -------------------------------------------------

function validAssessment() {
  return {
    schemaVersion: "1.2.0",
    framework: "ENISA NIS2 Technical Implementation Guidance (Reg. EU 2024/2690)",
    maturityLevels: [
      { level: 0, label: "Non-Existent", summary: "Practice is absent." },
      { level: 1, label: "Initial", summary: "Practice is ad hoc." },
      { level: 2, label: "Developing", summary: "Practice is partially defined." },
      { level: 3, label: "Defined", summary: "Practice is defined and followed." },
      { level: 4, label: "Optimised", summary: "Practice is measured and improved." },
    ],
    targets: { important: 2.5, essential: 3.0 },
    domains: [
      {
        id: "ch5-supply-chain",
        chapter: 5,
        title: "Supply Chain Security",
        weight: 1.0,
        questions: [
          {
            id: "q-5-1-foss",
            enisaRef: "Annex 5.1.2",
            controlCategory: "technical_core",
            prompt: "How does the organisation manage third-party components?",
            rubric: {
              0: "No inventory of third-party components.",
              1: "Ad hoc lists exist for some systems.",
              2: "A partial inventory is maintained.",
              3: "A complete inventory is maintained and reviewed.",
              4: "The inventory is automated, measured and improved.",
            },
            auditEvidence: ["Software bill of materials", "Procurement review records", "Vulnerability scan reports"],
          },
        ],
      },
    ],
  };
}

function validExport() {
  return {
    exportVersion: "1.2.0",
    assessmentSchemaVersion: "1.2.0",
    exportedAt: "2026-12-05T13:00:00Z",
    metadata: {
      organization: "Example Energy Grid AB",
      entityClassification: "essential",
      targetBaseline: 3.0,
    },
    responses: {
      "q-5-1-foss": { score: 1, notes: "Partial inventory only." },
    },
    computed: { domainScores: { "ch5-supply-chain": 1.0 }, overall: 1.0 },
  };
}

function validSolutions() {
  return {
    catalogVersion: "1.2.0",
    compatibleAssessmentSchema: "1.x",
    solutions: {
      "rh-example": {
        name: "Example Product",
        layer: "Software Supply Chain",
        tagline: "Example capability for tests.",
        capabilities: ["Builds signed artefacts"],
        evidenceGenerated: ["Signed attestation"],
        ecosystemIntegrations: ["Partner scanner"],
        lifecycle: "ga",
        status: "proposed",
      },
    },
    questionMappings: [
      {
        questionId: "q-5-1-foss",
        coverage: "redhat_core",
        solutionIds: ["rh-example"],
        howItHelps: "Generates signed attestations for third-party components.",
        confidence: "high",
        status: "proposed",
      },
      {
        questionId: "q-6-1-policy",
        coverage: "out_of_scope",
        solutionIds: [],
        howItHelps: "Governance responsibility: the board owns this policy.",
        confidence: "high",
        status: "proposed",
      },
    ],
  };
}

// --- Tests ------------------------------------------------------------------

describe("NIS-003 schemas exist and declare draft 2020-12", () => {
  for (const file of ["schemas/assessment.schema.json", "schemas/export.schema.json", "schemas/solutions.schema.json"]) {
    it(`schema file exists and parses: ${file}`, () => {
      const schema = loadJson(file);
      assert.ok(schema && typeof schema === "object", `${file} must be a JSON object`);
      assert.equal(schema.$schema, "https://json-schema.org/draft/2020-12/schema", `${file}: $schema`);
      assert.equal(schema.type, "object", `${file}: top-level type`);
    });
  }

  it("solutions schema covers lifecycle, status and confidence per SPEC 3.3", () => {
    const raw = fs.readFileSync(path.join(ROOT, "schemas/solutions.schema.json"), "utf8");
    const schema = JSON.parse(raw);
    const solution = schema.$defs.solution.properties;
    assert.deepEqual(solution.lifecycle.enum, ["ga", "preview", "emerging"]);
    assert.deepEqual(solution.status.enum, ["proposed", "verified"]);
    const mapping = schema.$defs.mapping.properties;
    assert.deepEqual(mapping.coverage.enum, ["redhat_core", "redhat_plus_ecosystem", "ecosystem_only", "out_of_scope"]);
    assert.deepEqual(mapping.confidence.enum, ["high", "medium", "low"]);
    assert.deepEqual(mapping.status.enum, ["proposed", "verified"]);
    assert.ok(raw.includes("out_of_scope"), "schema must address out_of_scope");
  });

  it("assessment schema covers controlCategory per SPEC 3.1", () => {
    const schema = loadJson("schemas/assessment.schema.json");
    const question = schema.$defs.question.properties;
    assert.deepEqual(question.controlCategory.enum, ["technical_core", "technical_ecosystem", "governance_physical"]);
    assert.deepEqual(schema.$defs.rubric.required, ["0", "1", "2", "3", "4"]);
  });
});

describe("NIS-003 assessment.schema.json (SPEC 3.1)", () => {
  it("accepts a full valid assessment bank entry", () => {
    assertValid(validAssessment(), loadJson("schemas/assessment.schema.json"), "valid assessment");
  });

  it("accepts the shipped data/nis2-assessment.json (empty bank scaffold)", () => {
    assertValid(loadJson("data/nis2-assessment.json"), loadJson("schemas/assessment.schema.json"), "shipped bank");
  });

  it("rejects a missing framework", () => {
    const doc = validAssessment();
    delete doc.framework;
    assertInvalid(doc, loadJson("schemas/assessment.schema.json"), "missing framework");
  });

  it("rejects maturityLevels with four entries", () => {
    const doc = validAssessment();
    doc.maturityLevels = doc.maturityLevels.slice(0, 4);
    assertInvalid(doc, loadJson("schemas/assessment.schema.json"), "four maturity levels");
  });

  it("rejects an unknown controlCategory", () => {
    const doc = validAssessment();
    doc.domains[0].questions[0].controlCategory = "redhat_only";
    assertInvalid(doc, loadJson("schemas/assessment.schema.json"), "bad controlCategory");
  });

  it("rejects a rubric missing level 4", () => {
    const doc = validAssessment();
    delete doc.domains[0].questions[0].rubric["4"];
    assertInvalid(doc, loadJson("schemas/assessment.schema.json"), "rubric missing 4");
  });

  it("rejects fewer than two auditEvidence items (SPEC C-2)", () => {
    const doc = validAssessment();
    doc.domains[0].questions[0].auditEvidence = ["Only one item"];
    assertInvalid(doc, loadJson("schemas/assessment.schema.json"), "single evidence item");
  });

  it("rejects an out-of-range chapter", () => {
    const doc = validAssessment();
    doc.domains[0].chapter = 14;
    assertInvalid(doc, loadJson("schemas/assessment.schema.json"), "chapter 14");
  });

  it("rejects additional top-level properties", () => {
    const doc = validAssessment();
    doc.redHatNotes = "must stay neutral";
    assertInvalid(doc, loadJson("schemas/assessment.schema.json"), "extra top-level prop");
  });
});

describe("NIS-003 export.schema.json (SPEC 3.2)", () => {
  it("accepts the SPEC 3.2 example shape", () => {
    assertValid(validExport(), loadJson("schemas/export.schema.json"), "valid export");
  });

  it("accepts null and absent scores plus N/A markings", () => {
    const doc = validExport();
    doc.responses = {
      "q-answered": { score: 2 },
      "q-unanswered-null": { score: null },
      "q-unanswered-absent": {},
      "q-na": { score: null, na: true, naJustification: "No cloud estate." },
    };
    delete doc.computed;
    assertValid(doc, loadJson("schemas/export.schema.json"), "null/absent/na scores");
  });

  it("rejects a score of 5", () => {
    const doc = validExport();
    doc.responses["q-5-1-foss"].score = 5;
    assertInvalid(doc, loadJson("schemas/export.schema.json"), "score 5");
  });

  it("rejects a non-integer score", () => {
    const doc = validExport();
    doc.responses["q-5-1-foss"].score = 2.5;
    assertInvalid(doc, loadJson("schemas/export.schema.json"), "fractional score");
  });

  it("rejects an unknown entityClassification", () => {
    const doc = validExport();
    doc.metadata.entityClassification = "critical";
    assertInvalid(doc, loadJson("schemas/export.schema.json"), "bad classification");
  });

  it("rejects a non-date exportedAt", () => {
    const doc = validExport();
    doc.exportedAt = "not-a-date";
    assertInvalid(doc, loadJson("schemas/export.schema.json"), "bad exportedAt");
  });

  it("rejects a missing exportVersion", () => {
    const doc = validExport();
    delete doc.exportVersion;
    assertInvalid(doc, loadJson("schemas/export.schema.json"), "missing exportVersion");
  });
});

describe("NIS-003 solutions.schema.json (SPEC 3.3)", () => {
  it("accepts a catalogue with core and out_of_scope mappings", () => {
    assertValid(validSolutions(), loadJson("schemas/solutions.schema.json"), "valid solutions");
  });

  it("accepts the shipped data/redhat-solutions.json (empty catalogue scaffold)", () => {
    assertValid(loadJson("data/redhat-solutions.json"), loadJson("schemas/solutions.schema.json"), "shipped catalogue");
  });

  it("rejects an unknown lifecycle", () => {
    const doc = validSolutions();
    doc.solutions["rh-example"].lifecycle = "beta";
    assertInvalid(doc, loadJson("schemas/solutions.schema.json"), "bad lifecycle");
  });

  it("rejects an unknown mapping status", () => {
    const doc = validSolutions();
    doc.questionMappings[0].status = "draft";
    assertInvalid(doc, loadJson("schemas/solutions.schema.json"), "bad mapping status");
  });

  it("rejects an unknown confidence", () => {
    const doc = validSolutions();
    doc.questionMappings[0].confidence = "certain";
    assertInvalid(doc, loadJson("schemas/solutions.schema.json"), "bad confidence");
  });

  it("rejects an unknown coverage", () => {
    const doc = validSolutions();
    doc.questionMappings[0].coverage = "redhat_only";
    assertInvalid(doc, loadJson("schemas/solutions.schema.json"), "bad coverage");
  });

  it("rejects out_of_scope with a non-empty solutionIds (SPEC 3.3 rule)", () => {
    const doc = validSolutions();
    doc.questionMappings[1].solutionIds = ["rh-example"];
    assertInvalid(doc, loadJson("schemas/solutions.schema.json"), "out_of_scope with solutions");
  });

  it("rejects a non-https docsUrl", () => {
    const doc = validSolutions();
    doc.solutions["rh-example"].docsUrl = "http://example.invalid/docs";
    assertInvalid(doc, loadJson("schemas/solutions.schema.json"), "http docsUrl");
  });

  it("rejects a mapping missing howItHelps", () => {
    const doc = validSolutions();
    delete doc.questionMappings[0].howItHelps;
    assertInvalid(doc, loadJson("schemas/solutions.schema.json"), "missing howItHelps");
  });
});

describe("NIS-003 semantic cross-checks", () => {
  it("shipped bank maturity levels cover 0-4 exactly once", () => {
    const bank = loadJson("data/nis2-assessment.json");
    const levels = bank.maturityLevels.map((m) => m.level).sort((a, b) => a - b);
    assert.deepEqual(levels, [0, 1, 2, 3, 4]);
  });

  it("shipped bank targets match SPEC section 6 (Important 2.5, Essential 3.0)", () => {
    const bank = clone(loadJson("data/nis2-assessment.json"));
    assert.equal(bank.targets.important, 2.5);
    assert.equal(bank.targets.essential, 3.0);
  });
});
