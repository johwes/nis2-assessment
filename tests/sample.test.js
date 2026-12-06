"use strict";

// NIS-070: sample assessment + "Load Sample" button (FR-C1).
// Acceptance: realistic mid-maturity data; confirmation before overwrite.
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

function loadStateSandbox(extraGlobals) {
  const sandbox = { console };
  sandbox.window = sandbox;
  sandbox.globalThis = sandbox;
  sandbox.self = sandbox;
  if (extraGlobals) {
    for (const key of Object.keys(extraGlobals)) {
      sandbox[key] = extraGlobals[key];
    }
  }
  vm.createContext(sandbox);
  vm.runInContext(read("js/state.js"), sandbox, { filename: "js/state.js" });
  assert.ok(sandbox.NIS2 && sandbox.NIS2.state, "state.js must expose NIS2.state");
  return sandbox;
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
  return {
    createElement(tag) {
      return new FakeElement(tag, this);
    },
  };
}

function makeHost(doc, id) {
  const host = new FakeElement("div", doc);
  host.setAttribute("id", id || "sample-controls");
  return host;
}

function fire(el, type, event) {
  const handlers = el._listeners[type] || [];
  for (const fn of handlers) {
    fn.call(el, event || {});
  }
}

function findById(host, id) {
  const stack = [host];
  while (stack.length > 0) {
    const node = stack.pop();
    if (node && typeof node.getAttribute === "function" && node.getAttribute("id") === id) {
      return node;
    }
    const kids = (node && (node.children || node.childNodes)) || [];
    for (const kid of kids) {
      stack.push(kid);
    }
  }
  return null;
}

const VALID_SCORES = new Set([0, 1, 2, 3, 4]);

describe("NIS-070 sample data (FR-C1: realistic mid-maturity)", () => {
  it("data/samples/sample-assessment.json exists and matches the export contract", () => {
    assert.ok(fs.existsSync(path.join(ROOT, "data/samples/sample-assessment.json")));
    const sample = loadJson("data/samples/sample-assessment.json");
    assert.equal(sample.exportVersion, "1.3.0");
    assert.equal(sample.assessmentSchemaVersion, "1.3.0");
    assert.ok(Array.isArray(sample.profileInstances) && sample.profileInstances.length >= 4, "sample should include multi-team profileInstances");
    assert.equal(sample.mergeStrategy, "weakest-link");
    assert.ok(Date.parse(sample.exportedAt), "exportedAt must parse as a date");
    assert.ok(sample.metadata.organization.length > 0);
    assert.ok(["essential", "important"].includes(sample.metadata.entityClassification));
    assert.ok(
      typeof sample.metadata.targetBaseline === "number" &&
        sample.metadata.targetBaseline >= 0 &&
        sample.metadata.targetBaseline <= 4
    );
    assert.ok(sample.responses && typeof sample.responses === "object");
  });

  it("covers every bank question with valid scores and no unknown IDs", () => {
    const bank = loadJson("data/nis2-assessment.json");
    const sample = loadJson("data/samples/sample-assessment.json");
    const known = new Set();
    for (const d of bank.domains) {
      for (const q of d.questions) {
        known.add(q.id);
      }
    }
    const answered = Object.keys(sample.responses);
    assert.ok(answered.length >= known.size - 1, `sample should answer the bank, got ${answered.length}`);
    for (const id of answered) {
      assert.ok(known.has(id), `unknown question ID in sample: ${id}`);
      const entry = sample.responses[id];
      assert.ok(entry && typeof entry === "object", `bad entry for ${id}`);
      if (entry.na === true) {
        assert.ok(
          typeof entry.naJustification === "string" && entry.naJustification.trim().length > 0,
          `N/A entry ${id} needs a justification`
        );
      } else if (entry.score !== null && entry.score !== undefined) {
        assert.ok(VALID_SCORES.has(entry.score), `bad score for ${id}: ${entry.score}`);
      }
    }
  });

  it("is mid-maturity: overall in the middle band with a spread of strengths and gaps", () => {
    const sample = loadJson("data/samples/sample-assessment.json");
    const scores = Object.values(sample.responses)
      .filter((e) => e && e.na !== true && typeof e.score === "number")
      .map((e) => e.score);
    assert.ok(scores.length >= 40, `sample needs broad coverage, got ${scores.length}`);
    const overall = scores.reduce((a, b) => a + b, 0) / scores.length;
    assert.ok(overall >= 1.4 && overall <= 2.6, `expected a mid-maturity mean, got ${overall}`);
    assert.ok(scores.includes(1), "a realistic sample has weak spots (score 1)");
    assert.ok(scores.includes(3), "a realistic sample has strengths (score 3)");
    const naCount = Object.values(sample.responses).filter((e) => e && e.na === true).length;
    assert.ok(naCount <= 2, `sample should stay mostly applicable, got ${naCount} N/A`);
  });

  it("stays vendor-neutral (no product names in prompts, notes or evidence)", () => {
    const raw = read("data/samples/sample-assessment.json");
    for (const term of ["Red Hat", "RedHat", "OpenShift", "Ansible", "RHEL", "Quay", "Keycloak"]) {
      assert.ok(!raw.includes(term), `sample must not contain: ${term}`);
    }
  });

  it("validates against schemas/export.schema.json", () => {
    const { validate } = require("../scripts/schema-validate");
    const schema = loadJson("schemas/export.schema.json");
    const sample = loadJson("data/samples/sample-assessment.json");
    const errors = validate(sample, schema);
    assert.deepEqual(errors, [], `schema errors: ${JSON.stringify(errors.slice(0, 3))}`);
  });

  it("generated classic-script bundle round-trips the JSON source", () => {
    const expected = loadJson("data/samples/sample-assessment.json");
    const code = read("data/generated/sample-assessment.js");
    assert.match(code, /NIS2_SAMPLE_ASSESSMENT\s*=/);
    assert.doesNotMatch(code, /^\s*import\s+/m);
    assert.doesNotMatch(code, /^\s*export\s+/m);
    const factory = new Function(
      "window",
      "globalThis",
      code + "\nreturn window.NIS2_SAMPLE_ASSESSMENT || globalThis.NIS2_SAMPLE_ASSESSMENT;"
    );
    const fakeWindow = {};
    assert.deepEqual(factory(fakeWindow, fakeWindow), expected);
  });
});

