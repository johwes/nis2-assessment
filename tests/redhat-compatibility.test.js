"use strict";

// NIS-045: catalogue and assessment compatibility check.
// Acceptance: a warning is shown for a version mismatch and for unmapped
// questions. Uses node --test only, no network, no external DOM library.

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
  return JSON.parse(fs.readFileSync(path.join(ROOT, rel), "utf8"));
}

function loadMapper() {
  const sandbox = { console };
  sandbox.window = sandbox;
  sandbox.globalThis = sandbox;
  sandbox.self = sandbox;
  vm.createContext(sandbox);
  vm.runInContext(read("js/redhat-mapper.js"), sandbox, { filename: "js/redhat-mapper.js" });
  assert.ok(sandbox.NIS2 && sandbox.NIS2.redhatMapper, "redhat-mapper.js must expose NIS2.redhatMapper");
  return sandbox.NIS2.redhatMapper;
}

function plain(value) {
  return JSON.parse(JSON.stringify(value));
}

function versionedBank(version, extraIds) {
  const ids = extraIds || ["qa", "qb"];
  return {
    schemaVersion: version,
    domains: [
      {
        id: "d1",
        questions: ids.map((id) => ({ id, prompt: "Prompt " + id })),
      },
    ],
  };
}

function versionedCatalogue(range, mappings, catalogVersion) {
  return {
    catalogVersion: catalogVersion || "1.2.0",
    compatibleAssessmentSchema: range,
    solutions: {
      "p-a": {
        name: "Product A",
        layer: "Platform",
        tagline: "A",
        capabilities: ["cap-a"],
        evidenceGenerated: ["ev-a"],
        ecosystemIntegrations: [],
        lifecycle: "ga",
        status: "proposed",
      },
    },
    questionMappings: mappings,
  };
}

function fullMappings() {
  return [
    { questionId: "qa", coverage: "redhat_core", solutionIds: ["p-a"], howItHelps: "Helps A", confidence: "high", status: "proposed" },
    { questionId: "qb", coverage: "out_of_scope", solutionIds: [], howItHelps: "Governance responsibility.", confidence: "high", status: "proposed" },
  ];
}

// --- Minimal fake DOM (mirrors tests/redhat-tab.test.js) ---

function FakeElement(tag, doc) {
  this.tagName = String(tag).toUpperCase();
  this.ownerDocument = doc || null;
  this.children = [];
  this.parentNode = null;
  this.attrs = {};
  this._listeners = {};
  this._text = "";
  this.value = "";
  this.checked = false;
  this.files = [];
}

Object.defineProperty(FakeElement.prototype, "firstChild", {
  get() {
    return this.children.length > 0 ? this.children[0] : null;
  },
});

Object.defineProperty(FakeElement.prototype, "textContent", {
  get() {
    let out = this._text;
    for (const child of this.children) {
      if (child && typeof child.textContent === "string") {
        out += (out && child.textContent ? " " : "") + child.textContent;
      } else if (typeof child === "string") {
        out += child;
      }
    }
    return out;
  },
  set(v) {
    this._text = v == null ? "" : String(v);
  },
});

FakeElement.prototype.setAttribute = function (name, value) {
  this.attrs[String(name)] = String(value);
};

FakeElement.prototype.getAttribute = function (name) {
  return Object.prototype.hasOwnProperty.call(this.attrs, name) ? this.attrs[name] : null;
};

FakeElement.prototype.appendChild = function (child) {
  child.parentNode = this;
  this.children.push(child);
  return child;
};

FakeElement.prototype.removeChild = function (child) {
  const idx = this.children.indexOf(child);
  if (idx === -1) {
    throw new Error("removeChild: child not found");
  }
  this.children.splice(idx, 1);
  child.parentNode = null;
  return child;
};

FakeElement.prototype.addEventListener = function (type, fn) {
  if (!this._listeners[type]) {
    this._listeners[type] = [];
  }
  this._listeners[type].push(fn);
};

function makeDoc() {
  return {
    createElement(tag) {
      return new FakeElement(tag, this);
    },
  };
}

