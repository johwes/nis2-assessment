"use strict";

// NIS-062: Applicability statement and disclaimer.
// Acceptance: states that the ENISA guide is legally tied to eight entity
// types and is voluntary good practice for other sectors, that national law
// and authority take precedence, and that the result is an indicative
// self-assessment. Appears in the app and in every report.
// Uses node --test only, no network, no external DOM library.

const { describe, it } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const ROOT = path.resolve(__dirname, "..");

function read(rel) {
  return fs.readFileSync(path.join(ROOT, rel), "utf8");
}

function loadJson(rel) {
  return JSON.parse(read(rel));
}

function loadStrings() {
  const sandbox = { console };
  sandbox.window = sandbox;
  sandbox.globalThis = sandbox;
  sandbox.self = sandbox;
  vm.createContext(sandbox);
  vm.runInContext(read("js/strings.js"), sandbox, { filename: "js/strings.js" });
  assert.ok(sandbox.NIS2 && sandbox.NIS2.strings, "strings.js must expose NIS2.strings");
  return sandbox.NIS2.strings;
}

function loadReport() {
  const sandbox = { console };
  sandbox.window = sandbox;
  sandbox.globalThis = sandbox;
  sandbox.self = sandbox;
  vm.createContext(sandbox);
  vm.runInContext(read("js/strings.js"), sandbox, { filename: "js/strings.js" });
  vm.runInContext(read("js/scoring.js"), sandbox, { filename: "js/scoring.js" });
  vm.runInContext(read("js/report.js"), sandbox, { filename: "js/report.js" });
  assert.ok(sandbox.NIS2 && sandbox.NIS2.report, "report.js must expose NIS2.report");
  return sandbox.NIS2;
}

function loadMapper() {
  const sandbox = { console };
  sandbox.window = sandbox;
  sandbox.globalThis = sandbox;
  sandbox.self = sandbox;
  vm.createContext(sandbox);
  vm.runInContext(read("js/strings.js"), sandbox, { filename: "js/strings.js" });
  vm.runInContext(read("js/redhat-mapper.js"), sandbox, { filename: "js/redhat-mapper.js" });
  assert.ok(sandbox.NIS2 && sandbox.NIS2.redhatMapper, "redhat-mapper.js must expose NIS2.redhatMapper");
  return sandbox.NIS2;
}

function tinyBank() {
  return {
    schemaVersion: "1.2.0",
    domains: [
      {
        id: "d1",
        chapter: 1,
        title: "Policy",
        questions: [
          { id: "qa", prompt: "Prompt A", enisaRef: "Annex 1.1", auditEvidence: ["Evidence A1"] },
        ],
      },
    ],
  };
}

function tinyCatalogue() {
  return {
    catalogVersion: "1.2.0",
    compatibleAssessmentSchema: "1.x",
    solutions: {
      "p-a": {
        name: "Product A",
        layer: "Platform",
        tagline: "Tag A",
        capabilities: ["cap-a"],
        evidenceGenerated: ["ev-a"],
        ecosystemIntegrations: [],
        lifecycle: "ga",
        status: "proposed",
      },
    },
    questionMappings: [
      { questionId: "qa", coverage: "redhat_core", solutionIds: ["p-a"], howItHelps: "Helps A", confidence: "high", status: "proposed" },
    ],
  };
}

const REQUIRED_PHRASES = [
  "eight entity types",
  "voluntary good practice",
  "not a legal requirement",
  "national law",
  "competent national authority",
  "indicative self-assessment",
  "2024/2690",
  "ENISA",
];

