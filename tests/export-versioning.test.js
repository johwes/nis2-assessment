"use strict";

// NIS-035: Export versioning and migration notes (SPEC 3.2, SPEC 8).
// Acceptance: an older minor version imports with a warning; a major
// mismatch is rejected.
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

function loadBank() {
  return JSON.parse(read("data/nis2-assessment.json"));
}

function firstQuestions(bank, n) {
  const out = [];
  for (const d of bank.domains) {
    for (const q of d.questions || []) {
      out.push(q.id);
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
    exportVersion: "1.3.0",
    assessmentSchemaVersion: "1.3.0",
    exportedAt: "2026-12-05T13:00:00.000Z",
    metadata: { organization: "Example Energy Grid AB", entityClassification: "essential", targetBaseline: 3.0 },
    responses: {
      [a]: { score: 1, notes: "Partial inventory." },
      [b]: { score: 3 },
    },
    computed: { domainScores: {}, overall: null },
  };
  return Object.assign(base, overrides || {});
}

function FakeElement(tag, doc) {
  this.tagName = String(tag).toUpperCase();
  this.ownerDocument = doc || null;
  this.children = [];
  this.parentNode = null;
  this.attrs = {};
  this._listeners = {};
  this._text = "";
  this.value = "";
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

function makeHost(doc) {
  return new FakeElement("div", doc);
}

function fire(el, type, event) {
  const handlers = el._listeners[type] || [];
  for (const fn of handlers) {
    fn.call(el, event || {});
  }
}

describe("NIS-035 hygiene (SPEC 2.5, NFR-6)", () => {
  it("stays a classic script with no fetch/innerHTML and no runtime CDN", () => {
    const code = read("js/state.js");
    assert.doesNotMatch(code, /^\s*import\s+/m, "no ES import syntax (SPEC 2.5)");
    assert.doesNotMatch(code, /^\s*export\s+(default|const|let|var|function|class|\{)/m, "no ES export syntax");
    assert.doesNotMatch(code, /fetch\s*\(/, "no fetch() for data");
    assert.doesNotMatch(code, /innerHTML/, "no innerHTML (NFR-6)");
  });

  it("exposes the versioning API", () => {
    const state = loadStateOnly();
    for (const name of ["EXPORT_VERSION", "EXPORT_VERSION_HISTORY", "migrationNoteForVersion", "checkExportVersion", "importFromText"]) {
      assert.ok(state[name] !== undefined, `state must expose ${name}`);
    }
    assert.ok(Array.isArray(state.EXPORT_VERSION_HISTORY), "history must be an array");
    assert.ok(state.EXPORT_VERSION_HISTORY.length >= 1, "history must list at least the current format");
  });

  it("stays vendor-neutral (no product names in versioning logic)", () => {
    const code = read("js/state.js");
    const start = code.indexOf("NIS-035");
    assert.ok(start !== -1, "NIS-035 block must be marked");
    const slice = code.slice(start, code.indexOf("NIS-032", start) !== -1 ? code.indexOf("NIS-032", start) : start + 8000);
    assert.ok(!/Red Hat/i.test(slice), "version notes must not mention Red Hat (stays in Tab 3)");
    assert.ok(!/OpenShift/i.test(slice), "version notes must not mention product names");
  });

  it("docs/export-versioning.md documents the policy and migration notes", () => {
    const doc = read("docs/export-versioning.md");
    assert.match(doc, /minor/i, "must discuss minor versions");
    assert.match(doc, /older/i, "must discuss older reports");
    assert.match(doc, /warn/i, "must state minor drift warns");
    assert.match(doc, /major/i, "must discuss major versions");
    assert.match(doc, /reject/i, "must state major mismatch is rejected");
    assert.match(doc, /Migration note/i, "must carry migration notes");
    assert.match(doc, /1\.2\.0/, "must name the supported version");
  });
});

describe("NIS-035 older minor imports with a warning (SPEC 3.2)", () => {
  it("1.1.0 imports with a warning carrying the migration note", () => {
    const state = loadStateOnly();
    const bank = loadBank();
    const result = state.importFromText(JSON.stringify(validDoc(bank, { exportVersion: "1.1.0" })), bank);
    assert.equal(result.ok, true, "older minor must be accepted");
    assert.ok(result.warnings.length >= 1, "older minor must warn");
    const text = result.warnings.join(" ");
    assert.match(text, /1\.1\.0/, "warning names the report version");
    assert.match(text, /Migration note/i, "warning carries the migration note");
    assert.ok(result.state && result.state.responses, "state must be returned");
  });

  it("1.0.x imports with a warning", () => {
    const state = loadStateOnly();
    const bank = loadBank();
    const result = state.importFromText(JSON.stringify(validDoc(bank, { exportVersion: "1.0.5" })), bank);
    assert.equal(result.ok, true);
    assert.ok(result.warnings.length >= 1);
    assert.match(result.warnings.join(" "), /Migration note/i);
  });

  it("newer minor (1.4.0) imports with a forward-compatibility warning", () => {
    const state = loadStateOnly();
    const bank = loadBank();
    const result = state.importFromText(JSON.stringify(validDoc(bank, { exportVersion: "1.4.0" })), bank);
    assert.equal(result.ok, true, "newer minor must be accepted with a warning");
    assert.match(result.warnings.join(" "), /newer|Migration note/i);
  });

  it("older minor (1.2.0) imports with a warning", () => {
    const state = loadStateOnly();
    const bank = loadBank();
    const result = state.importFromText(JSON.stringify(validDoc(bank, { exportVersion: "1.2.0" })), bank);
    assert.equal(result.ok, true);
    assert.ok(result.warnings.length >= 1);
    assert.match(result.warnings.join(" "), /Migration note/i);
  });

  it("patch drift (1.3.1) imports silently", () => {
    const state = loadStateOnly();
    const bank = loadBank();
    const result = state.importFromText(JSON.stringify(validDoc(bank, { exportVersion: "1.3.1" })), bank);
    assert.equal(result.ok, true);
    assert.equal(result.warnings.length, 0, "patch drift must not warn");
  });
});

describe("NIS-035 major mismatch is rejected (SPEC 3.2)", () => {
  it("newer major (2.0.0) is rejected and stateless", () => {
    const state = loadStateOnly();
    const bank = loadBank();
    const result = state.importFromText(JSON.stringify(validDoc(bank, { exportVersion: "2.0.0" })), bank);
    assert.equal(result.ok, false, "major mismatch must be rejected");
    assert.ok(result.errors.length >= 1);
    assert.match(result.errors.join(" "), /major|2\.0\.0|Unsupported/i);
    assert.equal(result.state, null, "no state on rejection (non-destructive)");
  });

  it("older major (0.9.0) is rejected", () => {
    const state = loadStateOnly();
    const bank = loadBank();
    const result = state.importFromText(JSON.stringify(validDoc(bank, { exportVersion: "0.9.0" })), bank);
    assert.equal(result.ok, false);
    assert.equal(result.state, null);
  });

  it("malformed exportVersion is rejected", () => {
    const state = loadStateOnly();
    const bank = loadBank();
    assert.equal(state.importFromText(JSON.stringify(validDoc(bank, { exportVersion: "not-semver" })), bank).ok, false);
    const missing = validDoc(bank);
    delete missing.exportVersion;
    assert.equal(state.importFromText(JSON.stringify(missing), bank).ok, false);
  });
});

describe("NIS-035 migrationNoteForVersion unit behaviour", () => {
  it("returns null for exact and patch matches, notes for minor drift", () => {
    const state = loadStateOnly();
    assert.equal(state.migrationNoteForVersion("1.3.0", "1.3.0"), null);
    assert.equal(state.migrationNoteForVersion("1.3.1", "1.3.0"), null);
    assert.match(state.migrationNoteForVersion("1.2.0", "1.3.0"), /older/i);
    assert.match(state.migrationNoteForVersion("1.1.0", "1.3.0"), /older/i);
    assert.match(state.migrationNoteForVersion("1.4.0", "1.3.0"), /newer/i);
  });

  it("returns a major-mismatch note and null for garbage", () => {
    const state = loadStateOnly();
    assert.match(state.migrationNoteForVersion("2.0.0", "1.3.0"), /major/i);
    assert.equal(state.migrationNoteForVersion("not-semver", "1.2.0"), null);
    assert.equal(state.migrationNoteForVersion(null, "1.2.0"), null);
    assert.equal(state.migrationNoteForVersion(undefined, undefined), null);
  });

  it("never throws on hostile input", () => {
    const state = loadStateOnly();
    assert.doesNotThrow(() => {
      state.migrationNoteForVersion({}, {});
      state.migrationNoteForVersion(42, 42);
      state.migrationNoteForVersion("", "");
    });
  });
});

describe("NIS-035 import UI surfaces the migration warning", () => {
  it("an older-minor file applies but the status line shows the warning", () => {
    const state = loadStateOnly();
    const bank = loadBank();
    const json = JSON.stringify(validDoc(bank, { exportVersion: "1.1.0" }));
    const docFake = makeDoc();
    const host = makeHost(docFake);
    let applied = null;
    const controls = state.renderImportControls(host, {
      doc: docFake,
      getBank: () => bank,
      readFile: (f, cb) => cb(null, json),
      onImport: (imported) => {
        applied = imported;
      },
    });
    controls.input.files = [{ name: "older.json", size: json.length }];
    fire(controls.input, "change");
    assert.ok(applied, "older minor must still apply");
    assert.match(controls.statusEl.textContent, /Warning|Migration note/i);
  });

  it("a major-mismatch file never applies and the error names the problem", () => {
    const state = loadStateOnly();
    const bank = loadBank();
    const json = JSON.stringify(validDoc(bank, { exportVersion: "2.0.0" }));
    const docFake = makeDoc();
    const host = makeHost(docFake);
    let calls = 0;
    const controls = state.renderImportControls(host, {
      doc: docFake,
      getBank: () => bank,
      readFile: (f, cb) => cb(null, json),
      onImport: () => {
        calls += 1;
      },
    });
    controls.input.files = [{ name: "major.json", size: json.length }];
    fire(controls.input, "change");
    assert.equal(calls, 0, "onImport must not run on major rejection");
    assert.match(controls.statusEl.textContent, /Import failed/);
    assert.match(controls.statusEl.textContent, /major|2\.0\.0|Unsupported/i);
  });
});
