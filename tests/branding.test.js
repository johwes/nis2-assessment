"use strict";

// NIS-001b: independence/trademark notice (SPEC 1.3b) and branding lint check.
// Acceptance: the notice text appears in README.md and the shared strings
// module (rendered in footer and reports when built). `npm run lint` fails
// if Red Hat logos or brand assets exist in the repo.

const { describe, it } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const vm = require("node:vm");
const { spawnSync } = require("node:child_process");

const ROOT = path.resolve(__dirname, "..");

function read(rel) {
  return fs.readFileSync(path.join(ROOT, rel), "utf8");
}

function exists(rel) {
  return fs.existsSync(path.join(ROOT, rel));
}

// Canonical phrases from SPEC 1.3b (whitespace-normalised for comparison).
const NOTICE_SNIPPETS = [
  "independent, community tool",
  "not an official Red Hat product",
  "not endorsed by Red Hat or ENISA",
  "trademarks of their respective owners",
];

function loadModule(rel, exportName) {
  const code = read(rel);
  const sandbox = { console };
  sandbox.window = sandbox;
  sandbox.globalThis = sandbox;
  sandbox.self = sandbox;
  vm.createContext(sandbox);
  vm.runInContext(code, sandbox, { filename: rel });
  assert.ok(sandbox.NIS2, `${rel} must define window.NIS2`);
  return { code, sandbox, exported: exportName ? sandbox.NIS2[exportName] : sandbox.NIS2 };
}

describe("NIS-001b README independence notice (SPEC 1.3b)", () => {
  it("README.md carries the full notice text", () => {
    assert.ok(exists("README.md"), "missing README.md");
    const flat = read("README.md").replace(/\s+/g, " ");
    for (const snippet of NOTICE_SNIPPETS) {
      assert.ok(flat.includes(snippet), `README.md must contain: ${snippet}`);
    }
  });

  it("README.md states that no brand assets are used and lint enforces it", () => {
    const md = read("README.md");
    assert.ok(md.includes("js/strings.js"), "README must point at the shared strings module");
    assert.match(md, /npm run lint/, "README must note the lint enforcement");
  });
});

describe("NIS-001b shared strings module", () => {
  it("js/strings.js exposes INDEPENDENCE_NOTICE with the SPEC 1.3b text", () => {
    const { sandbox } = loadModule("js/strings.js", "strings");
    const strings = sandbox.NIS2.strings;
    assert.ok(strings, "js/strings.js must define window.NIS2.strings");
    assert.equal(typeof strings.INDEPENDENCE_NOTICE, "string");
    const flat = strings.INDEPENDENCE_NOTICE.replace(/\s+/g, " ");
    for (const snippet of NOTICE_SNIPPETS) {
      assert.ok(flat.includes(snippet), `NIS2.strings.INDEPENDENCE_NOTICE must contain: ${snippet}`);
    }
  });

  it("reportAttribution() includes the independence notice", () => {
    const { sandbox } = loadModule("js/strings.js", "strings");
    const strings = sandbox.NIS2.strings;
    const report = strings.reportAttribution();
    const flat = report.replace(/\s+/g, " ");
    for (const snippet of NOTICE_SNIPPETS) {
      assert.ok(flat.includes(snippet), `reportAttribution() must contain: ${snippet}`);
    }
    assert.ok(report.includes("ENISA"), "report attribution must keep the ENISA credit");
  });

  it("js/strings.js stays a classic script with no innerHTML or fetch", () => {
    const code = read("js/strings.js");
    assert.doesNotMatch(code, /^\s*import\s+/m, "no ES import syntax (SPEC 2.5)");
    assert.doesNotMatch(code, /^\s*export\s+(default|const|let|var|function|class|\{)/m, "no ES export syntax");
    assert.doesNotMatch(code, /fetch\s*\(/, "no fetch() for data");
    assert.doesNotMatch(code, /innerHTML/, "no innerHTML (NFR-6)");
  });
});

describe("NIS-001b footer and reports render the notice", () => {
  it("index.html has a static #independence-notice fallback with the notice", () => {
    const html = read("index.html");
    assert.ok(html.includes('id="independence-notice"'), "footer must keep an #independence-notice element");
    assert.ok(html.includes('src="js/strings.js"'), "index.html must load js/strings.js");
    const flat = html.replace(/\s+/g, " ");
    for (const snippet of NOTICE_SNIPPETS) {
      assert.ok(flat.includes(snippet), `index.html must contain: ${snippet}`);
    }
  });

  it("app.js populates the footer notice from NIS2.strings via textContent", () => {
    const code = read("js/app.js");
    assert.ok(code.includes("independence-notice"), "app.js must target #independence-notice");
    assert.ok(code.includes("INDEPENDENCE_NOTICE"), "app.js must read NIS2.strings.INDEPENDENCE_NOTICE");
    assert.ok(code.includes("textContent"), "footer wiring must use textContent (NFR-6)");
    assert.doesNotMatch(code, /innerHTML/, "app.js must not use innerHTML");
  });

  it("report.js Markdown output carries the independence notice", () => {
    const { sandbox } = loadModule("js/strings.js");
    vm.runInContext(read("js/report.js"), sandbox, { filename: "js/report.js" });
    const md = sandbox.NIS2.report.toMarkdown();
    const flat = md.replace(/\s+/g, " ");
    for (const snippet of NOTICE_SNIPPETS) {
      assert.ok(flat.includes(snippet), `report Markdown must contain: ${snippet}`);
    }
  });
});

describe("NIS-001b branding lint check", () => {
  it("flags Red Hat logo/brand asset filenames with asset extensions", () => {
    const { isBrandAssetPath } = require("../scripts/lint.js");
    for (const name of [
      "redhat-logo.svg",
      "RedHat-logo.png",
      "red-hat-logo.jpg",
      "rhds.woff2",
      "patternfly.woff",
      "RedHatDisplay.woff2",
      "red-hat-text.woff",
    ]) {
      assert.equal(isBrandAssetPath(name), true, `${name} must be flagged`);
    }
  });

  it("does not flag neutral assets, docs or nominative product-name text", () => {
    const { isBrandAssetPath } = require("../scripts/lint.js");
    for (const name of [
      "chart.umd.min.js",
      "tokens.css",
      "logo.svg",
      "acme-logo.png",
      "README.md",
      "redhat-solutions.json",
      "redhat-mapper.js",
    ]) {
      assert.equal(isBrandAssetPath(name), false, `${name} must not be flagged`);
    }
  });

  it("lintBrandAssets finds a logo file planted in a temp tree", () => {
    const { lintBrandAssets } = require("../scripts/lint.js");
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "nis2-brand-"));
    try {
      fs.writeFileSync(path.join(tmp, "redhat-logo.svg"), "<svg></svg>", "utf8");
      fs.writeFileSync(path.join(tmp, "notes.md"), "Red Hat OpenShift (nominative use)", "utf8");
      const errors = lintBrandAssets(tmp);
      assert.equal(errors.length, 1, `expected 1 violation, got: ${errors.join("; ")}`);
      assert.match(errors[0], /redhat-logo\.svg/);
    } finally {
      fs.rmSync(tmp, { recursive: true, force: true });
    }
  });

  it("npm run lint passes on the clean repo (no brand assets committed)", () => {
    const res = spawnSync("npm", ["run", "lint", "--silent"], { cwd: ROOT, encoding: "utf8" });
    assert.equal(res.status, 0, `npm run lint failed: ${res.stderr || res.stdout}`);
  });
});