describe("NIS-070 sample controls (FR-C1: confirmation before overwrite)", () => {
  it("state.js exposes the sample API as classic script with no fetch/innerHTML", () => {
    const code = read("js/state.js");
    assert.doesNotMatch(code, /fetch\s*\(/, "no fetch() for data");
    assert.doesNotMatch(code, /innerHTML/, "no innerHTML (NFR-6)");
    const sandbox = loadStateSandbox();
    for (const name of [
      "SAMPLE_CONFIRM_MESSAGE",
      "getSampleDocument",
      "hasExistingData",
      "sampleDefaultStatusText",
      "sampleLoadedStatusText",
      "renderSampleControls",
    ]) {
      assert.ok(sandbox.NIS2.state[name] !== undefined, `state must expose ${name}`);
    }
  });

  it("hasExistingData is false only for a truly empty survey", () => {
    const sandbox = loadStateSandbox();
    const state = sandbox.NIS2.state;
    assert.equal(state.hasExistingData(null), false);
    assert.equal(state.hasExistingData({ metadata: {}, responses: {} }), false);
    assert.equal(
      state.hasExistingData({ metadata: { organization: "   " }, responses: {} }),
      false
    );
    assert.equal(
      state.hasExistingData({ metadata: { organization: "Acme" }, responses: {} }),
      true
    );
    assert.equal(
      state.hasExistingData({ metadata: {}, responses: { "1-1-policy-security": { score: 2 } } }),
      true
    );
  });

  it("getSampleDocument prefers the generated global and accepts an explicit doc", () => {
    const sample = loadJson("data/samples/sample-assessment.json");
    const sandbox = loadStateSandbox({ NIS2_SAMPLE_ASSESSMENT: sample });
    assert.deepEqual(sandbox.NIS2.state.getSampleDocument(), sample);
    const other = { exportVersion: "1.2.0" };
    assert.deepEqual(sandbox.NIS2.state.getSampleDocument(other), other);
    const empty = loadStateSandbox();
    assert.equal(empty.NIS2.state.getSampleDocument(), null);
  });

  it("renders a Load Sample Assessment button with a live status line", () => {
    const sandbox = loadStateSandbox();
    const doc = makeDoc();
    const host = makeHost(doc);
    const rec = sandbox.NIS2.state.renderSampleControls(host, {
      doc,
      getState: () => ({ metadata: {}, responses: {} }),
      getSample: () => loadJson("data/samples/sample-assessment.json"),
    });
    assert.ok(rec && rec.button && rec.statusEl);
    assert.equal(rec.button.getAttribute("id"), "nis2-load-sample");
    assert.equal(rec.button.textContent, "Load Sample Assessment");
    assert.equal(rec.statusEl.getAttribute("id"), "nis2-sample-status");
    assert.ok(rec.statusEl.textContent.length > 0);
  });

  it("loads without asking when the survey is empty", () => {
    const sandbox = loadStateSandbox();
    const state = sandbox.NIS2.state;
    const doc = makeDoc();
    const host = makeHost(doc);
    const sample = loadJson("data/samples/sample-assessment.json");
    const bank = loadJson("data/nis2-assessment.json");
    let confirmCalls = 0;
    let applied = null;
    const rec = state.renderSampleControls(host, {
      doc,
      getState: () => ({ metadata: {}, responses: {} }),
      getBank: () => bank,
      getSample: () => sample,
      confirmFn: () => {
        confirmCalls += 1;
        return false;
      },
      onSample: (sampleState, result) => {
        applied = { sampleState, result };
      },
    });
    fire(rec.button, "click");
    assert.equal(confirmCalls, 0, "empty survey must not prompt");
    assert.ok(applied, "sample must be applied");
    assert.ok(applied.sampleState.responses["1-1-policy-security"] !== undefined);
    assert.match(rec.statusEl.textContent, /Sample assessment loaded/);
  });

  it("asks for confirmation when data exists; cancel leaves everything untouched", () => {
    const sandbox = loadStateSandbox();
    const state = sandbox.NIS2.state;
    const doc = makeDoc();
    const host = makeHost(doc);
    const sample = loadJson("data/samples/sample-assessment.json");
    const bank = loadJson("data/nis2-assessment.json");
    let applied = null;
    const rec = state.renderSampleControls(host, {
      doc,
      getState: () => ({
        metadata: { organization: "Acme" },
        responses: { "1-1-policy-security": { score: 4 } },
      }),
      getBank: () => bank,
      getSample: () => sample,
      confirmFn: (message) => {
        assert.match(message, /replaces your current answers/);
        return false;
      },
      onSample: (sampleState) => {
        applied = sampleState;
      },
    });
    const before = rec.statusEl.textContent;
    fire(rec.button, "click");
    assert.equal(applied, null, "cancel must not apply the sample");
    assert.equal(rec.statusEl.textContent, before, "cancel must leave the status line alone");
  });

  it("confirming overwrites with the validated sample state", () => {
    const sandbox = loadStateSandbox();
    const state = sandbox.NIS2.state;
    const doc = makeDoc();
    const host = makeHost(doc);
    const sample = loadJson("data/samples/sample-assessment.json");
    const bank = loadJson("data/nis2-assessment.json");
    let confirmedWith = null;
    let applied = null;
    const rec = state.renderSampleControls(host, {
      doc,
      getState: () => ({
        metadata: { organization: "Acme" },
        responses: { "1-1-policy-security": { score: 4 } },
      }),
      getBank: () => bank,
      getSample: () => sample,
      confirmFn: (message) => {
        confirmedWith = message;
        return true;
      },
      onSample: (sampleState, result) => {
        applied = { sampleState, result };
      },
    });
    fire(rec.button, "click");
    assert.ok(confirmedWith && confirmedWith.length > 0, "must confirm before overwrite");
    assert.ok(applied, "confirmed load must apply");
    assert.equal(applied.sampleState.metadata.organization, sample.metadata.organization);
    assert.ok(applied.result.ok === true || applied.result.errors.length === 0);
    assert.match(rec.statusEl.textContent, /Sample assessment loaded/);
  });

  it("missing or invalid sample fails with the current answers left unchanged", () => {
    const sandbox = loadStateSandbox();
    const state = sandbox.NIS2.state;
    const doc = makeDoc();
    const bank = loadJson("data/nis2-assessment.json");
    // Missing sample.
    const hostA = makeHost(doc, "a");
    let appliedA = null;
    const recA = state.renderSampleControls(hostA, {
      doc,
      getState: () => ({ metadata: {}, responses: {} }),
      getBank: () => bank,
      getSample: () => null,
      onSample: () => {
        appliedA = true;
      },
    });
    fire(recA.button, "click");
    assert.equal(appliedA, null);
    assert.match(recA.statusEl.textContent, /not available.*left unchanged/);
    // Invalid sample document.
    const hostB = makeHost(doc, "b");
    let appliedB = null;
    const recB = state.renderSampleControls(hostB, {
      doc,
      getState: () => ({ metadata: {}, responses: {} }),
      getBank: () => bank,
      getSample: () => ({ bogus: true }),
      onSample: () => {
        appliedB = true;
      },
    });
    fire(recB.button, "click");
    assert.equal(appliedB, null);
    assert.match(recB.statusEl.textContent, /left unchanged/);
  });
});

describe("NIS-070 wiring (button lives in Tab 1, works from file://)", () => {
  it("index.html hosts the sample controls and loads the generated sample", () => {
    const html = read("index.html");
    assert.ok(html.includes('id="sample-controls"'), "must provide #sample-controls host");
    assert.ok(
      html.includes('src="data/generated/sample-assessment.js"'),
      "must load the generated sample bundle"
    );
    assert.doesNotMatch(html, /type\s*=\s*["']module["']/);
    assert.doesNotMatch(html, /fetch\s*\(/);
  });

  it("app.js wires the sample button and applies it like an import", () => {
    const code = read("js/app.js");
    assert.ok(code.includes("initSampleControls"), "app must define initSampleControls");
    assert.ok(code.includes("sampleControls"), "app must keep the sample controls record");
    assert.ok(code.includes("renderSampleControls"), "app must call state.renderSampleControls");
    assert.ok(code.includes("applyImportedState"), "sample load must reuse applyImportedState");
    assert.doesNotMatch(code, /innerHTML/);
  });

  it("acme-telco sample validates, stays neutral, and loads via the scenario selector", () => {
    const { validate } = require("../scripts/schema-validate");
    const schema = loadJson("schemas/export.schema.json");
    const acme = loadJson("data/samples/acme-telco.json");
    assert.deepEqual(validate(acme, schema), []);
    assert.equal(acme.exportVersion, "1.3.0");
    assert.ok(Array.isArray(acme.profileInstances) && acme.profileInstances.length >= 4, "acme-telco should include multi-team profileInstances");
    assert.deepEqual(validate(loadJson("data/samples/acme-telco-app-team.json"), schema), []);
    assert.deepEqual(validate(loadJson("data/samples/acme-telco-platform-ops.json"), schema), []);
    const raw = read("data/samples/acme-telco.json");
    for (const term of ["Red Hat", "RedHat", "OpenShift", "Ansible", "RHEL", "Quay", "Keycloak"]) {
      assert.ok(!raw.includes(term), `acme-telco sample must not contain: ${term}`);
    }
    const sandbox = loadStateSandbox();
    const doc = makeDoc();
    const host = makeHost(doc);
    let applied = null;
    const rec = sandbox.NIS2.state.renderSampleControls(host, {
      doc,
      getBank: () => loadJson("data/nis2-assessment.json"),
      getState: () => ({ metadata: {}, responses: {} }),
      getSamples: () => [
        { id: "manufacturing", label: "Example Manufacturing AB", getDocument: () => loadJson("data/samples/sample-assessment.json") },
        { id: "acme-telco", label: "Acme Telco", getDocument: () => acme },
      ],
      onSample: (sampleState) => {
        applied = sampleState;
      },
    });
    assert.ok(rec.select, "must render #nis2-sample-select when multiple samples are provided");
    assert.equal(rec.select.getAttribute("id"), "nis2-sample-select");
    rec.select.value = "acme-telco";
    fire(rec.button, "click");
    assert.ok(applied, "selected sample must be applied");
    assert.equal(applied.metadata.organization, "Acme Telco");
  });
});
