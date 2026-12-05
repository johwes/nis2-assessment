"use strict";

// NIS-075: README "Run locally" and "Deploy your own" instructions.
// Acceptance: covers file://, python3 -m http.server, the localStorage
// caveat and the Pages fork steps. Uses node --test only.

const { describe, it } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const ROOT = path.resolve(__dirname, "..");

function read(rel) {
  return fs.readFileSync(path.join(ROOT, rel), "utf8");
}

describe("NIS-075 README run-locally instructions", () => {
  it("README exists with Run locally and Deploy sections", () => {
    const md = read("README.md");
    assert.ok(/## Run locally/i.test(md), "README must have a Run locally section");
    assert.ok(/## Deploy your own/i.test(md), "README must have a Deploy your own section");
  });

  it("covers double-click file:// with no server or network", () => {
    const md = read("README.md");
    assert.ok(md.includes("file://"), "README must mention file://");
    assert.ok(/double-click/i.test(md), "README must mention double-clicking index.html");
    assert.ok(md.includes("index.html"), "README must name index.html");
    assert.ok(/no server/i.test(md), "README must state no server is needed for file://");
  });

  it("covers serving with python3 -m http.server", () => {
    const md = read("README.md");
    assert.ok(md.includes("python3 -m http.server"), "README must show python3 -m http.server");
    assert.ok(md.includes("http://localhost:8000"), "README must show the localhost URL to open");
  });

  it("states the localStorage caveat and points at JSON export", () => {
    const md = read("README.md");
    assert.ok(md.includes("localStorage"), "README must name localStorage");
    assert.ok(/private|incognito|per file path|scoped? per path/i.test(md), "README must warn about file:// storage scoping or private mode");
    assert.ok(/Export JSON/i.test(md), "README must point at JSON export as the portable source of truth");
  });

  it("covers Pages fork steps and relative sub-path hosting", () => {
    const md = read("README.md");
    assert.ok(/fork/i.test(md), "README must describe forking the repo");
    assert.ok(/GitHub Pages|Settings > Pages/i.test(md), "README must cover enabling GitHub Pages");
    assert.ok(/github\.io/i.test(md) || /\/<repo>\//.test(md) || /sub-path/i.test(md), "README must note hosting works under a sub-path");
    assert.ok(/relative/i.test(md), "README must note paths are relative");
  });

  it("keeps edit-content guidance consistent (generated bundles committed)", () => {
    const md = read("README.md");
    assert.ok(md.includes("npm run build:data"), "README must keep the build:data step for content edits");
    assert.ok(md.includes("data/generated"), "README must mention the committed generated bundles");
  });
});
