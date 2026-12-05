"use strict";

const { describe, it } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { execFileSync } = require("node:child_process");

const ROOT = path.resolve(__dirname, "..");

function exists(rel) {
  return fs.existsSync(path.join(ROOT, rel));
}

function read(rel) {
  return fs.readFileSync(path.join(ROOT, rel), "utf8");
}

describe("NIS-002 scaffold layout (SPEC 2.3)", () => {
  const dirs = ["css", "js", "data", "data/generated", "schemas", "vendor", "tests"];
  for (const dir of dirs) {
    it(`directory exists: ${dir}`, () => {
      assert.ok(exists(dir), `missing directory: ${dir}`);
    });
  }

  const files = [
    "index.html",
    "package.json",
    "LICENSE",
    "NOTICE",
    "README.md",
    "css/tokens.css",
    "css/layout.css",
    "css/print.css",
    "js/app.js",
    "js/state.js",
    "js/scoring.js",
    "js/radar.js",
    "js/assessment-ui.js",
    "js/redhat-mapper.js",
    "js/report.js",
    "scripts/build-data.js",
    "scripts/lint.js",
    "data/nis2-assessment.json",
    "data/redhat-solutions.json",
    "data/generated/nis2-assessment.js",
    "data/generated/redhat-solutions.js",
  ];
  for (const file of files) {
    it(`file exists: ${file}`, () => {
      assert.ok(exists(file), `missing file: ${file}`);
    });
  }

  it("package.json defines build:data", () => {
    const pkg = JSON.parse(read("package.json"));
    assert.ok(pkg.scripts && pkg.scripts["build:data"], "package.json must define build:data");
    assert.match(pkg.scripts["build:data"], /build-data\.js/);
  });

  it("package.json has no runtime dependencies", () => {
    const pkg = JSON.parse(read("package.json"));
    assert.deepEqual(pkg.dependencies || {}, {});
  });
});

describe("NIS-002 build:data output (SPEC 2.5)", () => {
  it("generated files assign classic-script globals", () => {
    const assessment = read("data/generated/nis2-assessment.js");
    const solutions = read("data/generated/redhat-solutions.js");
    assert.match(assessment, /NIS2_ASSESSMENT\s*=/);
    assert.match(solutions, /NIS2_SOLUTIONS\s*=/);
    for (const content of [assessment, solutions]) {
      assert.doesNotMatch(content, /^\s*import\s+/m);
      assert.doesNotMatch(content, /^\s*export\s+/m);
      assert.doesNotMatch(content, /fetch\s*\(/);
    }
  });

  it("generated files parse as JS and round-trip the JSON sources", () => {
    for (const [src, dest, globalName] of [
      ["data/nis2-assessment.json", "data/generated/nis2-assessment.js", "NIS2_ASSESSMENT"],
      ["data/redhat-solutions.json", "data/generated/redhat-solutions.js", "NIS2_SOLUTIONS"],
    ]) {
      const expected = JSON.parse(read(src));
      const sandbox = {};
      const factory = new Function("window", "globalThis", read(dest) + `\nreturn window.${globalName} || globalThis.${globalName};`);
      const fakeWindow = sandbox;
      const actual = factory(fakeWindow, fakeWindow);
      assert.deepEqual(actual, expected, `${dest} must round-trip ${src}`);
    }
  });

  it("build:data is idempotent and committed files are in sync", () => {
    const before = {
      assessment: read("data/generated/nis2-assessment.js"),
      solutions: read("data/generated/redhat-solutions.js"),
    };
    execFileSync(process.execPath, [path.join(ROOT, "scripts/build-data.js")], { cwd: ROOT });
    assert.equal(read("data/generated/nis2-assessment.js"), before.assessment);
    assert.equal(read("data/generated/redhat-solutions.js"), before.solutions);
  });
});

describe("NIS-002 runtime constraints (SPEC 2.5, NFR-1/6)", () => {
  it("index.html uses classic scripts, relative paths and CSP", () => {
    const html = read("index.html");
    assert.doesNotMatch(html, /type\s*=\s*["']module["']/);
    assert.doesNotMatch(html, /fetch\s*\(/);
    assert.ok(html.includes("Content-Security-Policy"), "CSP meta tag required");
    assert.ok(html.includes("default-src 'self'"), "CSP must default to 'self'");
    assert.doesNotMatch(html, /(src|href)\s*=\s*["']https?:\/\//);
    assert.ok(html.includes('src="data/generated/nis2-assessment.js"'));
    assert.ok(html.includes('src="data/generated/redhat-solutions.js"'));
  });

  it("runtime js avoids fetch, ES modules and innerHTML", () => {
    const jsFiles = [
      "js/app.js",
      "js/state.js",
      "js/scoring.js",
      "js/radar.js",
      "js/assessment-ui.js",
      "js/redhat-mapper.js",
      "js/report.js",
    ];
    for (const file of jsFiles) {
      const content = read(file);
      assert.doesNotMatch(content, /fetch\s*\(/, `${file}: no fetch`);
      assert.ok(!content.includes("cdn.jsdelivr"), `${file}: no CDN`);
    }
    // User-rendering path must use textContent (AGENTS.md working rule 3).
    assert.ok(read("js/assessment-ui.js").includes("textContent"));
    for (const file of ["js/app.js", "js/assessment-ui.js", "js/report.js", "js/state.js"]) {
      assert.doesNotMatch(read(file), /innerHTML/, `${file}: no innerHTML`);
    }
  });

  it("assessment bank stays vendor-neutral", () => {
    const bank = read("data/nis2-assessment.json");
    for (const term of ["Red Hat", "RedHat", "OpenShift", "Ansible", "RHEL"]) {
      assert.ok(!bank.includes(term), `assessment bank must not contain: ${term}`);
    }
  });
});
