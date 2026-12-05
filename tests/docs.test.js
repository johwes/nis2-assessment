"use strict";

// NIS-084: Docs (user guide, SA content-maintenance guide, schema
// reference, CHANGELOG). Acceptance: an SA can add a question and a
// mapping from the docs alone. Uses node --test only.

const { describe, it } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const ROOT = path.resolve(__dirname, "..");

function read(rel) {
  return fs.readFileSync(path.join(ROOT, rel), "utf8");
}

function exists(rel) {
  return fs.existsSync(path.join(ROOT, rel));
}

describe("NIS-084 docs exist and are substantial", () => {
  const files = [
    "docs/user-guide.md",
    "docs/content-maintenance.md",
    "docs/schema-reference.md",
    "CHANGELOG.md",
  ];
  for (const file of files) {
    it(`exists and is non-trivial: ${file}`, () => {
      assert.ok(exists(file), `missing doc: ${file}`);
      const body = read(file);
      assert.ok(body.length > 1500, `${file} too short (${body.length} chars)`);
    });
  }

  it("README links to the new guides", () => {
    const md = read("README.md");
    assert.ok(md.includes("docs/user-guide.md"), "README must link the user guide");
    assert.ok(md.includes("docs/content-maintenance.md"), "README must link the maintenance guide");
    assert.ok(md.includes("docs/schema-reference.md"), "README must link the schema reference");
    assert.ok(md.includes("CHANGELOG.md"), "README must link the changelog");
  });
});

