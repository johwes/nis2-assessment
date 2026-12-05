"use strict";

// NIS-044: ecosystem + out-of-scope panels and coverage summary (FR-R5 + FR-R6).
// Acceptance: always visible when applicable gaps exist; coverage summary
// shows "X of Y gaps addressable by Red Hat".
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

FakeElement.prototype.removeAttribute = function (name) {
  delete this.attrs[String(name)];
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
  const doc = {
    createElement(tag) {
      return new FakeElement(tag, doc);
    },
  };
  return doc;
}

function makeHost(doc, id) {
  const host = new FakeElement("div", doc);
  host.setAttribute("id", id);
  return host;
}

function loadTab() {
  const sandbox = { console };
  sandbox.window = sandbox;
  sandbox.globalThis = sandbox;
  sandbox.self = sandbox;
  vm.createContext(sandbox);
  vm.runInContext(read("js/state.js"), sandbox, { filename: "js/state.js" });
  vm.runInContext(read("js/redhat-mapper.js"), sandbox, { filename: "js/redhat-mapper.js" });
  assert.ok(sandbox.NIS2 && sandbox.NIS2.redhatMapper, "redhat-mapper.js must expose NIS2.redhatMapper");
  return sandbox.NIS2;
}

function tinyBank() {
  return {
    domains: [
      {
        id: "d1",
        chapter: 1,
        title: "Policy",
        questions: [
          { id: "qa", prompt: "Prompt A", enisaRef: "Annex 1.1" },
          { id: "qb", prompt: "Prompt B", enisaRef: "Annex 1.2" },
          { id: "qc", prompt: "Prompt C", enisaRef: "Annex 1.3" },
          { id: "qd", prompt: "Prompt D", enisaRef: "Annex 1.4" },
        ],
      },
    ],
  };
}

function tinyCatalogue() {
  return {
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
      { questionId: "qb", coverage: "redhat_plus_ecosystem", solutionIds: ["p-a"], howItHelps: "Helps B with a partner", confidence: "high", status: "proposed" },
      { questionId: "qc", coverage: "ecosystem_only", solutionIds: [], howItHelps: "Needs partner tooling.", confidence: "high", status: "proposed" },
      { questionId: "qd", coverage: "out_of_scope", solutionIds: [], howItHelps: "Governance responsibility.", confidence: "high", status: "proposed" },
    ],
  };
}

function plain(value) {
  return JSON.parse(JSON.stringify(value));
}