describe("NIS-045 hygiene (SPEC 2.5, NFR-6)", () => {
  it("stays a classic script with no fetch/innerHTML", () => {
    const code = read("js/redhat-mapper.js");
    assert.doesNotMatch(code, /^\s*import\s+/m, "no ES import syntax (SPEC 2.5)");
    assert.doesNotMatch(code, /^\s*export\s+(default|const|let|var|function|class|\{)/m, "no ES export syntax");
    assert.doesNotMatch(code, /fetch\s*\(/, "no fetch() for data");
    assert.doesNotMatch(code, /innerHTML/, "no innerHTML (NFR-6)");
  });

  it("exposes the compatibility API", () => {
    const mapper = loadMapper();
    assert.equal(typeof mapper.isCompatibleAssessment, "function", "must expose isCompatibleAssessment");
    assert.equal(typeof mapper.checkCatalogueCompatibility, "function", "must expose checkCatalogueCompatibility");
  });
});

describe("NIS-045 version-range matching", () => {
  it("accepts a bank version inside the catalogue range", () => {
    const mapper = loadMapper();
    assert.equal(mapper.isCompatibleAssessment("1.2.0", "1.x"), true);
    assert.equal(mapper.isCompatibleAssessment("1.0.0", "1.x"), true);
    assert.equal(mapper.isCompatibleAssessment("1.2.5", "1.2"), true);
    assert.equal(mapper.isCompatibleAssessment("1.2.0", "1.2.0"), true);
    assert.equal(mapper.isCompatibleAssessment("1.2.1", "1.2.x"), true);
  });

  it("rejects major and minor drift", () => {
    const mapper = loadMapper();
    assert.equal(mapper.isCompatibleAssessment("2.0.0", "1.x"), false);
    assert.equal(mapper.isCompatibleAssessment("1.3.0", "1.2.x"), false);
    assert.equal(mapper.isCompatibleAssessment("1.2.1", "1.2.0"), false);
  });

  it("rejects missing or malformed versions without throwing", () => {
    const mapper = loadMapper();
    assert.equal(mapper.isCompatibleAssessment(null, "1.x"), false);
    assert.equal(mapper.isCompatibleAssessment("1.2.0", null), false);
    assert.equal(mapper.isCompatibleAssessment("bogus", "1.x"), false);
    assert.equal(mapper.isCompatibleAssessment("1.2.0", "bogus"), false);
    assert.equal(plain(mapper.isCompatibleAssessment("bogus", "bogus")), false);
  });
});

describe("NIS-045 checkCatalogueCompatibility", () => {
  it("reports the shipped bank and catalogue as compatible with no warnings", () => {
    const mapper = loadMapper();
    const bank = loadJson("data/nis2-assessment.json");
    const catalogue = loadJson("data/redhat-solutions.json");
    const result = plain(mapper.checkCatalogueCompatibility(bank, catalogue));
    assert.equal(result.bankVersion, "1.2.0");
    assert.equal(result.compatibleRange, "1.x");
    assert.equal(result.compatible, true);
    assert.deepEqual(result.unmappedQuestionIds, []);
    assert.deepEqual(result.orphanMappingIds, []);
    assert.deepEqual(result.warnings, []);
  });

  it("warns on a major version mismatch", () => {
    const mapper = loadMapper();
    const bank = versionedBank("2.0.0");
    const catalogue = versionedCatalogue("1.x", fullMappings());
    const result = plain(mapper.checkCatalogueCompatibility(bank, catalogue));
    assert.equal(result.compatible, false);
    assert.ok(result.warnings.length >= 1, "must warn on version mismatch");
    assert.ok(
      result.warnings.some((w) => w.includes("not covered") && w.includes("2.0.0") && w.includes("1.x")),
      "warning must name the bank version and the catalogue range: " + JSON.stringify(result.warnings)
    );
  });

  it("warns when versions are missing or invalid", () => {
    const mapper = loadMapper();
    const noBankVersion = plain(mapper.checkCatalogueCompatibility({ domains: [] }, versionedCatalogue("1.x", [])));
    assert.ok(noBankVersion.warnings.some((w) => w.includes("could not be verified")), "bank warning expected");
    assert.equal(noBankVersion.compatible, false);
    const noRange = plain(mapper.checkCatalogueCompatibility(versionedBank("1.2.0"), { catalogVersion: "1.2.0", solutions: {}, questionMappings: [] }));
    assert.ok(noRange.warnings.some((w) => w.includes("could not be verified")), "range warning expected");
    assert.equal(noRange.compatible, false);
  });

  it("warns for unmapped bank questions and lists their ids", () => {
    const mapper = loadMapper();
    const bank = versionedBank("1.2.0", ["qa", "qb", "q-new"]);
    const catalogue = versionedCatalogue("1.x", fullMappings());
    const result = plain(mapper.checkCatalogueCompatibility(bank, catalogue));
    assert.deepEqual(result.unmappedQuestionIds, ["q-new"]);
    assert.equal(result.compatible, false);
    assert.ok(
      result.warnings.some((w) => w.includes("have no mapping") && w.includes("q-new")),
      "unmapped warning must name the question: " + JSON.stringify(result.warnings)
    );
  });

  it("warns for orphan mappings that point outside the bank", () => {
    const mapper = loadMapper();
    const bank = versionedBank("1.2.0", ["qa"]);
    const catalogue = versionedCatalogue("1.x", [
      { questionId: "qa", coverage: "redhat_core", solutionIds: ["p-a"], howItHelps: "Helps A", confidence: "high", status: "proposed" },
      { questionId: "q-ghost", coverage: "ecosystem_only", solutionIds: [], howItHelps: "Needs partner tooling for ghost.", confidence: "high", status: "proposed" },
    ]);
    const result = plain(mapper.checkCatalogueCompatibility(bank, catalogue));
    assert.deepEqual(result.orphanMappingIds, ["q-ghost"]);
    assert.equal(result.compatible, false);
    assert.ok(
      result.warnings.some((w) => w.includes("not in the assessment bank") && w.includes("q-ghost")),
      "orphan warning must name the mapping: " + JSON.stringify(result.warnings)
    );
  });
});

describe("NIS-045 analyze() and Tab 3 UI surface the warnings", () => {
  it("analyze() carries the compatibility warnings and unmapped ids", () => {
    const mapper = loadMapper();
    const bank = versionedBank("2.0.0", ["qa", "qb", "q-new"]);
    const catalogue = versionedCatalogue("1.x", fullMappings());
    const result = plain(mapper.analyze(bank, catalogue, { qa: { score: 0 } }, 3.0));
    assert.deepEqual(result.unmappedQuestionIds, ["q-new"]);
    assert.ok(result.warnings.some((w) => w.includes("not covered")), "version warning must survive analyze()");
    assert.ok(result.warnings.some((w) => w.includes("have no mapping")), "unmapped warning must survive analyze()");
    assert.ok(result.compatibility, "analyze() must expose the compatibility report");
    assert.equal(result.compatibility.compatible, false);
  });

  it("analyze() stays clean for compatible, fully mapped data", () => {
    const mapper = loadMapper();
    const bank = loadJson("data/nis2-assessment.json");
    const catalogue = loadJson("data/redhat-solutions.json");
    const result = plain(mapper.analyze(bank, catalogue, { "1-1-policy-security": { score: 0 } }, 3.0));
    assert.deepEqual(result.unmappedQuestionIds, []);
    assert.deepEqual(result.warnings, []);
  });

  it("render() shows the version and unmapped warnings in Tab 3", () => {
    const mapper = loadMapper();
    const doc = makeDoc();
    const host = new FakeElement("div", doc);
    const bank = versionedBank("2.0.0", ["qa", "qb", "q-new"]);
    const catalogue = versionedCatalogue("1.x", fullMappings());
    const model = mapper.render(host, {
      bank,
      catalogue,
      responses: { qa: { score: 0 }, "q-new": { score: 0 } },
      target: 3.0,
      metadata: {},
      sourceName: "current session",
      doc,
    });
    assert.ok(model.warnings.length >= 2, "render model must carry both warnings");
    const text = host.textContent;
    assert.ok(text.includes("not covered"), "Tab 3 must show the version mismatch warning");
    assert.ok(text.includes("have no mapping"), "Tab 3 must show the unmapped-questions warning");
    assert.ok(text.includes("Mapping notes"), "warnings must render under the Mapping notes section");
  });
});
