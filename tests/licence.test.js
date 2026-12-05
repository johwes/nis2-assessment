"use strict";

// NIS-009: Licence and attribution package.
// Acceptance: data/LICENSE-CONTENT.md (CC BY 4.0, ENISA) and the attribution
// text from SPEC 7b in README.md and a shared strings module for UI footer,
// evidence drawer and reports. vendor/ keeps Chart.js's MIT licence text.

const { describe, it } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const ROOT = path.resolve(__dirname, "..");

function read(rel) {
  return fs.readFileSync(path.join(ROOT, rel), "utf8");
}

function exists(rel) {
  return fs.existsSync(path.join(ROOT, rel));
}

// Canonical phrases from SPEC 7b (whitespace-normalised for comparison).
const REQUIRED_SNIPPETS = [
  "ENISA",
  "Technical Implementation Guidance",
  "2024/2690",
  "version 1.0",
  "June 2025",
  "CC BY 4.0",
  "creativecommons.org/licenses/by/4.0",
  "shortened and reformatted",
  "does not endorse",
];

function loadStringsModule() {
  const code = read("js/strings.js");
  const sandbox = { console };
  sandbox.window = sandbox;
  sandbox.globalThis = sandbox;
  sandbox.self = sandbox;
  vm.createContext(sandbox);
  vm.runInContext(code, sandbox, { filename: "js/strings.js" });
  assert.ok(sandbox.NIS2, "js/strings.js must define window.NIS2");
  assert.ok(sandbox.NIS2.strings, "js/strings.js must define window.NIS2.strings");
  return { code, strings: sandbox.NIS2.strings, sandbox };
}

describe("NIS-009 content licence file", () => {
  it("data/LICENSE-CONTENT.md exists and states CC BY 4.0 for ENISA material", () => {
    assert.ok(exists("data/LICENSE-CONTENT.md"), "missing data/LICENSE-CONTENT.md");
    const md = read("data/LICENSE-CONTENT.md");
    assert.match(md, /CC BY 4\.0/);
    assert.match(md, /ENISA/);
    assert.match(md, /creativecommons\.org\/licenses\/by\/4\.0/);
    assert.match(md, /2024\/2690/);
    assert.match(md, /June 2025/);
  });

  it("records the required attribution, change notice and no-endorsement clause", () => {
    const md = read("data/LICENSE-CONTENT.md");
    const flat = md.replace(/\s+/g, " ");
    for (const snippet of REQUIRED_SNIPPETS) {
      assert.ok(
        flat.includes(snippet),
        `data/LICENSE-CONTENT.md must contain: ${snippet}`
      );
    }
    assert.match(md, /Apache-2\.0/, "must distinguish the code licence (Apache-2.0)");
    assert.match(md, /Chart\.js/i, "must note the vendored Chart.js MIT licence");
    assert.match(md, /not legal advice/i, "must keep the good-faith note");
  });

  it("separates licences: code Apache-2.0, mappings Apache-2.0, Chart.js MIT", () => {
    const md = read("data/LICENSE-CONTENT.md");
    assert.match(md, /LICENSE/, "must reference the code LICENSE");
    assert.match(md, /MIT/, "must mention MIT for Chart.js");
    assert.match(md, /redhat-solutions\.json|mapping/i, "must address the mapping data licence");
  });
});

describe("NIS-009 README attribution (SPEC 7b)", () => {
  it("README.md carries the full attribution text", () => {
    const md = read("README.md");
    const flat = md.replace(/\s+/g, " ");
    for (const snippet of REQUIRED_SNIPPETS) {
      assert.ok(flat.includes(snippet), `README.md must contain: ${snippet}`);
    }
  });

  it("README.md points at data/LICENSE-CONTENT.md and the strings module", () => {
    const md = read("README.md");
    assert.ok(md.includes("data/LICENSE-CONTENT.md"), "README must link the content licence file");
    assert.ok(md.includes("js/strings.js"), "README must mention the shared strings module");
  });
});

