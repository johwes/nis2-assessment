"use strict";

// NIS-047: claims registry and quarterly re-validation process.
// Every product claim carries a date and a source; a checklist for
// re-checking names (for example the RHTAP renaming) is documented.
// Uses node --test only. No runtime network calls, no invented URLs.

const { describe, it } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const { validate } = require("../scripts/schema-validate");

const ROOT = path.resolve(__dirname, "..");

function loadJson(rel) {
  return JSON.parse(fs.readFileSync(path.join(ROOT, rel), "utf8"));
}

function readText(rel) {
  return fs.readFileSync(path.join(ROOT, rel), "utf8");
}

function isCalendarDate(text) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(text)) {
    return false;
  }
  const ms = Date.parse(`${text}T00:00:00Z`);
  return Number.isFinite(ms);
}

describe("NIS-047 claims registry shape (acceptance: date + source per claim)", () => {
  it("registry file and schema exist with quarterly cadence", () => {
    const registry = loadJson("data/redhat-claims.json");
    assert.equal(registry.registryVersion, "1.0.0");
    assert.equal(registry.reviewCadence, "quarterly");
    assert.ok(isCalendarDate(registry.lastReviewed), "lastReviewed must be YYYY-MM-DD");
    assert.ok(isCalendarDate(registry.nextReviewDue), "nextReviewDue must be YYYY-MM-DD");
    assert.ok(
      Date.parse(`${registry.nextReviewDue}T00:00:00Z`) > Date.parse(`${registry.lastReviewed}T00:00:00Z`),
      "nextReviewDue must be after lastReviewed"
    );
    assert.match(registry.catalogVersion, /^[0-9]+\.[0-9]+\.[0-9]+$/);
  });

  it("tracks the shipped catalogue version", () => {
    const registry = loadJson("data/redhat-claims.json");
    const catalogue = loadJson("data/redhat-solutions.json");
    assert.equal(registry.catalogVersion, catalogue.catalogVersion);
  });

  it("holds one verified entry per catalogue solution (NIS-083 signed off)", () => {
    const registry = loadJson("data/redhat-claims.json");
    const catalogue = loadJson("data/redhat-solutions.json");
    const catalogueIds = Object.keys(catalogue.solutions).sort();
    assert.equal(catalogueIds.length, 14);
    const registryIds = registry.entries.map((e) => e.solutionId).sort();
    assert.deepEqual(registryIds, catalogueIds, "registry must cover every catalogue solution exactly once");
    for (const entry of registry.entries) {
      assert.equal(entry.status, "verified", `${entry.solutionId}: status must be verified after owner sign-off (NIS-083)`);
      assert.ok(isCalendarDate(entry.lastChecked), `${entry.solutionId}: lastChecked must be YYYY-MM-DD`);
      assert.ok(
        typeof entry.claimsSummary === "string" && entry.claimsSummary.trim().length >= 10,
        `${entry.solutionId}: claimsSummary must summarise the catalogue claims`
      );
      assert.equal(entry.productName, catalogue.solutions[entry.solutionId].name);
    }
  });

  it("gives every entry at least one dated source with a URL slot", () => {
    const registry = loadJson("data/redhat-claims.json");
    for (const entry of registry.entries) {
      assert.ok(Array.isArray(entry.sources) && entry.sources.length >= 1, `${entry.solutionId}: needs at least one source`);
      for (const source of entry.sources) {
        assert.ok(
          typeof source.reference === "string" && source.reference.includes("RESEARCH_REDHAT_MAPPING.md"),
          `${entry.solutionId}: source must cite RESEARCH_REDHAT_MAPPING.md`
        );
        assert.ok(isCalendarDate(source.checkedOn), `${entry.solutionId}: source checkedOn must be YYYY-MM-DD`);
        assert.ok(
          Object.prototype.hasOwnProperty.call(source, "sourceUrl"),
          `${entry.solutionId}: source must carry a sourceUrl slot (null means pending owner input)`
        );
        if (source.sourceUrl !== null) {
          assert.match(source.sourceUrl, /^https:\/\//, `${entry.solutionId}: sourceUrl must be https when present`);
        } else {
          assert.ok(
            typeof source.note === "string" && /owner/i.test(source.note),
            `${entry.solutionId}: null sourceUrl must explain that the owner fills it by hand`
          );
        }
      }
    }
  });

  it("validates against schemas/claims.schema.json", () => {
    const schema = loadJson("schemas/claims.schema.json");
    const registry = loadJson("data/redhat-claims.json");
    const errors = validate(registry, schema);
    assert.deepEqual(errors, [], `schema errors: ${JSON.stringify(errors.slice(0, 3))}`);
  });

  it("is covered by npm run validate", () => {
    const code = readText("scripts/schema-validate.js");
    assert.ok(code.includes("claims.schema.json"), "validate must cover the claims schema");
    assert.ok(code.includes("redhat-claims.json"), "validate must cover the claims registry");
  });
});

describe("NIS-047 re-validation checklist (acceptance: renaming checklist documented)", () => {
  it("documents a quarterly checklist including the RHTAP renaming", () => {
    const registry = loadJson("data/redhat-claims.json");
    assert.ok(registry.revalidationChecklist.length >= 8, "checklist must be substantive");
    const text = JSON.stringify(registry.revalidationChecklist);
    assert.ok(text.includes("RHTAP"), "checklist must name the old RHTAP name as a rename risk");
    assert.ok(text.includes("Trusted Application Pipeline"), "checklist must give the current pipeline name");
    assert.ok(text.includes("Advanced Developer Suite"), "checklist must mention the packaging");
    assert.ok(/quarter/i.test(text), "checklist must describe the quarterly cadence");
  });

  it("covers the known rename/confusion guardrails", () => {
    const text = JSON.stringify(loadJson("data/redhat-claims.json").revalidationChecklist);
    for (const term of ["Lightspeed", "Insights", "NIS2", "SLSA L3", "Hummingbird", "docsUrl"]) {
      assert.ok(text.includes(term), `checklist must cover: ${term}`);
    }
  });

  it("ships docs/redhat-claims-review.md with process, dates and checklist", () => {
    const doc = readText("docs/redhat-claims-review.md");
    assert.ok(doc.includes("quarterly"), "doc must state the quarterly cadence");
    assert.ok(doc.includes("2026-12-06"), "doc must record the review date");
    assert.ok(doc.includes("2027-03-06"), "doc must record the next due date");
    assert.ok(doc.includes("RHTAP"), "doc must document the RHTAP renaming example");
    assert.ok(doc.includes("Trusted Application Pipeline"), "doc must give the current name");
    assert.ok(doc.includes("Insights"), "doc must cover Insights vs Lightspeed");
    assert.ok(doc.includes("NIS2"), "doc must cover the NIS2-profile guardrail");
    assert.ok(doc.includes("proposed"), "doc must state entries stay proposed until NIS-083");
    assert.ok(doc.includes("npm run validate"), "doc must tell reviewers to run validation");
  });
});