describe("NIS-062 hygiene (SPEC 2.5, NFR-6)", () => {
  it("strings, report and mapper stay classic scripts with no fetch/innerHTML", () => {
    for (const rel of ["js/strings.js", "js/report.js", "js/redhat-mapper.js", "js/app.js"]) {
      const code = read(rel);
      assert.doesNotMatch(code, /^\s*import\s+/m, `${rel}: no ES import syntax (SPEC 2.5)`);
      assert.doesNotMatch(code, /^\s*export\s+(default|const|let|var|function|class|\{)/m, `${rel}: no ES export syntax`);
      assert.doesNotMatch(code, /fetch\s*\(/, `${rel}: no fetch() for data`);
      assert.doesNotMatch(code, /innerHTML/, `${rel}: no innerHTML (NFR-6)`);
    }
  });
});

describe("NIS-062 shared strings module", () => {
  it("exposes APPLICABILITY_STATEMENT with the eight-type scope", () => {
    const strings = loadStrings();
    assert.ok(typeof strings.APPLICABILITY_STATEMENT === "string", "NIS2.strings.APPLICABILITY_STATEMENT must exist");
    for (const phrase of REQUIRED_PHRASES) {
      assert.ok(
        strings.APPLICABILITY_STATEMENT.includes(phrase),
        `APPLICABILITY_STATEMENT must contain: ${phrase}`
      );
    }
  });

  it("reportAttribution reuses the applicability statement", () => {
    const strings = loadStrings();
    const combined = strings.reportAttribution();
    assert.ok(combined.includes(strings.APPLICABILITY_STATEMENT.slice(0, 40)), "reportAttribution must reuse APPLICABILITY_STATEMENT");
    assert.ok(combined.includes(strings.DISCLAIMER.slice(0, 20)), "reportAttribution must keep the disclaimer");
  });
});

describe("NIS-062 applicability in the app", () => {
  it("index.html carries an #applicability fallback in the footer", () => {
    const html = read("index.html");
    assert.ok(html.includes('id="applicability"'), "footer must keep an #applicability element");
    for (const phrase of REQUIRED_PHRASES) {
      assert.ok(html.includes(phrase), `index.html fallback must contain: ${phrase}`);
    }
  });

  it("app.js populates #applicability from NIS2.strings via textContent", () => {
    const code = read("js/app.js");
    assert.ok(code.includes("APPLICABILITY_STATEMENT"), "app.js must read the shared applicability string");
    assert.ok(code.includes('getElementById("applicability")') || code.includes("getElementById('applicability')"), "app.js must target #applicability");
    assert.ok(code.includes("textContent"), "footer wiring must use textContent (NFR-6)");
  });

  it("print footer still prints the applicability notice", () => {
    const css = read("css/print.css");
    assert.ok(css.includes(".site-footer"), "footer (applicability/disclaimer) must print");
  });
});

describe("NIS-062 applicability in every report", () => {
  it("executive Markdown report carries an Applicability section", () => {
    const NIS2 = loadReport();
    const md = NIS2.report.buildReportMarkdown(
      tinyBank(),
      { qa: { score: 1 } },
      { metadata: { organization: "Example AB", entityClassification: "essential", targetBaseline: 3.0 }, now: "2026-12-05T10:00:00Z" }
    );
    assert.ok(md.includes("## Applicability"), "executive report must have an Applicability section");
    for (const phrase of REQUIRED_PHRASES) {
      assert.ok(md.includes(phrase), `executive report must contain: ${phrase}`);
    }
    assert.ok(md.includes("## Attribution"), "executive report must keep the Attribution section");
    assert.ok(typeof NIS2.report.applicabilityText === "function", "report must expose applicabilityText");
    assert.ok(NIS2.report.toMarkdown(tinyBank(), {}).includes("## Applicability"), "toMarkdown must carry Applicability");
    assert.ok(NIS2.report.toMarkdown().includes("## Applicability"), "attribution-only fallback must carry Applicability");
  });

  it("playbook Markdown carries an Applicability section", () => {
    const NIS2 = loadMapper();
    const md = NIS2.redhatMapper.buildPlaybookMarkdown(
      tinyBank(),
      tinyCatalogue(),
      { qa: { score: 0 } },
      { metadata: { organization: "Example AB" }, target: 3.0, sourceName: "current session", now: "2026-12-05T10:00:00Z" }
    );
    assert.ok(md.includes("## Applicability"), "playbook must have an Applicability section");
    for (const phrase of REQUIRED_PHRASES) {
      assert.ok(md.includes(phrase), `playbook must contain: ${phrase}`);
    }
    assert.ok(md.includes("## Attribution"), "playbook must keep the Attribution section");
    assert.ok(typeof NIS2.redhatMapper.playbookApplicabilityText === "function", "mapper must expose playbookApplicabilityText");
  });

  it("real bank and catalogue reports carry the statement", () => {
    const NIS2rep = loadReport();
    const bank = loadJson("data/nis2-assessment.json");
    const md = NIS2rep.report.buildReportMarkdown(bank, {}, { target: 3.0, metadata: {} });
    assert.ok(md.includes("## Applicability"), "full-bank report must carry Applicability");
    assert.ok(md.includes("eight entity types"), "full-bank report must state the eight-type scope");
    const NIS2map = loadMapper();
    const catalogue = loadJson("data/redhat-solutions.json");
    const play = NIS2map.redhatMapper.buildPlaybookMarkdown(bank, catalogue, {}, { target: 3.0, metadata: {} });
    assert.ok(play.includes("## Applicability"), "full playbook must carry Applicability");
    assert.ok(play.includes("voluntary good practice"), "full playbook must state voluntary good practice");
  });
});
