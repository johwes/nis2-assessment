"use strict";

// NIS-032: Import with validation (FR-I2).
// Acceptance: non-destructive on error; handles unknown IDs and version
// mismatch per SPEC 3.2; 2 MB limit.
// Uses node --test only, no network, no external DOM library.

const { describe, it } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const ROOT = path.resolve(__dirname, "..");
const { validate } = require("../scripts/schema-validate");

function read(rel) {
  return fs.readFileSync(path.join(ROOT, rel), "utf8");
}

function loadStateOnly() {
  const sandbox = { console };
  sandbox.window = sandbox;
  sandbox.globalThis = sandbox;
  sandbox.self = sandbox;
  vm.createContext(sandbox);
  vm.runInContext(read("js/state.js"), sandbox, { filename: "js/state.js" });
  assert.ok(sandbox.NIS2 && sandbox.NIS2.state, "state.js must expose NIS2.state");
  return sandbox.NIS2.state;
}

function loadScoringAndState() {
  const sandbox = { console };
  sandbox.window = sandbox;
  sandbox.globalThis = sandbox;
  sandbox.self = sandbox;
  vm.createContext(sandbox);
  vm.runInContext(read("js/scoring.js"), sandbox, { filename: "js/scoring.js" });
  vm.runInContext(read("js/state.js"), sandbox, { filename: "js/state.js" });
  return sandbox.NIS2;
}

function loadBank() {
  return JSON.parse(read("data/nis2-assessment.json"));
}

function firstQuestions(bank, n) {
  const out = [];
  for (const d of bank.domains) {
    for (const q of d.questions || []) {
      out.push({ domainId: d.id, questionId: q.id });
      if (out.length >= n) {
        return out;
      }
    }
  }
  return out;
}

function validDoc(bank, overrides) {
  const [a, b] = firstQuestions(bank, 2);
  const base = {
    exportVersion: "1.2.0",
    assessmentSchemaVersion: "1.2.0",
    exportedAt: "2026-12-05T13:00:00.000Z",
    metadata: { organization: "Example Energy Grid AB", entityClassification: "essential", targetBaseline: 3.0 },
    responses: {
      [a.questionId]: { score: 1, notes: "Partial inventory." },
      [b.questionId]: { score: 3 },
    },
    computed: { domainScores: {}, overall: null },
  };
  return Object.assign(base, overrides || {});
}

// --- Minimal fake DOM (mirrors tests/export.test.js) ---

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
        out += out && child.textContent ? " " + child.textContent : child.textContent;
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
  delete this.attrs[name];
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

FakeElement.prototype.click = function () {
  const handlers = this._listeners.click || [];
  for (const fn of handlers) {
    fn.call(this, {});
  }
};

function makeDoc() {
  const elements = {};
  const doc = {
    createElement(tag) {
      return new FakeElement(tag, doc);
    },
    getElementById(id) {
      return elements[id] || null;
    },
    _register(id, el) {
      elements[id] = el;
    },
  };
  return doc;
}

function makeHost(doc, id) {
  const host = new FakeElement("div", doc);
  host.setAttribute("id", id || "import-controls");
  doc._register(host.getAttribute("id"), host);
  return host;
}

function fire(el, type, event) {
  const handlers = el._listeners[type] || [];
  for (const fn of handlers) {
    fn.call(el, event || {});
  }
}

