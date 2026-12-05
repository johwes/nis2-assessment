"use strict";

// NIS-031: Export JSON per contract section 3.2 (FR-I1).
// Acceptance: export validates against the export schema; filename pattern
// nis2-assessment-<org>-<date>.json is respected.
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

function firstTwoQuestions(bank) {
  const out = [];
  for (const d of bank.domains) {
    for (const q of d.questions || []) {
      out.push({ domainId: d.id, questionId: q.id });
      if (out.length >= 2) {
        return out;
      }
    }
  }
  return out;
}

// --- Minimal fake DOM (mirrors tests/state.test.js) ---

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
  host.setAttribute("id", id || "export-controls");
  doc._register(host.getAttribute("id"), host);
  return host;
}

describe("NIS-031 hygiene (SPEC 2.5, NFR-6)", () => {
  it("stays a classic script with no fetch/innerHTML and no runtime CDN", () => {
    const code = read("js/state.js");
    assert.doesNotMatch(code, /^\s*import\s+/m, "no ES import syntax (SPEC 2.5)");
    assert.doesNotMatch(code, /^\s*export\s+(default|const|let|var|function|class|\{)/m, "no ES export syntax");
    assert.doesNotMatch(code, /fetch\s*\(/, "no fetch() for data");
    assert.doesNotMatch(code, /innerHTML/, "no innerHTML (NFR-6)");
  });

  it("exposes the export API", () => {
    const state = loadStateOnly();
    for (const name of [
      "EXPORT_VERSION",
      "buildExportDocument",
      "exportFilename",
      "exportJsonString",
      "downloadExport",
      "renderExportControls",
    ]) {
      assert.ok(state[name] !== undefined, `state must expose ${name}`);
    }
  });

  it("index.html provides the export host and loads state.js as a classic script", () => {
    const html = read("index.html");
    assert.ok(html.includes('src="js/state.js"'), "must load js/state.js");
    assert.ok(html.includes('id="export-controls"'), "must provide #export-controls host");
    assert.doesNotMatch(html, /type\s*=\s*["']module["']/);
  });
});

describe("NIS-031 buildExportDocument (SPEC 3.2)", () => {
  it("builds a schema-valid interchange document", () => {
    const NIS2 = loadScoringAndState();
    const bank = loadBank();
    const [a, b] = firstTwoQuestions(bank);
    const doc = NIS2.state.buildExportDocument(
      bank,
      {
        metadata: { organization: "Example Energy Grid AB", entityClassification: "essential", targetBaseline: 3.0 },
        responses: {
          [a.questionId]: { score: 1, notes: "Partial inventory only." },
          [b.questionId]: { score: 3, notes: "" },
        },
      },
      { now: "2026-12-05T13:00:00Z" }
    );
    assert.equal(doc.exportVersion, "1.3.0");
    assert.equal(doc.assessmentSchemaVersion, bank.schemaVersion);
    assert.equal(doc.exportedAt, "2026-12-05T13:00:00.000Z");
    assert.equal(doc.metadata.organization, "Example Energy Grid AB");
    assert.equal(doc.metadata.entityClassification, "essential");
    assert.equal(doc.metadata.targetBaseline, 3.0);
    assert.equal(doc.responses[a.questionId].score, 1);
    assert.equal(doc.responses[a.questionId].notes, "Partial inventory only.");
    assert.ok(doc.computed && typeof doc.computed === "object", "computed must be present");
    const schema = JSON.parse(read("schemas/export.schema.json"));
    assert.deepEqual(validate(doc, schema), [], "export must validate against export.schema.json");
  });

  it("recomputes computed scores instead of trusting stored diffs", () => {
    const NIS2 = loadScoringAndState();
    const bank = loadBank();
    const [a] = firstTwoQuestions(bank);
    const live = {
      metadata: { organization: "Org", entityClassification: "important", targetBaseline: 2.5 },
      responses: { [a.questionId]: { score: 2, notes: "" } },
    };
    const doc = NIS2.state.buildExportDocument(bank, live, { now: "2026-12-05T00:00:00Z" });
    // computed.overall must equal a fresh recompute from responses.
    const expected = NIS2.scoring.computeOverall(bank, { [a.questionId]: { score: 2, notes: "" } });
    assert.equal(doc.computed.overall, expected);
    // The export carries the score source of truth in responses.
    assert.equal(doc.responses[a.questionId].score, 2);
  });

  it("preserves N/A with justification and omits untouched questions", () => {
    const state = loadStateOnly();
    const bank = loadBank();
    const [a, b] = firstTwoQuestions(bank);
    const doc = state.buildExportDocument(
      bank,
      {
        metadata: { organization: "Org", entityClassification: "essential", targetBaseline: 3.0 },
        responses: {
          [a.questionId]: { score: null, notes: "", na: true, naJustification: "No cloud estate." },
          [b.questionId]: { score: null, notes: "", na: false, naJustification: "" },
        },
      },
      { now: "2026-12-05T00:00:00Z" }
    );
    assert.equal(doc.responses[a.questionId].na, true);
    assert.equal(doc.responses[a.questionId].naJustification, "No cloud estate.");
    assert.ok(!Object.prototype.hasOwnProperty.call(doc.responses, b.questionId), "untouched questions are omitted");
    const schema = JSON.parse(read("schemas/export.schema.json"));
    assert.deepEqual(validate(doc, schema), [], "N/A export must still validate");
  });

  it("falls back to a non-empty organisation so the payload always validates", () => {
    const state = loadStateOnly();
    const bank = loadBank();
    const doc = state.buildExportDocument(
      bank,
      { metadata: { organization: "   ", entityClassification: "essential", targetBaseline: 3.0 }, responses: {} },
      { now: "2026-12-05T00:00:00Z" }
    );
    assert.ok(doc.metadata.organization.length >= 1, "organisation must satisfy minLength 1");
    const schema = JSON.parse(read("schemas/export.schema.json"));
    assert.deepEqual(validate(doc, schema), [], "fallback organisation must validate");
  });

  it("exportJsonString is deterministic pretty JSON with a trailing newline", () => {
    const state = loadStateOnly();
    const bank = loadBank();
    const doc = state.buildExportDocument(bank, { metadata: { organization: "Org" }, responses: {} }, { now: "2026-12-05T00:00:00Z" });
    const json = state.exportJsonString(doc);
    assert.ok(json.endsWith("\n"), "trailing newline");
    // NOTE: doc lives in the vm realm (different Object prototype), so
    // re-serialise before deep-comparing in the Node realm.
    assert.deepEqual(JSON.parse(json), JSON.parse(JSON.stringify(doc)), "round-trips through JSON");
    assert.equal(json, JSON.stringify(doc, null, 2) + "\n", "deterministic pretty print");
  });
});

describe("NIS-031 filename contract (FR-I1)", () => {
  it("follows nis2-assessment-<org>-<date>.json", () => {
    const state = loadStateOnly();
    const name = state.exportFilename(
      { organization: "Example Energy Grid AB" },
      "2026-12-05T13:00:00.000Z"
    );
    assert.equal(name, "nis2-assessment-example-energy-grid-ab-2026-12-05.json");
    assert.match(name, /^nis2-assessment-[a-z0-9-]+\-\d{4}-\d{2}-\d{2}\.json$/);
  });

  it("slugifies punctuation/whitespace and handles an empty organisation", () => {
    const state = loadStateOnly();
    assert.equal(
      state.exportFilename({ organization: "  Stadsnät AB / Malmö!  " }, "2026-01-02T00:00:00.000Z"),
      "nis2-assessment-stadsnat-ab-malmo-2026-01-02.json"
    );
    const fallback = state.exportFilename({ organization: "   " }, "2026-01-02T00:00:00.000Z");
    assert.match(fallback, /^nis2-assessment-[a-z0-9-]+\-\d{4}-\d{2}-\d{2}\.json$/);
  });
});

describe("NIS-031 Blob download (SPEC 2.5, works from file://)", () => {
  it("downloads via Blob + anchor without navigating and never throws", () => {
    const state = loadStateOnly();
    const bank = loadBank();
    const doc = state.buildExportDocument(
      bank,
      { metadata: { organization: "Example AB", entityClassification: "essential", targetBaseline: 3.0 }, responses: {} },
      { now: "2026-12-05T13:00:00Z" }
    );
    const seen = {};
    function FakeBlob(parts, opts) {
      seen.parts = parts;
      seen.type = opts && opts.type;
    }
    const fakeURL = {
      createObjectURL(blob) {
        seen.blob = blob;
        return "blob:fake-url";
      },
      revokeObjectURL(url) {
        seen.revoked = url;
      },
    };
    const docFake = makeDoc();
    let clickedHref = null;
    let clickedDownload = null;
    const origCreate = docFake.createElement.bind(docFake);
    docFake.createElement = (tag) => {
      const el = origCreate(tag);
      el.click = () => {
        clickedHref = el.getAttribute("href");
        clickedDownload = el.getAttribute("download");
      };
      return el;
    };
    const result = state.downloadExport(doc, {
      filename: "nis2-assessment-example-ab-2026-12-05.json",
      doc: docFake,
      URLImpl: fakeURL,
      BlobImpl: FakeBlob,
    });
    assert.equal(result.filename, "nis2-assessment-example-ab-2026-12-05.json");
    assert.equal(clickedHref, "blob:fake-url");
    assert.equal(clickedDownload, result.filename);
    assert.equal(seen.revoked, "blob:fake-url");
    assert.equal(result.downloaded, true);
    assert.deepEqual(JSON.parse(result.json), JSON.parse(JSON.stringify(doc)));
  });

  it("returns the payload even when Blob/DOM is unavailable", () => {
    const state = loadStateOnly();
    const bank = loadBank();
    const doc = state.buildExportDocument(bank, { metadata: { organization: "Org" }, responses: {} }, { now: "2026-12-05T00:00:00Z" });
    const result = state.downloadExport(doc, { doc: null, URLImpl: null, BlobImpl: null });
    assert.equal(result.downloaded, false);
    assert.match(result.filename, /^nis2-assessment-.*\.json$/);
    assert.deepEqual(JSON.parse(result.json), JSON.parse(JSON.stringify(doc)));
  });
});

describe("NIS-031 export button (FR-I1)", () => {
  it("renders an Export JSON button that exports the live state and updates the status line", () => {
    const NIS2 = loadScoringAndState();
    const bank = loadBank();
    const [a] = firstTwoQuestions(bank);
    const liveResponses = { [a.questionId]: { score: 2, notes: "hi" } };
    const liveMetadata = { organization: "Example AB", entityClassification: "essential", targetBaseline: 3.0 };
    const docFake = makeDoc();
    const host = makeHost(docFake, "export-controls");
    let captured = null;
    const controls = NIS2.state.renderExportControls(host, {
      doc: docFake,
      getBank: () => bank,
      getState: () => ({ metadata: liveMetadata, responses: liveResponses }),
      URLImpl: null,
      BlobImpl: null,
      onExport: (result, exportDoc) => {
        captured = { result, exportDoc };
      },
    });
    assert.ok(controls && controls.button, "must render an export button");
    assert.equal(controls.button.getAttribute("id"), "nis2-export");
    assert.equal(controls.button.getAttribute("type"), "button");
    controls.button.click();
    assert.ok(captured, "onExport must run on click");
    assert.match(captured.result.filename, /^nis2-assessment-example-ab-\d{4}-\d{2}-\d{2}\.json$/);
    assert.equal(captured.exportDoc.responses[a.questionId].score, 2);
    assert.match(controls.statusEl.textContent, /Exported nis2-assessment-example-ab-/);
    const schema = JSON.parse(read("schemas/export.schema.json"));
    assert.deepEqual(validate(captured.exportDoc, schema), [], "button export must validate");
  });
});

describe("NIS-031 app wiring (FR-I1)", () => {
  it("app.js initialises the export controls from the live answers", () => {
    const code = read("js/app.js");
    assert.ok(code.includes("renderExportControls") || code.includes("initExportControls"), "init must render export controls");
    assert.ok(code.includes("export-controls"), "controls must target #export-controls");
    assert.ok(code.includes("buildExportDocument") || code.includes("renderExportControls"), "export must build the SPEC 3.2 document");
  });
});
