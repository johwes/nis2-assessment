"use strict";

// NIS-007: Review the reference site (index.html, style.css, app.js) for
// reusable patterns. Acceptance: a short note lists what to reuse (layout,
// print report, radar styling) and what to change (CDN, 7 dimensions,
// results logic). Skips cleanly if offline (review is advisory only; no
// reference code is vendored).

const { describe, it } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const ROOT = path.resolve(__dirname, "..");
const NOTE = path.join(ROOT, "docs/reference-review.md");

function readNote() {
  return fs.readFileSync(NOTE, "utf8");
}

describe("NIS-007 reference-site review note", () => {
  it("note file exists and is short but substantive", () => {
    assert.ok(fs.existsSync(NOTE), "missing docs/reference-review.md");
    const md = readNote();
    assert.ok(md.length > 500, "note should be substantive");
    assert.ok(md.length < 20000, "note should stay short");
  });

  it("names the reference source and reviewed files", () => {
    const md = readNote();
    assert.match(md, /johwes\.github\.io\/security-maturity-survey/);
    assert.match(md, /style\.css/);
    assert.match(md, /app\.js/);
  });

  it("lists what to reuse: layout, print report, radar styling", () => {
    const md = readNote();
    const flat = md.toLowerCase();
    assert.ok(flat.includes("reuse"), "note must have a reuse section");
    assert.ok(flat.includes("layout"), "note must cover layout reuse");
    assert.ok(
      flat.includes("print"),
      "note must cover print report reuse"
    );
    assert.ok(
      flat.includes("radar"),
      "note must cover radar styling reuse"
    );
  });

  it("lists what to change: CDN, 7 dimensions, results logic", () => {
    const md = readNote();
    const flat = md.toLowerCase();
    assert.ok(flat.includes("change"), "note must have a change section");
    assert.ok(flat.includes("cdn"), "note must call out the CDN change");
    assert.ok(
      flat.includes("7 dimension"),
      "note must call out the 7-dimensions change"
    );
    assert.ok(
      flat.includes("result"),
      "note must call out the results-logic change"
    );
  });

  it("records the offline skip and the no-copy licence rule", () => {
    const md = readNote();
    const flat = md.toLowerCase();
    assert.ok(flat.includes("offline"), "note must document the offline skip");
    assert.ok(
      flat.includes("no code") || flat.includes("no reference code"),
      "note must state no reference code was copied"
    );
  });

  it("names the concrete deltas (vendored chart, 13 chapters, 0-4 scale)", () => {
    const md = readNote();
    assert.ok(
      md.includes("vendor/chart.umd.min.js"),
      "note must point at the vendored Chart.js"
    );
    assert.match(md, /13/, "note must mention the 13-chapter target");
    assert.match(md, /0-4/, "note must mention the 0-4 scale change");
  });
});
