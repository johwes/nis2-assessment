"use strict";

// NIS-030: localStorage autosave and "New / Clear" (FR-A4).
// Acceptance: state survives reload; clear asks for confirmation.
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

function loadState() {
  const sandbox = { console };
  sandbox.window = sandbox;
  sandbox.globalThis = sandbox;
  sandbox.self = sandbox;
  vm.createContext(sandbox);
  vm.runInContext(read("js/state.js"), sandbox, { filename: "js/state.js" });
  assert.ok(sandbox.NIS2 && sandbox.NIS2.state, "state.js must expose NIS2.state");
  return sandbox.NIS2.state;
}

function loadStateWithMetadata() {
  const sandbox = { console };
  sandbox.window = sandbox;
  sandbox.globalThis = sandbox;
  sandbox.self = sandbox;
  vm.createContext(sandbox);
  vm.runInContext(read("js/metadata.js"), sandbox, { filename: "js/metadata.js" });
  vm.runInContext(read("js/state.js"), sandbox, { filename: "js/state.js" });
  return sandbox.NIS2;
}

// In-memory localStorage double.
function makeStorage(initial) {
  const store = new Map(Object.entries(initial || {}));
  return {
    getItem(key) {
      return store.has(String(key)) ? store.get(String(key)) : null;
    },
    setItem(key, value) {
      store.set(String(key), String(value));
    },
    removeItem(key) {
      store.delete(String(key));
    },
    _raw(key) {
      return store.has(String(key)) ? store.get(String(key)) : null;
    },
  };
}

// --- Minimal fake DOM (mirrors tests/metadata.test.js) ---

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

function makeHost(doc) {
  const host = new FakeElement("div", doc);
  host.setAttribute("id", "state-controls");
  return host;
}

function fire(el, type, event) {
  const handlers = el._listeners[type] || [];
  for (const fn of handlers) {
    fn.call(el, event || {});
  }
}