describe("NIS-032 hygiene (SPEC 2.5, NFR-6)", () => {
  it("stays a classic script with no fetch/innerHTML and no runtime CDN", () => {
    const code = read("js/state.js");
    assert.doesNotMatch(code, /^\s*import\s+/m, "no ES import syntax (SPEC 2.5)");
    assert.doesNotMatch(code, /^\s*export\s+(default|const|let|var|function|class|\{)/m, "no ES export syntax");
    assert.doesNotMatch(code, /fetch\s*\(/, "no fetch() for data");
    assert.doesNotMatch(code, /innerHTML/, "no innerHTML (NFR-6)");
  });

  it("exposes the import API", () => {
    const state = loadStateOnly();
    for (const name of [
      "MAX_IMPORT_BYTES",
      "parseSemver",
      "checkExportVersion",
      "parseImportJson",
      "validateImportDocument",
      "buildImportState",
      "importFromText",
      "renderImportControls",
    ]) {
      assert.ok(state[name] !== undefined, `state must expose ${name}`);
    }
    assert.equal(state.MAX_IMPORT_BYTES, 2 * 1024 * 1024, "2 MB limit");
  });

  it("index.html provides the import host and loads state.js as a classic script", () => {
    const html = read("index.html");
    assert.ok(html.includes('src="js/state.js"'), "must load js/state.js");
    assert.ok(html.includes('id="import-controls"'), "must provide #import-controls host");
    assert.doesNotMatch(html, /type\s*=\s*["']module["']/);
  });
});

describe("NIS-032 export -> import round-trip (SPEC 3.2)", () => {
  it("a file built by buildExportDocument imports cleanly and validates", () => {
    const NIS2 = loadScoringAndState();
    const bank = loadBank();
    const [a] = firstQuestions(bank, 1);
    const doc = NIS2.state.buildExportDocument(
      bank,
      {
        metadata: { organization: "Example AB", entityClassification: "essential", targetBaseline: 3.0 },
        responses: { [a.questionId]: { score: 2, notes: "hi" } },
      },
      { now: "2026-12-05T13:00:00Z" }
    );
    const schema = JSON.parse(read("schemas/export.schema.json"));
    assert.deepEqual(validate(doc, schema), [], "export must validate");
    const json = NIS2.state.exportJsonString(doc);
    const result = NIS2.state.importFromText(json, bank);
    assert.equal(result.ok, true, `import must succeed, got ${JSON.stringify(result.errors)}`);
    assert.equal(result.state.metadata.organization, "Example AB");
    assert.equal(result.state.responses[a.questionId].score, 2);
    assert.equal(result.state.responses[a.questionId].notes, "hi");
    assert.equal(result.errors.length, 0);
  });

  it("computed is ignored: a tampered computed block still imports from responses", () => {
    const state = loadStateOnly();
    const bank = loadBank();
    const [a] = firstQuestions(bank, 1);
    const doc = validDoc(bank);
    doc.computed = { domainScores: { nonsense: 99 }, overall: 99 };
    const result = state.importFromText(JSON.stringify(doc), bank);
    assert.equal(result.ok, true);
    assert.equal(result.state.responses[a.questionId].score, 1);
    assert.ok(!("computed" in result.state), "applied state must not carry computed");
  });
});

describe("NIS-032 version handling (SPEC 3.2)", () => {
  it("exact version imports with no warning", () => {
    const state = loadStateOnly();
    const bank = loadBank();
    const result = state.importFromText(JSON.stringify(validDoc(bank)), bank);
    assert.equal(result.ok, true);
    assert.equal(result.warnings.length, 0);
  });

  it("older minor version imports with a warning", () => {
    const state = loadStateOnly();
    const bank = loadBank();
    const doc = validDoc(bank, { exportVersion: "1.1.0" });
    const result = state.importFromText(JSON.stringify(doc), bank);
    assert.equal(result.ok, true, "minor mismatch must be accepted");
    assert.ok(result.warnings.length >= 1, "minor mismatch must warn");
    assert.match(result.warnings.join(" "), /1\.1\.0/);
  });

  it("major version mismatch is rejected with a readable error", () => {
    const state = loadStateOnly();
    const bank = loadBank();
    const doc = validDoc(bank, { exportVersion: "2.0.0" });
    const result = state.importFromText(JSON.stringify(doc), bank);
    assert.equal(result.ok, false, "major mismatch must be rejected");
    assert.ok(result.errors.length >= 1);
    assert.match(result.errors.join(" "), /major|2\.0\.0|Unsupported/i);
    assert.equal(result.state, null, "no state on rejection (non-destructive)");
  });

  it("missing or malformed exportVersion is rejected", () => {
    const state = loadStateOnly();
    const bank = loadBank();
    const doc = validDoc(bank);
    delete doc.exportVersion;
    assert.equal(state.importFromText(JSON.stringify(doc), bank).ok, false);
    const bad = validDoc(bank, { exportVersion: "not-semver" });
    assert.equal(state.importFromText(JSON.stringify(bad), bank).ok, false);
  });
});

describe("NIS-032 unknown IDs (SPEC 3.2)", () => {
  it("unknown question IDs are reported as warnings and ignored", () => {
    const state = loadStateOnly();
    const bank = loadBank();
    const doc = validDoc(bank);
    doc.responses["unknown-future-question"] = { score: 3, notes: "from a newer bank" };
    const result = state.importFromText(JSON.stringify(doc), bank);
    assert.equal(result.ok, true);
    assert.ok(result.unknownIds.includes("unknown-future-question"), "must list the unknown ID");
    assert.ok(result.warnings.some((w) => w.includes("unknown-future-question")), "must warn");
    assert.ok(!Object.prototype.hasOwnProperty.call(result.state.responses, "unknown-future-question"), "unknowns are dropped");
  });
});

describe("NIS-032 validation errors are non-destructive (FR-I2)", () => {
  it("rejects invalid JSON, empty files and oversize payloads", () => {
    const state = loadStateOnly();
    const bank = loadBank();
    const bad = state.importFromText("{not json", bank);
    assert.equal(bad.ok, false);
    assert.match(bad.errors.join(" "), /not valid JSON/i);
    assert.equal(state.importFromText("", bank).ok, false);
    assert.equal(state.importFromText("   ", bank).ok, false);
    const big = "x".repeat(state.MAX_IMPORT_BYTES + 1);
    const over = state.importFromText(big, bank);
    assert.equal(over.ok, false);
    assert.match(over.errors.join(" "), /2 MB/i);
  });

  it("rejects schema violations with readable errors", () => {
    const state = loadStateOnly();
    const bank = loadBank();
    const [a] = firstQuestions(bank, 1);
    function fails(mutator) {
      const doc = validDoc(bank);
      mutator(doc, a);
      const result = state.importFromText(JSON.stringify(doc), bank);
      assert.equal(result.ok, false, `expected rejection for ${JSON.stringify(doc.responses)}`);
      assert.ok(result.errors.length >= 1);
      assert.equal(result.state, null);
      return result;
    }
    fails((doc) => { doc.responses[a.questionId] = { score: 5 }; });
    fails((doc) => { doc.responses[a.questionId] = { score: 2.5 }; });
    fails((doc) => { doc.responses[a.questionId] = { score: "3" }; });
    fails((doc) => { doc.responses[a.questionId] = { notes: 42 }; });
    fails((doc) => { doc.responses[a.questionId] = { score: 1, bogus: true }; });
    fails((doc) => { doc.metadata.entityClassification = "critical"; });
    fails((doc) => { doc.metadata.organization = ""; });
    fails((doc) => { doc.metadata.targetBaseline = 9; });
    fails((doc) => { doc.exportedAt = "not-a-date"; });
    fails((doc) => { delete doc.metadata; });
    fails((doc) => { delete doc.responses; });
    const r = fails((doc) => { doc.responses["bad id!"] = { score: 1 }; });
    assert.match(r.errors.join(" "), /question ID/i);
  });

  it("failed imports never mutate the caller's live state", () => {
    const state = loadStateOnly();
    const bank = loadBank();
    const live = { metadata: { organization: "Keep", entityClassification: "essential", targetBaseline: 3.0 }, responses: {} };
    const snapshot = JSON.stringify(live);
    const bankSnapshot = JSON.stringify(bank);
    const result = state.importFromText("{broken", bank);
    assert.equal(result.ok, false);
    assert.equal(JSON.stringify(live), snapshot, "live state untouched");
    assert.equal(JSON.stringify(bank), bankSnapshot, "bank untouched");
    const doc = validDoc(bank, { exportVersion: "9.0.0" });
    const rejected = state.importFromText(JSON.stringify(doc), bank);
    assert.equal(rejected.ok, false);
    assert.equal(JSON.stringify(live), snapshot, "live state untouched on version rejection");
  });

  it("accepts null/absent scores and N/A markings", () => {
    const state = loadStateOnly();
    const bank = loadBank();
    const [a, b] = firstQuestions(bank, 2);
    const doc = validDoc(bank);
    doc.responses = {
      [a.questionId]: { score: null },
      [b.questionId]: { score: null, na: true, naJustification: "No cloud estate." },
    };
    const result = state.importFromText(JSON.stringify(doc), bank);
    assert.equal(result.ok, true);
    assert.equal(result.state.responses[a.questionId].score, null);
    assert.equal(result.state.responses[b.questionId].na, true);
  });
});

describe("NIS-032 import button (FR-I2)", () => {
  it("renders a file input + live status region", () => {
    const state = loadStateOnly();
    const docFake = makeDoc();
    const host = makeHost(docFake, "import-controls");
    const controls = state.renderImportControls(host, { doc: docFake, getBank: loadBank, onImport: () => {} });
    assert.ok(controls && controls.input, "must render an input");
    assert.equal(controls.input.getAttribute("type"), "file");
    assert.equal(controls.input.getAttribute("id"), "nis2-import-file");
    assert.ok(controls.input.getAttribute("accept").includes(".json"), "must hint JSON files");
    assert.equal(controls.statusEl.getAttribute("id"), "nis2-import-status");
    assert.equal(controls.statusEl.getAttribute("aria-live"), "polite");
    assert.match(controls.statusEl.textContent, /untouched/i);
  });

  it("a valid file applies answers via onImport and updates the status line", () => {
    const state = loadStateOnly();
    const bank = loadBank();
    const doc = validDoc(bank);
    const json = JSON.stringify(doc);
    const file = { name: "nis2-assessment-example-ab-2026-12-05.json", size: json.length };
    const docFake = makeDoc();
    const host = makeHost(docFake, "import-controls");
    let applied = null;
    const controls = state.renderImportControls(host, {
      doc: docFake,
      getBank: () => bank,
      readFile: (f, cb) => cb(null, json),
      onImport: (imported, result) => {
        applied = { imported, result };
      },
    });
    controls.input.files = [file];
    fire(controls.input, "change");
    assert.ok(applied, "onImport must run for a valid file");
    assert.ok(applied.imported.responses, "imported state carries responses");
    assert.match(controls.statusEl.textContent, /Imported nis2-assessment-example-ab/);
    assert.match(controls.statusEl.textContent, /answers applied/);
  });

  it("an invalid file shows a readable error and never calls onImport", () => {
    const state = loadStateOnly();
    const bank = loadBank();
    const docFake = makeDoc();
    const host = makeHost(docFake, "import-controls");
    let calls = 0;
    const controls = state.renderImportControls(host, {
      doc: docFake,
      getBank: () => bank,
      readFile: (f, cb) => cb(null, "{broken json"),
      onImport: () => {
        calls += 1;
      },
    });
    controls.input.files = [{ name: "broken.json", size: 12 }];
    fire(controls.input, "change");
    assert.equal(calls, 0, "onImport must not run on error (non-destructive)");
    assert.match(controls.statusEl.textContent, /Import failed/);
    assert.match(controls.statusEl.textContent, /left unchanged/);
  });

  it("oversize files are rejected before reading", () => {
    const state = loadStateOnly();
    const bank = loadBank();
    const docFake = makeDoc();
    const host = makeHost(docFake, "import-controls");
    let reads = 0;
    let calls = 0;
    const controls = state.renderImportControls(host, {
      doc: docFake,
      getBank: () => bank,
      readFile: (f, cb) => {
        reads += 1;
        cb(null, "{}");
      },
      onImport: () => {
        calls += 1;
      },
    });
    controls.input.files = [{ name: "huge.json", size: state.MAX_IMPORT_BYTES + 10 }];
    fire(controls.input, "change");
    assert.equal(reads, 0, "must not read oversize files");
    assert.equal(calls, 0);
    assert.match(controls.statusEl.textContent, /2 MB/);
  });

  it("unknown IDs surface as warnings in the status line but still apply", () => {
    const state = loadStateOnly();
    const bank = loadBank();
    const doc = validDoc(bank);
    doc.responses["future-q-9"] = { score: 2 };
    const json = JSON.stringify(doc);
    const docFake = makeDoc();
    const host = makeHost(docFake, "import-controls");
    let applied = null;
    const controls = state.renderImportControls(host, {
      doc: docFake,
      getBank: () => bank,
      readFile: (f, cb) => cb(null, json),
      onImport: (imported) => {
        applied = imported;
      },
    });
    controls.input.files = [{ name: "newer.json", size: json.length }];
    fire(controls.input, "change");
    assert.ok(applied, "known answers still apply");
    assert.ok(!Object.prototype.hasOwnProperty.call(applied.responses, "future-q-9"));
    assert.match(controls.statusEl.textContent, /Warnings:/);
  });
});

describe("NIS-032 app wiring (FR-I2)", () => {
  it("app.js initialises the import controls and applies imports non-destructively", () => {
    const code = read("js/app.js");
    assert.ok(code.includes("renderImportControls") || code.includes("initImportControls"), "init must render import controls");
    assert.ok(code.includes("import-controls"), "controls must target #import-controls");
    assert.ok(code.includes("applyImportedState"), "valid imports must be applied centrally");
  });

  it("import surfaces stay vendor-neutral (no product names in Tab 1 import UI)", () => {
    const code = read("js/state.js");
    const importSlice = code.slice(code.indexOf("NIS-032"));
    assert.ok(!/Red Hat/i.test(importSlice), "import logic must not mention Red Hat (stays in Tab 3)");
    assert.ok(!/OpenShift/i.test(importSlice), "import logic must not mention product names");
  });
});
