"use strict";

const { describe, it } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const NIS2 = require("../js/evidence-poc.js");
const REPO_ROOT = path.resolve(__dirname, "..");

describe("evidence-poc: Gemara PoC JSON & NIST OSCAL assessment-results", () => {
  it("normalizes native evaluate.sh JSON unchanged", () => {
    const sample = NIS2.evidencePoc.SAMPLE_REPORTS["app-gap"];
    const out = NIS2.evidencePoc.normalizeReport(sample);
    assert.equal(out, sample);
    assert.equal(out.summary.pass, 5);
    assert.equal(out.summary.fail, 1);
  });

  it("normalizes NIST OSCAL 1.1.2 assessment-results JSON (complyctl output)", () => {
    const raw = JSON.parse(
      fs.readFileSync(
        path.join(REPO_ROOT, "compliance-poc/sample-oscal-assessment-results.json"),
        "utf8"
      )
    );
    const out = NIS2.evidencePoc.normalizeReport(raw);
    assert.ok(out, "expected normalized OSCAL report");
    assert.equal(out.format, "oscal-assessment-results");
    assert.equal(out.target.image, "quay.io/jwesterl/nis2-assessment:latest");
    assert.equal(out.summary.pass, 2);
    assert.equal(out.summary.fail, 1);
    assert.equal(out.controls.length, 3);
    assert.equal(out.controls[0].id, "NIS2-SC-01");
    assert.deepEqual(out.controls[0].enisaRefs, ["6.2", "12.4"]);
    assert.equal(out.controls[2].status, "FAIL");
  });

  it("renders human-readable Markdown with ENISA attribution and control table", () => {
    const md = NIS2.evidencePoc.reportToMarkdown(NIS2.evidencePoc.SAMPLE_REPORTS["app-pass"]);
    assert.match(md, /# NIS2 Automated Supply-Chain Evidence Report/);
    assert.match(md, /\*\*6 PASS\*\*/);
    assert.match(md, /NIS2-SC-06/);
    assert.match(md, /CC BY 4\.0/);
  });

  it("rejects invalid JSON payloads cleanly", () => {
    assert.equal(NIS2.evidencePoc.normalizeReport(null), null);
    assert.equal(NIS2.evidencePoc.normalizeReport({ foo: "bar" }), null);
  });
});
