"use strict";

// NIS-040: Red Hat solutions catalogue from RESEARCH_REDHAT_MAPPING.md section 2.
// 14 proposed entries with capabilities, evidence, integrations and lifecycle.
// Uses node --test only. No runtime network calls.

const { describe, it } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const { validate } = require("../scripts/schema-validate");

const ROOT = path.resolve(__dirname, "..");

function loadJson(rel) {
  return JSON.parse(fs.readFileSync(path.join(ROOT, rel), "utf8"));
}

const EXPECTED_IDS = [
  "rh-lightwell",
  "rh-trusted-libraries",
  "rh-hardened-images",
  "rh-tssc",
  "rh-quay",
  "rh-rhel",
  "rh-insights",
  "rh-satellite",
  "rh-openshift",
  "rh-acs",
  "rh-aap",
  "rh-idm",
  "rh-keycloak",
  "rh-coco",
];

describe("NIS-040 catalogue shape (RESEARCH section 2, SPEC 3.3)", () => {
  it("holds exactly the 14 researched solution ids", () => {
    const catalogue = loadJson("data/redhat-solutions.json");
    assert.deepEqual(Object.keys(catalogue.solutions).sort(), [...EXPECTED_IDS].sort());
  });

  it("carries catalogue and compatibility versions", () => {
    const catalogue = loadJson("data/redhat-solutions.json");
    assert.match(catalogue.catalogVersion, /^[0-9]+\.[0-9]+\.[0-9]+$/);
    assert.equal(catalogue.catalogVersion, "1.2.0");
    assert.match(catalogue.compatibleAssessmentSchema, /^[0-9]+\.(x|[0-9]+)(\.[0-9x]+)?$/);
  });

  it("every entry has capabilities, evidence, integrations, lifecycle and proposed status", () => {
    const catalogue = loadJson("data/redhat-solutions.json");
    for (const id of EXPECTED_IDS) {
      const entry = catalogue.solutions[id];
      assert.ok(entry, `missing solution: ${id}`);
      for (const field of ["name", "layer", "tagline"]) {
        assert.ok(typeof entry[field] === "string" && entry[field].length > 0, `${id}: empty ${field}`);
      }
      assert.ok(Array.isArray(entry.capabilities) && entry.capabilities.length >= 1, `${id}: capabilities`);
      assert.ok(
        Array.isArray(entry.evidenceGenerated) && entry.evidenceGenerated.length >= 1,
        `${id}: evidenceGenerated`
      );
      assert.ok(Array.isArray(entry.ecosystemIntegrations), `${id}: ecosystemIntegrations must be an array`);
      for (const list of ["capabilities", "evidenceGenerated", "ecosystemIntegrations"]) {
        for (const item of entry[list]) {
          assert.ok(typeof item === "string" && item.trim().length > 0, `${id}.${list}: empty item`);
        }
      }
      assert.ok(["ga", "preview", "emerging"].includes(entry.lifecycle), `${id}: bad lifecycle`);
      assert.equal(entry.status, "verified", `${id}: status must be verified after owner sign-off (NIS-083)`);
      if (entry.docsUrl !== undefined) {
        assert.match(entry.docsUrl, /^https:\/\//, `${id}: docsUrl must be https`);
      }
    }
  });

  it("marks Hardened Images and Trusted Libraries as owner-confirmed GA", () => {
    const catalogue = loadJson("data/redhat-solutions.json");
    assert.equal(catalogue.solutions["rh-hardened-images"].lifecycle, "ga");
    assert.equal(catalogue.solutions["rh-trusted-libraries"].lifecycle, "ga");
  });

  it("validates against schemas/solutions.schema.json", () => {
    const schema = loadJson("schemas/solutions.schema.json");
    const catalogue = loadJson("data/redhat-solutions.json");
    const errors = validate(catalogue, schema);
    assert.deepEqual(errors, [], `schema errors: ${JSON.stringify(errors.slice(0, 3))}`);
  });

  it("generated classic-script bundle round-trips the JSON source", () => {
    const expected = loadJson("data/redhat-solutions.json");
    const code = fs.readFileSync(path.join(ROOT, "data/generated/redhat-solutions.js"), "utf8");
    assert.match(code, /NIS2_SOLUTIONS\s*=/);
    const factory = new Function(
      "window",
      "globalThis",
      code + "\nreturn window.NIS2_SOLUTIONS || globalThis.NIS2_SOLUTIONS;"
    );
    const fakeWindow = {};
    assert.deepEqual(factory(fakeWindow, fakeWindow), expected);
  });
});

describe("NIS-040 no invented claims (RESEARCH section 1 guardrails)", () => {
  it("avoids unverified or renamed claims", () => {
    const raw = fs.readFileSync(path.join(ROOT, "data/redhat-solutions.json"), "utf8");
    for (const banned of [".rhlw", "RHTAP", "NIS2 profile", "NIS2 Profile"]) {
      assert.ok(!raw.includes(banned), `catalogue must not claim: ${banned}`);
    }
  });

  it("attributes SLSA L3 only to confirmed solutions (Trusted Libraries and Lightwell)", () => {
    const catalogue = loadJson("data/redhat-solutions.json");
    const allowed = new Set(["rh-trusted-libraries", "rh-lightwell"]);
    for (const id of allowed) {
      assert.ok(JSON.stringify(catalogue.solutions[id]).includes("SLSA L3"), `${id} must keep its SLSA L3 claim`);
    }
    for (const id of EXPECTED_IDS) {
      if (allowed.has(id)) {
        continue;
      }
      assert.ok(!JSON.stringify(catalogue.solutions[id]).includes("SLSA L3"), `${id} must not claim SLSA L3`);
    }
  });

  it("describes the Compliance Operator without inventing an NIS2 profile", () => {
    const raw = JSON.stringify(loadJson("data/redhat-solutions.json").solutions["rh-openshift"]);
    assert.ok(raw.includes("Compliance Operator"), "OpenShift entry must mention the Compliance Operator");
    assert.ok(!/NIS2/i.test(raw), "OpenShift entry must not invent an NIS2 profile");
  });

  it("states the Confidential Containers physical-controls boundary honestly", () => {
    const raw = JSON.stringify(loadJson("data/redhat-solutions.json").solutions["rh-coco"]);
    assert.ok(/does not replace physical controls/i.test(raw), "rh-coco must keep the physical-controls boundary");
  });
});