describe("NIS-030 hygiene (SPEC 2.5, NFR-6)", () => {
  it("stays a classic script with no fetch/innerHTML", () => {
    const code = read("js/state.js");
    assert.doesNotMatch(code, /^\s*import\s+/m, "no ES import syntax (SPEC 2.5)");
    assert.doesNotMatch(code, /^\s*export\s+(default|const|let|var|function|class|\{)/m, "no ES export syntax");
    assert.doesNotMatch(code, /fetch\s*\(/, "no fetch() for data");
    assert.doesNotMatch(code, /innerHTML/, "no innerHTML (NFR-6)");
  });

  it("exposes the state API", () => {
    const state = loadState();
    for (const name of [
      "STORAGE_KEY",
      "load",
      "save",
      "clear",
      "has",
      "defaultState",
      "queueAutosave",
      "renderStateControls",
    ]) {
      assert.ok(state[name] !== undefined, `state must expose ${name}`);
    }
  });

  it("index.html loads state.js and provides the controls host", () => {
    const html = read("index.html");
    assert.ok(html.includes('src="js/state.js"'), "must load js/state.js");
    assert.ok(html.includes('id="state-controls"'), "must provide #state-controls host");
    assert.doesNotMatch(html, /type\s*=\s*["']module["']/);
  });
});

describe("NIS-030 save/load round-trip (FR-A4)", () => {
  it("state survives a reload: save then load restores metadata + responses", () => {
    const state = loadState();
    const storage = makeStorage();
    const bank = JSON.parse(read("data/nis2-assessment.json"));
    const firstQuestion = bank.domains[0].questions[0].id;
    const payload = {
      metadata: { organization: "Example AB", entityClassification: "important", targetBaseline: 2.5 },
      responses: {
        [firstQuestion]: { score: 2, notes: "hello", na: false, naJustification: "" },
      },
    };
    assert.equal(state.save(payload, storage, bank), true);
    const restored = state.load(storage, bank);
    assert.ok(restored, "load must return the saved state");
    assert.equal(restored.metadata.organization, "Example AB");
    assert.equal(restored.metadata.entityClassification, "important");
    assert.equal(restored.responses[firstQuestion].score, 2);
    assert.equal(restored.responses[firstQuestion].notes, "hello");
  });

  it("load returns null when nothing is stored and on corrupt JSON without throwing", () => {
    const state = loadState();
    assert.equal(state.load(makeStorage()), null);
    const corrupt = makeStorage();
    corrupt.setItem(state.STORAGE_KEY, "{not json");
    assert.equal(state.load(corrupt), null);
    const wrongShape = makeStorage();
    wrongShape.setItem(state.STORAGE_KEY, JSON.stringify([1, 2, 3]));
    assert.equal(state.load(wrongShape), null);
  });

  it("save never throws without storage and clear reports failure", () => {
    const state = loadState();
    assert.equal(state.save({ metadata: {}, responses: {} }, null), false);
    assert.equal(state.clear(null), false);
    assert.equal(state.has(null), false);
  });

  it("clear removes the stored payload", () => {
    const state = loadState();
    const storage = makeStorage();
    state.save({ metadata: { organization: "x" }, responses: {} }, storage);
    assert.equal(state.has(storage), true);
    assert.equal(state.clear(storage), true);
    assert.equal(state.has(storage), false);
    assert.equal(state.load(storage), null);
  });

  it("queueAutosave coalesces writes and flushAutosave persists synchronously", () => {
    const state = loadState();
    const storage = makeStorage();
    const seen = [];
    // Manual timer double: capture the callback instead of waiting.
    let captured = null;
    const fakeSetTimeout = (fn) => {
      captured = fn;
      return 1;
    };
    const noopClear = () => {};
    state.queueAutosave(
      { metadata: { organization: "A" }, responses: {} },
      { storage, setTimeoutFn: fakeSetTimeout, clearTimeoutFn: noopClear }
    );
    // Nothing written until the timer fires.
    assert.equal(state.has(storage), false);
    assert.ok(captured, "autosave must schedule a timer");
    captured();
    assert.equal(state.has(storage), true);
    assert.equal(state.load(storage).metadata.organization, "A");

    // flush() path: schedule a second write, then force it synchronously.
    state.cancelAutosave({ clearTimeoutFn: noopClear });
    let second = null;
    state.queueAutosave(
      { metadata: { organization: "B" }, responses: {} },
      {
        storage,
        setTimeoutFn: (fn) => {
          second = fn;
          return 2;
        },
        clearTimeoutFn: noopClear,
        onSaved: (ok) => seen.push(ok),
      }
    );
    assert.ok(state.pendingAutosave(), "a write must be pending");
    const flushed = state.flushAutosave();
    assert.equal(flushed, true);
    assert.deepEqual(seen, [true]);
    assert.equal(state.load(storage).metadata.organization, "B");
    assert.equal(state.flushAutosave(), null);
  });
});

describe("NIS-030 New/Clear asks for confirmation (FR-A4)", () => {
  it("cancel leaves storage and answers untouched", () => {
    const state = loadState();
    const doc = makeDoc();
    const host = makeHost(doc);
    const storage = makeStorage();
    state.save({ metadata: { organization: "keep" }, responses: { q1: 2 } }, storage);
    let cleared = 0;
    const controls = state.renderStateControls(host, {
      doc,
      storage,
      confirmFn: () => false,
      onClear: () => {
        cleared += 1;
      },
    });
    assert.ok(controls && controls.button, "must render a clear button");
    assert.equal(controls.button.getAttribute("id"), "nis2-clear");
    assert.equal(controls.button.getAttribute("type"), "button");
    fire(controls.button, "click");
    assert.equal(cleared, 0, "onClear must not run when the user cancels");
    assert.equal(state.has(storage), true, "storage must survive a cancelled clear");
  });

  it("confirm clears storage, calls onClear and updates the status line", () => {
    const state = loadState();
    const doc = makeDoc();
    const host = makeHost(doc);
    const storage = makeStorage();
    state.save({ metadata: { organization: "gone" }, responses: { q1: 1 } }, storage);
    let cleared = 0;
    let asked = null;
    const controls = state.renderStateControls(host, {
      doc,
      storage,
      confirmFn: (msg) => {
        asked = msg;
        return true;
      },
      onClear: () => {
        cleared += 1;
      },
    });
    fire(controls.button, "click");
    assert.ok(asked && asked.length > 10, "must ask for confirmation with an explanatory message");
    assert.equal(cleared, 1);
    assert.equal(state.has(storage), false);
    assert.match(controls.statusEl.textContent, /No saved progress yet/);
  });

  it("status line reflects whether a payload is stored", () => {
    const state = loadState();
    assert.match(state.statusText(false), /No saved progress yet/);
    assert.match(state.statusText(true), /saved automatically/);
  });
});

describe("NIS-030 app wiring (FR-A4)", () => {
  it("app.js restores, persists and resets through NIS2.state", () => {
    const code = read("js/app.js");
    assert.ok(code.includes("NIS2.state.load"), "init must restore autosaved state");
    assert.ok(code.includes("NIS2.state.save"), "edits must persist via NIS2.state.save");
    assert.ok(
      code.includes("renderStateControls") || code.includes("initStateControls"),
      "init must render the New/Clear controls"
    );
    assert.ok(code.includes("state-controls"), "controls must target #state-controls");
    assert.ok(code.includes("resetAssessment"), "onClear must reset answers and re-render");
  });

  it("defaultState returns fresh metadata plus empty responses", () => {
    const NIS2 = loadStateWithMetadata();
    const bank = JSON.parse(read("data/nis2-assessment.json"));
    const fresh = JSON.parse(JSON.stringify(NIS2.state.defaultState(bank)));
    assert.deepEqual(fresh.responses, {});
    assert.equal(fresh.metadata.entityClassification, "essential");
    assert.equal(typeof fresh.metadata.targetBaseline, "number");
  });

  it("save/load round-trips profileInstances and mergeStrategy", () => {
    const state = loadState();
    const bank = JSON.parse(read("data/nis2-assessment.json"));
    const storage = makeStorage();
    const input = {
      metadata: { organization: "MyOrg", entityClassification: "important", targetBaseline: 2.5 },
      responses: { "5-1-supply-chain-policy": { score: 2, notes: "[MyApp] ok" } },
      profileInstances: [
        {
          instanceId: "app-devsecops-myapp",
          profileId: "app-devsecops",
          name: "MyApp",
          responses: { "5-1-supply-chain-policy": { score: 2, notes: "ok" } },
        },
      ],
      mergeStrategy: "mean",
    };
    assert.equal(state.save(input, storage, bank), true);
    const loaded = JSON.parse(JSON.stringify(state.load(storage, bank)));
    assert.equal(loaded.mergeStrategy, "mean");
    assert.equal(loaded.profileInstances.length, 1);
    assert.equal(loaded.profileInstances[0].instanceId, "app-devsecops-myapp");
    assert.equal(loaded.profileInstances[0].responses["5-1-supply-chain-policy"].score, 2);
  });
});