describe("NIS-009 shared strings module", () => {
  it("js/strings.js exists and is a classic script with no runtime network", () => {
    assert.ok(exists("js/strings.js"), "missing js/strings.js");
    const code = read("js/strings.js");
    assert.doesNotMatch(code, /^\s*import\s+/m, "no ES import syntax (SPEC 2.5)");
    assert.doesNotMatch(code, /^\s*export\s+(default|const|let|var|function|class|\{)/m, "no ES export syntax");
    assert.doesNotMatch(code, /fetch\s*\(/, "no fetch() for data");
    assert.doesNotMatch(code, /innerHTML/, "no innerHTML (NFR-6)");
    assert.ok(code.includes("textContent") || code.includes("NIS2.strings"), "must target textContent-safe usage");
    assert.doesNotMatch(code, /(src|href)\s*=\s*["']https?:\/\//, "no remote src/href");
  });

  it("exposes the attribution, licence URL and disclaimer strings", () => {
    const { strings } = loadStringsModule();
    for (const key of [
      "ENISA_ATTRIBUTION",
      "ENISA_ATTRIBUTION_SHORT",
      "DISCLAIMER",
      "ENISA_LICENCE_URL",
      "CONTENT_LICENCE_NOTE",
    ]) {
      assert.ok(typeof strings[key] === "string" && strings[key].length > 0, `NIS2.strings.${key} must be a non-empty string`);
    }
    const flat = strings.ENISA_ATTRIBUTION.replace(/\s+/g, " ");
    for (const snippet of REQUIRED_SNIPPETS) {
      assert.ok(flat.includes(snippet), `NIS2.strings.ENISA_ATTRIBUTION must contain: ${snippet}`);
    }
    assert.ok(strings.ENISA_LICENCE_URL.includes("creativecommons.org/licenses/by/4.0"));
    assert.ok(strings.DISCLAIMER.includes("National law"));
  });

  it("provides evidence-drawer and report helpers reusing the same attribution", () => {
    const { strings } = loadStringsModule();
    assert.equal(typeof strings.evidenceSourceLabel, "function");
    assert.equal(typeof strings.reportAttribution, "function");
    const withRef = strings.evidenceSourceLabel("Annex 5.1.2");
    assert.ok(withRef.includes("5.1.2"), "evidence label must include the section ref");
    assert.match(withRef, /ENISA/, "evidence label must credit ENISA");
    assert.match(withRef, /CC BY 4\.0/, "evidence label must name the licence");
    const withoutRef = strings.evidenceSourceLabel("");
    assert.match(withoutRef, /ENISA/, "fallback label must still credit ENISA");
    const report = strings.reportAttribution();
    assert.ok(report.includes(strings.ENISA_ATTRIBUTION.slice(0, 40)), "report attribution must reuse ENISA_ATTRIBUTION");
    assert.ok(report.includes(strings.DISCLAIMER.slice(0, 20)), "report attribution must include the disclaimer");
  });
});

describe("NIS-009 footer, evidence drawer and reports share the module", () => {
  it("index.html loads js/strings.js and carries the attribution in the footer", () => {
    const html = read("index.html");
    assert.ok(html.includes('src="js/strings.js"'), "index.html must load js/strings.js via a relative classic script");
    assert.doesNotMatch(html, /type\s*=\s*["']module["']/, "no ES modules (SPEC 2.5)");
    const flat = html.replace(/\s+/g, " ");
    for (const snippet of REQUIRED_SNIPPETS) {
      assert.ok(flat.includes(snippet), `index.html footer must contain: ${snippet}`);
    }
    assert.ok(html.includes('id="attribution"'), "footer must keep an #attribution element");
  });

  it("app.js populates the footer from NIS2.strings via textContent", () => {
    const code = read("js/app.js");
    assert.ok(code.includes("NIS2.strings"), "app.js must read the shared strings module");
    assert.ok(code.includes("textContent"), "footer wiring must use textContent (NFR-6)");
    assert.ok(code.includes("getElementById"), "app.js must target the footer element");
    assert.doesNotMatch(code, /innerHTML/, "app.js must not use innerHTML");
  });

  it("assessment-ui.js exposes an evidence source helper backed by the strings module", () => {
    const code = read("js/assessment-ui.js");
    assert.ok(code.includes("evidenceSourceLabel"), "assessment-ui.js must expose evidenceSourceLabel");
    assert.ok(code.includes("NIS2.strings"), "evidence helper must reuse NIS2.strings");
    assert.ok(code.includes("textContent"), "renderer must keep using textContent");
  });

  it("report.js attribution helper reuses the strings module and toMarkdown carries it", () => {
    const code = read("js/report.js");
    assert.ok(code.includes("NIS2.strings"), "report.js must reuse NIS2.strings");
    assert.ok(code.includes("attributionText"), "report.js must expose attributionText");
    const sandbox = { console };
    sandbox.window = sandbox;
    sandbox.globalThis = sandbox;
    sandbox.self = sandbox;
    sandbox.document = undefined;
    vm.createContext(sandbox);
    vm.runInContext(read("js/strings.js"), sandbox, { filename: "js/strings.js" });
    vm.runInContext(code, sandbox, { filename: "js/report.js" });
    const attribution = sandbox.NIS2.report.attributionText();
    assert.ok(attribution.includes("ENISA"), "report attribution must credit ENISA");
    assert.match(attribution, /CC BY 4\.0/, "report attribution must name the licence");
    const md = sandbox.NIS2.report.toMarkdown();
    assert.ok(md.includes("ENISA"), "Markdown report must carry the attribution");
  });
});

describe("NIS-009 vendored Chart.js MIT licence is kept", () => {
  it("vendor/ keeps the MIT licence text and README provenance", () => {
    const candidates = ["vendor/Chart.js-LICENSE.md", "vendor/LICENSE-Chart.js", "vendor/LICENSE-Chart.js.md", "vendor/LICENSE.md"];
    const found = candidates.find((rel) => exists(rel));
    assert.ok(found, "missing Chart.js licence text in vendor/");
    const licence = read(found);
    assert.match(licence, /MIT/i);
    assert.match(licence, /Permission is hereby granted/);
    assert.ok(exists("vendor/chart.umd.min.js"), "missing vendor/chart.umd.min.js");
  });
});