describe("NIS-044 hygiene (SPEC 2.5, NFR-6)", () => {
  it("stays a classic script with no fetch/innerHTML", () => {
    const code = read("js/redhat-mapper.js");
    assert.doesNotMatch(code, /^\s*import\s+/m, "no ES import syntax (SPEC 2.5)");
    assert.doesNotMatch(code, /^\s*export\s+(default|const|let|var|function|class|\{)/m, "no ES export syntax");
    assert.doesNotMatch(code, /fetch\s*\(/, "no fetch() for data");
    assert.doesNotMatch(code, /innerHTML/, "no innerHTML (NFR-6)");
    assert.ok(code.includes("textContent"), "Tab 3 UI must use textContent");
  });

  it("exposes the NIS-044 pure API alongside the earlier mapper API", () => {
    const NIS2 = loadTab();
    for (const name of ["partitionGaps", "summarizeCoverage", "coverageSummaryText", "findGaps", "rankProducts", "analyze", "render"]) {
      assert.ok(NIS2.redhatMapper[name] !== undefined, `redhatMapper must expose ${name}`);
    }
  });
});

describe("NIS-044 pure coverage (FR-R6)", () => {
  it("partitions gaps by coverage", () => {
    const NIS2 = loadTab();
    const gaps = plain(NIS2.redhatMapper.findGaps(
      tinyBank(),
      tinyCatalogue(),
      { qa: { score: 0 }, qb: { score: 0 }, qc: { score: 0 }, qd: { score: 0 } },
      3.0
    ));
    const parts = plain(NIS2.redhatMapper.partitionGaps(gaps));
    assert.deepEqual(parts.redhat.map((g) => g.questionId).sort(), ["qa", "qb"]);
    assert.deepEqual(parts.ecosystemOnly.map((g) => g.questionId), ["qc"]);
    assert.deepEqual(parts.outOfScope.map((g) => g.questionId), ["qd"]);
    assert.deepEqual(parts.unmapped, []);
  });

  it("summarises addressable gaps and tolerates malformed input", () => {
    const NIS2 = loadTab();
    const gaps = plain(NIS2.redhatMapper.findGaps(
      tinyBank(),
      tinyCatalogue(),
      { qa: { score: 0 }, qb: { score: 0 }, qc: { score: 0 }, qd: { score: 0 } },
      3.0
    ));
    const summary = plain(NIS2.redhatMapper.summarizeCoverage(gaps));
    assert.equal(summary.total, 4);
    assert.equal(summary.redhatAddressable, 2, "redhat_core + redhat_plus_ecosystem are addressable");
    assert.equal(summary.redhatCore, 1);
    assert.equal(summary.redhatPlusEcosystem, 1);
    assert.equal(summary.ecosystemOnly, 1);
    assert.equal(summary.outOfScope, 1);
    assert.equal(summary.unmapped, 0);
    assert.deepEqual(plain(NIS2.redhatMapper.summarizeCoverage(null)), {
      total: 0, redhatAddressable: 0, redhatCore: 0, redhatPlusEcosystem: 0,
      ecosystemOnly: 0, outOfScope: 0, unmapped: 0,
    });
    assert.deepEqual(plain(NIS2.redhatMapper.partitionGaps("bogus")).redhat, []);
  });

  it("formats the FR-R6 summary line", () => {
    const NIS2 = loadTab();
    const text = NIS2.redhatMapper.coverageSummaryText({
      total: 4, redhatAddressable: 2, redhatCore: 1, redhatPlusEcosystem: 1,
      ecosystemOnly: 1, outOfScope: 1, unmapped: 0,
    });
    assert.ok(text.includes("2 of 4 gaps addressable by Red Hat"), `summary must name the addressable count, got: ${text}`);
    assert.ok(text.includes("partner"), "summary must mention partner tooling");
    assert.ok(text.includes("governance"), "summary must mention governance/physical");
  });

  it("excludes N/A answers from coverage (FR-A6)", () => {
    const NIS2 = loadTab();
    const gaps = plain(NIS2.redhatMapper.findGaps(
      tinyBank(),
      tinyCatalogue(),
      { qa: { score: 0 }, qc: { score: 0, na: true, naJustification: "x" }, qd: { score: 0 } },
      3.0
    ));
    const summary = plain(NIS2.redhatMapper.summarizeCoverage(gaps));
    assert.equal(summary.total, 2);
    assert.equal(summary.ecosystemOnly, 0, "N/A ecosystem gap must not be counted");
  });

  it("analyze() carries the coverage summary", () => {
    const NIS2 = loadTab();
    const result = plain(NIS2.redhatMapper.analyze(
      tinyBank(), tinyCatalogue(),
      { qa: { score: 0 }, qc: { score: 0 }, qd: { score: 0 } }, 3.0
    ));
    assert.equal(result.coverage.total, 3);
    assert.equal(result.coverage.redhatAddressable, 1);
    assert.equal(result.coverage.ecosystemOnly, 1);
    assert.equal(result.coverage.outOfScope, 1);
  });
});

describe("NIS-044 panels (FR-R5: always visible when gaps exist)", () => {
  it("renders coverage, ecosystem and governance panels with their gaps", () => {
    const NIS2 = loadTab();
    const doc = makeDoc();
    const host = makeHost(doc, "redhat-root");
    const model = NIS2.redhatMapper.render(host, {
      bank: tinyBank(),
      catalogue: tinyCatalogue(),
      responses: { qa: { score: 0 }, qc: { score: 0 }, qd: { score: 0 } },
      target: 3.0,
      metadata: {},
      sourceName: "current session",
      doc,
    });
    assert.ok(model.coverage, "render model must carry coverage");
    assert.equal(model.coverage.total, 3);
    const text = host.textContent;
    assert.ok(text.includes("Mapping coverage"), "coverage section must be labelled");
    assert.ok(text.includes("1 of 3 gaps addressable by Red Hat"), `coverage line must show X of Y, got: ${text.slice(0, 400)}`);
    assert.ok(text.includes("Ecosystem and partner tooling"), "ecosystem panel must be labelled");
    assert.ok(text.includes("needs partner or third-party tooling"), "ecosystem panel must explain itself");
    assert.ok(text.includes("Prompt C"), "ecosystem panel must list its gap");
    assert.ok(text.includes("Governance and physical gaps"), "governance panel must be labelled");
    assert.ok(text.includes("no product claim"), "governance panel must state no product claim");
    assert.ok(text.includes("Prompt D"), "governance panel must list its gap");
  });

  it("keeps both panels visible even when their category is empty (never hidden)", () => {
    const NIS2 = loadTab();
    const doc = makeDoc();
    const host = makeHost(doc, "redhat-root");
    NIS2.redhatMapper.render(host, {
      bank: tinyBank(),
      catalogue: tinyCatalogue(),
      responses: { qa: { score: 0 } },
      target: 3.0,
      metadata: {},
      sourceName: "current session",
      doc,
    });
    const text = host.textContent;
    assert.ok(text.includes("Ecosystem and partner tooling"), "ecosystem panel must render even when empty");
    assert.ok(text.includes("No ecosystem-only gaps"), "empty ecosystem panel must say so");
    assert.ok(text.includes("Governance and physical gaps"), "governance panel must render even when empty");
    assert.ok(text.includes("No governance/physical gaps"), "empty governance panel must say so");
    assert.ok(text.includes("1 of 1 gaps addressable by Red Hat"));
  });

  it("shows coverage and empty panels when answers meet the target", () => {
    const NIS2 = loadTab();
    const doc = makeDoc();
    const host = makeHost(doc, "redhat-root");
    const model = NIS2.redhatMapper.render(host, {
      bank: tinyBank(),
      catalogue: tinyCatalogue(),
      responses: { qa: { score: 3 }, qb: { score: 3 } },
      target: 3.0,
      metadata: {},
      sourceName: "current session",
      doc,
    });
    assert.deepEqual(plain(model.gaps), []);
    const text = host.textContent;
    assert.ok(text.includes("Mapping coverage"), "coverage must render even with zero gaps");
    assert.ok(text.includes("0 of 0 gaps addressable by Red Hat"));
    assert.ok(text.includes("Ecosystem and partner tooling"));
    assert.ok(text.includes("Governance and physical gaps"));
  });

  it("only touches its own host (FR-R8)", () => {
    const NIS2 = loadTab();
    const doc = makeDoc();
    const tab3 = makeHost(doc, "redhat-root");
    const tab1 = makeHost(doc, "assessment-root");
    tab1.textContent = "tab1-marker";
    NIS2.redhatMapper.render(tab3, {
      bank: tinyBank(),
      catalogue: tinyCatalogue(),
      responses: { qc: { score: 0 } },
      target: 3.0,
      metadata: {},
      sourceName: "current session",
      doc,
    });
    assert.equal(tab1.textContent, "tab1-marker", "Tab 1 must be untouched (FR-R8)");
    assert.ok(tab3.children.length > 0);
  });
});

describe("NIS-044 real data", () => {
  it("populates both panels from the shipped bank and catalogue", () => {
    const NIS2 = loadTab();
    const bank = loadJson("data/nis2-assessment.json");
    const catalogue = loadJson("data/redhat-solutions.json");
    const expectedAddressable = catalogue.questionMappings.filter((m) =>
      m.coverage === "redhat_core" || m.coverage === "redhat_plus_ecosystem").length;
    const expectedEco = catalogue.questionMappings.filter((m) => m.coverage === "ecosystem_only").length;
    const expectedOos = catalogue.questionMappings.filter((m) => m.coverage === "out_of_scope").length;
    const doc = makeDoc();
    const host = makeHost(doc, "redhat-root");
    const responses = {};
    for (const domain of bank.domains) {
      for (const question of domain.questions) {
        responses[question.id] = { score: 1 };
      }
    }
    const model = NIS2.redhatMapper.render(host, {
      bank, catalogue, responses, target: 3.0,
      metadata: { organization: "Sample", entityClassification: "essential", targetBaseline: 3.0 },
      sourceName: "current session",
      doc,
    });
    assert.equal(model.coverage.total, bank.domains.reduce((n, d) => n + d.questions.length, 0));
    assert.equal(model.coverage.redhatAddressable, expectedAddressable);
    assert.equal(model.coverage.ecosystemOnly, expectedEco);
    assert.equal(model.coverage.outOfScope, expectedOos);
    const text = host.textContent;
    assert.ok(text.includes(`${expectedAddressable} of ${model.coverage.total} gaps addressable by Red Hat`));
    assert.ok(text.includes("Ecosystem and partner tooling"));
    assert.ok(text.includes("Governance and physical gaps"));
    assert.ok(expectedEco > 0 && expectedOos > 0, "shipped data must exercise both panels");
  });
});