describe("NIS-084 user guide covers the assessor workflow", () => {
  it("walks Tabs 1-3, scoring inputs and N/A/progress", () => {
    const md = read("docs/user-guide.md");
    assert.match(md, /Tab 1/i);
    assert.match(md, /Tab 2/i);
    assert.match(md, /Tab 3/i);
    assert.match(md, /0[–-]4/);
    assert.match(md, /Important.*2\.5|2\.5.*Important/);
    assert.match(md, /Essential.*3\.0|3\.0.*Essential/);
    assert.match(md, /Not applicable|N\/A/);
    assert.match(md, /Progress/i);
    assert.match(md, /notes/i);
    assert.match(md, /evidence/i);
  });

  it("covers export, import limits, baseline, share and sample", () => {
    const md = read("docs/user-guide.md");
    assert.ok(md.includes("nis2-assessment-<org>-<date>.json"), "must name the export filename pattern");
    assert.match(md, /2 MB/);
    assert.match(md, /non-destructive|left untouched|left unchanged/i);
    assert.match(md, /baseline/i);
    assert.match(md, /delta/i);
    assert.match(md, /share link|URL hash|read-only/i);
    assert.match(md, /Load Sample/i);
  });

  it("covers reports, offline use, storage caveat and accessibility", () => {
    const md = read("docs/user-guide.md");
    assert.match(md, /Markdown report/i);
    assert.match(md, /print/i);
    assert.match(md, /file:\/\//);
    assert.match(md, /localStorage/);
    assert.match(md, /Export JSON/);
    assert.match(md, /keyboard|WCAG|screen-?reader/i);
  });

  it("repeats the legal notices (attribution, applicability, disclaimer, independence)", () => {
    const md = read("docs/user-guide.md");
    assert.ok(md.includes("ENISA"), "must carry the ENISA attribution");
    assert.ok(md.includes("CC BY 4.0"), "must name the CC BY 4.0 licence");
    assert.ok(md.includes("does not endorse"), "must state non-endorsement");
    assert.match(md, /eight entity types|Applicability/i);
    assert.match(md, /Indicative self-assessment only|indicative self-assessment/i);
    assert.match(md, /national law/i);
    assert.match(md, /independent, community tool|not an official Red Hat product/i);
  });
});

describe("NIS-084 maintenance guide lets an SA add a question and a mapping", () => {
  it("names the sources of truth and the generated-bundle commit rule", () => {
    const md = read("docs/content-maintenance.md");
    assert.ok(md.includes("data/nis2-assessment.json"), "must name the bank source");
    assert.ok(md.includes("data/redhat-solutions.json"), "must name the overlay source");
    assert.ok(md.includes("data/redhat-claims.json"), "must name the claims registry");
    assert.ok(md.includes("npm run build:data"), "must give the regenerate step");
    assert.ok(md.includes("data/generated"), "must say generated bundles are committed");
  });

  it("documents every question field an SA must write", () => {
    const md = read("docs/content-maintenance.md");
    for (const field of ["enisaRef", "controlCategory", "prompt", "rubric", "auditEvidence", "standardRefs"]) {
      assert.ok(md.includes(field), `maintenance guide must document question field: ${field}`);
    }
    assert.match(md, /technical_core/);
    assert.match(md, /technical_ecosystem/);
    assert.match(md, /governance_physical/);
    assert.match(md, /Annex X\.Y/);
    assert.match(md, /2[–-]5/);
    assert.match(md, /A\.8\.13|iso27001/i);
    assert.match(md, /nistCsf/i);
  });

  it("documents mapping fields, coverage values and the proposed-only rule", () => {
    const md = read("docs/content-maintenance.md");
    assert.ok(md.includes("questionMappings"), "must name questionMappings");
    for (const value of ["redhat_core", "redhat_plus_ecosystem", "ecosystem_only", "out_of_scope"]) {
      assert.ok(md.includes(value), `must document coverage value: ${value}`);
    }
    for (const field of ["solutionIds", "howItHelps", "confidence", "status"]) {
      assert.ok(md.includes(field), `must document mapping field: ${field}`);
    }
    assert.match(md, /proposed/);
    assert.match(md, /verified/);
    assert.match(md, /NIS-083/);
    assert.match(md, /docsUrl/);
    assert.match(md, /never invent|do not invent|Never invent/i);
  });

  it("gives the validate/lint/test commands and the neutrality rule", () => {
    const md = read("docs/content-maintenance.md");
    assert.ok(md.includes("npm run validate"), "must give the validate step");
    assert.ok(md.includes("npm test"), "must give the test step");
    assert.ok(md.includes("npm run lint"), "must give the lint step");
    assert.ok(md.includes("config/neutrality-terms.json"), "must point at the neutrality terms");
    assert.match(md, /stable.*immutable|immutable.*join key|never rename/i);
  });

  it("worked example uses one id in both the question and the mapping", () => {
    const md = read("docs/content-maintenance.md");
    const questionBlock = md.match(/```json([\s\S]*?)```/);
    assert.ok(questionBlock, "must include a worked JSON example");
    const idMatch = md.match(/"id":\s*"([A-Za-z0-9][A-Za-z0-9_-]*)"/);
    assert.ok(idMatch, "worked question example must show an id");
    const exampleId = idMatch[1];
    assert.ok(
      md.includes(`"questionId": "${exampleId}"`),
      `mapping example must reuse the question id "${exampleId}"`
    );
    // Both example fragments must parse as JSON objects.
    const fragments = [...md.matchAll(/```json([\s\S]*?)```/g)].map((m) => m[1]);
    assert.ok(fragments.length >= 2, "need question + mapping examples");
    for (const fragment of fragments.slice(0, 2)) {
      assert.doesNotThrow(() => JSON.parse(fragment), "worked examples must be valid JSON");
    }
  });
});

describe("NIS-084 schema reference covers all four contracts", () => {
  it("documents assessment, export, solutions and claims schemas", () => {
    const md = read("docs/schema-reference.md");
    assert.ok(md.includes("schemas/assessment.schema.json"), "must cover the assessment schema");
    assert.ok(md.includes("schemas/export.schema.json"), "must cover the export schema");
    assert.ok(md.includes("schemas/solutions.schema.json"), "must cover the solutions schema");
    assert.ok(md.includes("schemas/claims.schema.json"), "must cover the claims schema");
    assert.ok(md.includes("schemaVersion"), "must document schemaVersion");
    assert.ok(md.includes("exportVersion"), "must document exportVersion");
    assert.ok(md.includes("catalogVersion"), "must document catalogVersion");
    assert.ok(md.includes("compatibleAssessmentSchema"), "must document compatibility field");
    assert.ok(md.includes("registryVersion"), "must document the claims registry version");
  });

  it("documents generated bundles, classic-script loading and versions", () => {
    const md = read("docs/schema-reference.md");
    assert.ok(md.includes("data/generated/nis2-assessment.js"), "must list the assessment bundle");
    assert.ok(md.includes("NIS2_ASSESSMENT"), "must name the assessment global");
    assert.ok(md.includes("NIS2_SOLUTIONS"), "must name the solutions global");
    assert.ok(md.includes("npm run build:data"), "must name the generator");
    assert.match(md, /classic.*script|no ES modules|no.*fetch/i);
    assert.ok(md.includes("1.2.0"), "must record the current 1.2.0 contract versions");
  });
});

describe("NIS-084 CHANGELOG records versions and policy", () => {
  it("states the semver policy and the current contract versions", () => {
    const md = read("CHANGELOG.md");
    assert.match(md, /semver/i);
    assert.ok(md.includes("1.2.0"), "must record the 1.2.0 contracts");
    assert.ok(md.includes("1.0.0"), "must record the claims registry 1.0.0");
    assert.match(md, /Unreleased/i);
    assert.match(md, /NIS-084/);
    assert.match(md, /minor/i);
    assert.match(md, /major/i);
  });

  it("links the spec, backlog and migration notes", () => {
    const md = read("CHANGELOG.md");
    assert.ok(md.includes("SPEC.md"), "must link the spec");
    assert.ok(md.includes("BACKLOG.md"), "must link the backlog");
    assert.ok(md.includes("docs/export-versioning.md"), "must link the migration notes");
  });
});
