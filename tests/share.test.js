"use strict";

// NIS-034: URL-hash share link (FR-I4).
// Acceptance: read-only link; a size warning is shown for large states.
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
  return loadJson("data/nis2-assessment.json");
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
  this.disabled = false;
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

FakeElement.prototype.select = function () {
  this._selected = true;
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
  host.setAttribute("id", id || "share-controls");
  return host;
}

function findById(root, id) {
  const stack = [root];
  while (stack.length > 0) {
    const node = stack.pop();
    if (node.getAttribute && node.getAttribute("id") === id) {
      return node;
    }
    for (const child of node.children || []) {
      stack.push(child);
    }
  }
  return null;
}

describe("NIS-034 hygiene (SPEC 2.5, NFR-6)", () => {
  it("stays a classic script with no fetch/innerHTML and no runtime CDN", () => {
    for (const rel of ["js/state.js", "js/app.js"]) {
      const code = read(rel);
      assert.doesNotMatch(code, /^\s*import\s+/m, `${rel}: no ES import`);
      assert.doesNotMatch(code, /^\s*export\s+(default|const|let|var|function|class|\{)/m, `${rel}: no ES export`);
      assert.doesNotMatch(code, /fetch\s*\(/, `${rel}: no fetch()`);
      assert.doesNotMatch(code, /innerHTML/, `${rel}: no innerHTML`);
    }
  });

  it("exposes the share API", () => {
    const state = loadStateOnly();
    for (const name of [
      "SHARE_VERSION",
      "SHARE_WARN_CHARS",
      "encodeShareState",
      "decodeSharePayload",
      "buildShareHash",
      "parseShareHash",
      "buildShareUrl",
      "shareSizeWarning",
      "renderShareControls",
    ]) {
      assert.ok(state[name] !== undefined, `state must expose ${name}`);
    }
    assert.equal(state.SHARE_VERSION, 1);
    assert.ok(state.SHARE_WARN_CHARS >= 1000, "warning threshold must be a plausible URL length");
  });

  it("index.html hosts share controls in Tab 1 and CSS styles them", () => {
    const html = read("index.html");
    assert.ok(html.includes('id="share-controls"'), "Tab 1 needs #share-controls");
    assert.ok(html.includes('src="js/state.js"'), "must load js/state.js");
    assert.doesNotMatch(html, /type\s*=\s*["']module["']/);
    const css = read("css/layout.css");
    for (const cls of [".nis2-share-controls", ".nis2-share-status", "#nis2-share-copy", "#nis2-share-url"]) {
      assert.ok(css.includes(cls), `layout.css must style ${cls}`);
    }
  });

  it("share logic stays vendor-neutral (no product names in Tab 1 surfaces)", () => {
    const code = read("js/state.js");
    const slice = code.slice(code.indexOf("NIS-034"));
    assert.ok(!/Red Hat/i.test(slice), "share logic must not mention Red Hat (stays in Tab 3)");
    assert.ok(!/OpenShift/i.test(slice), "share logic must not mention product names");
  });
});

describe("NIS-034 encode/decode round-trip (FR-I4)", () => {
  it("packs scores, notes and N/A and restores them exactly", () => {
    const state = loadStateOnly();
    const bank = loadBank();
    const [a, b, c] = firstQuestions(bank, 3);
    const live = {
      metadata: { organization: "Example AB", entityClassification: "essential", targetBaseline: 3.0 },
      responses: {
        [a]: { score: 2, notes: "hello", na: false, naJustification: "" },
        [b]: { score: null, notes: "", na: true, naJustification: "No cloud estate." },
        [c]: { score: 4, notes: "", na: false, naJustification: "" },
      },
    };
    const payload = state.encodeShareState(live, bank);
    assert.ok(typeof payload === "string" && payload.length > 10, "must produce a payload");
    assert.doesNotMatch(payload, /[?&#;]/, "base64url payload must not contain hash delimiters");
    const decoded = state.decodeSharePayload(payload, bank);
    assert.equal(decoded.ok, true, `decode must succeed, got ${JSON.stringify(decoded.errors)}`);
    assert.equal(decoded.state.metadata.organization, "Example AB");
    assert.equal(decoded.state.responses[a].score, 2);
    assert.equal(decoded.state.responses[a].notes, "hello");
    assert.equal(decoded.state.responses[b].na, true);
    assert.equal(decoded.state.responses[b].naJustification, "No cloud estate.");
    assert.equal(decoded.state.responses[c].score, 4);
  });

  it("handles unicode organisation and notes (UTF-8 safe)", () => {
    const state = loadStateOnly();
    const bank = loadBank();
    const [a] = firstQuestions(bank, 1);
    const live = {
      metadata: { organization: "Stadsnät AB Malmö — ÅÄÖ", entityClassification: "important", targetBaseline: 2.5 },
      responses: { [a]: { score: 1, notes: "Åtgärd: kryptering ✓", na: false, naJustification: "" } },
    };
    const payload = state.encodeShareState(live, bank);
    assert.ok(payload, "unicode state must encode");
    const decoded = state.decodeSharePayload(payload, bank);
    assert.equal(decoded.ok, true);
    assert.equal(decoded.state.metadata.organization, "Stadsnät AB Malmö — ÅÄÖ");
    assert.equal(decoded.state.responses[a].notes, "Åtgärd: kryptering ✓");
  });

  it("an empty survey is a tiny link with no answers", () => {
    const state = loadStateOnly();
    const bank = loadBank();
    const payload = state.encodeShareState({ metadata: { organization: "", entityClassification: "essential", targetBaseline: 3.0 }, responses: {} }, bank);
    assert.ok(payload && payload.length < 200, `empty link must be tiny, got ${payload && payload.length}`);
    const decoded = state.decodeSharePayload(payload, bank);
    assert.equal(decoded.ok, true);
    assert.deepEqual(JSON.parse(JSON.stringify(decoded.state.responses)), {});
  });

  it("unknown IDs warn and are dropped; corrupt links fail non-destructively", () => {
    const state = loadStateOnly();
    const bank = loadBank();
    const [a] = firstQuestions(bank, 1);
    const payload = state.encodeShareState(
      { metadata: { organization: "Org", entityClassification: "essential", targetBaseline: 3.0 }, responses: { [a]: { score: 2 } } },
      bank
    );
    const parsed = JSON.parse(Buffer.from(payload.replace(/-/g, "+").replace(/_/g, "/"), "base64").toString("utf8"));
    parsed.r["future-q-9"] = { s: 2 };
    const tampered = Buffer.from(JSON.stringify(parsed), "utf8").toString("base64").replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
    const decoded = state.decodeSharePayload(tampered, bank);
    assert.equal(decoded.ok, true);
    assert.ok(decoded.unknownIds.includes("future-q-9"));
    assert.ok(decoded.warnings.some((w) => w.includes("future-q-9")));
    assert.ok(!Object.prototype.hasOwnProperty.call(decoded.state.responses, "future-q-9"));
    assert.equal(decoded.state.responses[a].score, 2);

    for (const bad of ["", "   ", "!!!not-base64!!!", "a", state.base64UrlEncodeText(JSON.stringify({ v: 999, m: { o: "x", c: "essential", t: 3 }, r: {} }))]) {
      const result = state.decodeSharePayload(bad, bank);
      assert.equal(result.ok, false, `expected rejection for ${String(bad).slice(0, 30)}`);
      assert.ok(result.errors.length >= 1);
      assert.equal(result.state, null, "no state on rejection (non-destructive)");
      assert.match(result.errors.join(" "), /left unchanged/);
    }
  });
});

describe("NIS-034 hash format and size warning (FR-I4)", () => {
  it("builds tab-aware hashes and parses them back case-sensitively", () => {
    const state = loadStateOnly();
    assert.equal(state.buildShareHash("PAYLOAD", "overview"), "#overview?s=PAYLOAD");
    assert.equal(state.buildShareHash("PAYLOAD", null), "#s=PAYLOAD");
    assert.equal(state.buildShareHash("", "assessment"), "#assessment");
    const parsed = state.parseShareHash("#overview?s=AbC123-_");
    assert.equal(parsed.tabId, "overview");
    assert.equal(parsed.payload, "AbC123-_", "payload case must survive");
    assert.equal(state.parseShareHash("#s=AbC123-_").payload, "AbC123-_");
    assert.equal(state.parseShareHash("#s=AbC123-_").tabId, null);
    assert.equal(state.parseShareHash("#assessment").payload, null);
    assert.equal(state.parseShareHash("#assessment").tabId, "assessment");
    assert.equal(state.parseShareHash("#Overview?s=X").tabId, "overview", "tab matching is case-insensitive");
    assert.equal(state.parseShareHash("#/assessment?s=X").tabId, "assessment");
    assert.equal(state.parseShareHash("#nope").tabId, null);
    assert.equal(state.parseShareHash(null).payload, null);
  });

  it("buildShareUrl keeps the page URL and appends the hash", () => {
    const state = loadStateOnly();
    assert.equal(state.buildShareUrl("https://example.test/app/index.html", "overview", "ABC"), "https://example.test/app/index.html#overview?s=ABC");
    assert.equal(state.buildShareUrl("https://example.test/app/index.html#old", "assessment", "ABC"), "https://example.test/app/index.html#assessment?s=ABC");
    assert.equal(state.buildShareUrl("", "assessment", "ABC"), "#assessment?s=ABC");
  });

  it("warns for large states and stays quiet for small ones", () => {
    const state = loadStateOnly();
    assert.equal(state.shareSizeWarning(100), null);
    assert.equal(state.shareSizeWarning(state.SHARE_WARN_CHARS), null, "boundary is not a warning");
    const warning = state.shareSizeWarning(state.SHARE_WARN_CHARS + 1);
    assert.ok(warning, "must warn over the threshold");
    assert.match(warning, new RegExp(String(state.SHARE_WARN_CHARS + 1)));
    assert.match(warning, /Export JSON/);
  });

  it("a note-heavy state trips the warning while a small state does not", () => {
    const state = loadStateOnly();
    const bank = loadBank();
    const ids = firstQuestions(bank, 10);
    const small = { metadata: { organization: "Org", entityClassification: "essential", targetBaseline: 3.0 }, responses: { [ids[0]]: { score: 2 } } };
    const smallUrl = state.buildShareUrl("https://example.test/", "assessment", state.encodeShareState(small, bank));
    assert.equal(state.shareSizeWarning(smallUrl.length), null, `small link (${smallUrl.length} chars) must not warn`);
    const heavyResponses = {};
    for (const id of ids) {
      heavyResponses[id] = { score: 1, notes: "Note ".repeat(500), na: false, naJustification: "" };
    }
    const heavy = { metadata: { organization: "Org with a fairly long name for testing", entityClassification: "essential", targetBaseline: 3.0 }, responses: heavyResponses };
    const heavyUrl = state.buildShareUrl("https://example.test/", "assessment", state.encodeShareState(heavy, bank));
    const heavyWarning = state.shareSizeWarning(heavyUrl.length);
    assert.ok(heavyWarning, `heavy link (${heavyUrl.length} chars) must warn`);
    assert.match(heavyWarning, /Export JSON/);
  });
});

describe("NIS-034 share button (FR-I4)", () => {
  it("renders a copy button plus a readonly URL input and live status", () => {
    const state = loadStateOnly();
    const doc = makeDoc();
    const host = makeHost(doc);
    const controls = state.renderShareControls(host, {
      doc,
      getBank: loadBank,
      getState: () => ({ metadata: { organization: "Org" }, responses: {} }),
      getTabId: () => "assessment",
      getBaseUrl: () => "https://example.test/app/",
    });
    assert.ok(controls && controls.button && controls.input && controls.statusEl);
    assert.equal(controls.button.getAttribute("id"), "nis2-share-copy");
    assert.equal(controls.button.getAttribute("type"), "button");
    assert.equal(controls.input.getAttribute("id"), "nis2-share-url");
    assert.equal(controls.input.getAttribute("readonly"), "readonly");
    assert.equal(controls.statusEl.getAttribute("aria-live"), "polite");
    assert.match(controls.statusEl.textContent, /read-only/i);
  });

  it("clicking Copy builds the URL, fills the input and reports the size", () => {
    const state = loadStateOnly();
    const bank = loadBank();
    const [a] = firstQuestions(bank, 1);
    const doc = makeDoc();
    const host = makeHost(doc);
    let copied = null;
    const controls = state.renderShareControls(host, {
      doc,
      getBank: () => bank,
      getState: () => ({ metadata: { organization: "Example AB", entityClassification: "essential", targetBaseline: 3.0 }, responses: { [a]: { score: 2, notes: "hi" } } }),
      getTabId: () => "overview",
      getBaseUrl: () => "https://example.test/app/index.html",
      clipboard: { writeText: (text) => { copied = text; return Promise.resolve(); } },
    });
    controls.button.click();
    const url = controls.input.value;
    assert.ok(url.startsWith("https://example.test/app/index.html#overview?s="), `unexpected URL: ${url}`);
    assert.equal(copied, url, "clipboard must receive the URL");
    assert.match(controls.statusEl.textContent, /Share link ready/);
    assert.match(controls.statusEl.textContent, new RegExp(String(url.length)));
    const reparsed = state.parseShareHash("#" + url.split("#")[1]);
    const decoded = state.decodeSharePayload(reparsed.payload, bank);
    assert.equal(decoded.ok, true);
    assert.equal(decoded.state.responses[a].score, 2);
  });

  it("a large state surfaces the size warning in the status line", () => {
    const state = loadStateOnly();
    const bank = loadBank();
    const ids = firstQuestions(bank, 8);
    const heavyResponses = {};
    for (const id of ids) {
      heavyResponses[id] = { score: 1, notes: "x".repeat(2000) };
    }
    const doc = makeDoc();
    const host = makeHost(doc);
    const controls = state.renderShareControls(host, {
      doc,
      getBank: () => bank,
      getState: () => ({ metadata: { organization: "Org", entityClassification: "essential", targetBaseline: 3.0 }, responses: heavyResponses }),
      getTabId: () => "assessment",
      getBaseUrl: () => "https://example.test/",
      clipboard: { writeText: () => Promise.resolve() },
    });
    controls.button.click();
    assert.match(controls.statusEl.textContent, new RegExp(String(state.SHARE_WARN_CHARS)));
    assert.match(controls.statusEl.textContent, /Export JSON/);
  });
});

describe("NIS-034 app wiring (FR-I4 read-only)", () => {
  function loadApp() {
    const sandbox = { console };
    sandbox.window = sandbox;
    sandbox.globalThis = sandbox;
    sandbox.self = sandbox;
    vm.createContext(sandbox);
    vm.runInContext(read("js/strings.js"), sandbox, { filename: "js/strings.js" });
    vm.runInContext(read("js/scoring.js"), sandbox, { filename: "js/scoring.js" });
    vm.runInContext(read("js/metadata.js"), sandbox, { filename: "js/metadata.js" });
    vm.runInContext(read("js/state.js"), sandbox, { filename: "js/state.js" });
    vm.runInContext(read("js/radar.js"), sandbox, { filename: "js/radar.js" });
    vm.runInContext(read("js/overview.js"), sandbox, { filename: "js/overview.js" });
    sandbox.NIS2_ASSESSMENT = loadBank();
    sandbox.document = { getElementById() { return null; }, addEventListener() {} };
    sandbox.location = { hash: "", href: "https://example.test/" };
    sandbox.history = {};
    sandbox.addEventListener = function () {};
    vm.runInContext(read("js/app.js"), sandbox, { filename: "js/app.js" });
    return sandbox.NIS2;
  }

  it("normalizeHash resolves share-suffixed hashes to their tab", () => {
    const NIS2 = loadApp();
    assert.equal(NIS2.app.normalizeHash("#overview?s=ABC"), "overview");
    assert.equal(NIS2.app.normalizeHash("#assessment&s=ABC"), "assessment");
    assert.equal(NIS2.app.normalizeHash("#/redhat?s=ABC"), "redhat");
    assert.equal(NIS2.app.normalizeHash("#s=ABC"), null);
    assert.equal(typeof NIS2.app.sharePayloadFromHash, "function");
    assert.equal(NIS2.app.sharePayloadFromHash("#overview?s=AbC-_"), "AbC-_");
  });

  it("activateTab preserves a share payload across tab switches", () => {
    const NIS2 = loadApp();
    const doc = makeDoc();
    const assessment = new FakeElement("section", doc);
    assessment.setAttribute("id", "assessment");
    const overview = new FakeElement("section", doc);
    overview.setAttribute("id", "overview");
    const redhat = new FakeElement("section", doc);
    redhat.setAttribute("id", "redhat");
    const tabA = new FakeElement("button", doc);
    tabA.setAttribute("id", "tab-assessment");
    tabA.setAttribute("role", "tab");
    tabA.setAttribute("aria-controls", "assessment");
    const tabO = new FakeElement("button", doc);
    tabO.setAttribute("id", "tab-overview");
    tabO.setAttribute("role", "tab");
    tabO.setAttribute("aria-controls", "overview");
    const tabR = new FakeElement("button", doc);
    tabR.setAttribute("id", "tab-redhat");
    tabR.setAttribute("role", "tab");
    tabR.setAttribute("aria-controls", "redhat");
    const byId = { assessment, overview, redhat, "tab-assessment": tabA, "tab-overview": tabO, "tab-redhat": tabR };
    const docFake = { getElementById: (id) => byId[id] || null, createElement: (t) => new FakeElement(t, doc) };
    const loc = { hash: "#assessment?s=SHARED123" };
    NIS2.app.activateTab("overview", { doc: docFake, location: loc, history: {}, updateHash: true });
    assert.equal(loc.hash, "#overview?s=SHARED123", "tab switch must keep the share payload");
  });

  it("read-only mode locks editors, blocks autosave and shows the banner", () => {
    const NIS2 = loadApp();
    assert.equal(NIS2.app.isReadOnlyShare, false);
    const doc = makeDoc();
    const metaHost = new FakeElement("div", doc);
    metaHost.setAttribute("id", "metadata-root");
    const assessHost = new FakeElement("div", doc);
    assessHost.setAttribute("id", "assessment-root");
    const input = new FakeElement("input", doc);
    assessHost.appendChild(input);
    const shareHost = new FakeElement("div", doc);
    shareHost.setAttribute("id", "share-controls");
    const shareStatus = new FakeElement("p", doc);
    shareStatus.setAttribute("id", "nis2-share-status");
    shareHost.appendChild(shareStatus);
    const docFake = {
      getElementById: (id) => ({ "metadata-root": metaHost, "assessment-root": assessHost, "share-controls": shareHost }[id] || null),
      createElement: (t) => new FakeElement(t, doc),
    };
    NIS2.app.currentMetadata = { organization: "Shared Org", entityClassification: "essential", targetBaseline: 3.0 };
    NIS2.app.currentResponses = {};
    NIS2.app.enterReadOnlyShare(docFake, { metadata: NIS2.app.currentMetadata, responses: {} }, "PAYLOAD");
    assert.equal(NIS2.app.isReadOnlyShare, true);
    assert.equal(input.getAttribute("disabled"), "disabled", "editors must lock");
    assert.match(shareStatus.textContent, /Read-only share link/);
    let saved = 0;
    const origSave = NIS2.state.save;
    NIS2.state.save = () => { saved += 1; return true; };
    try {
      NIS2.app.persistNow(null, null);
    } finally {
      NIS2.state.save = origSave;
    }
    assert.equal(saved, 0, "read-only must never write to storage");
    NIS2.app.exitReadOnlyShare(docFake);
    assert.equal(NIS2.app.isReadOnlyShare, false);
    assert.equal(input.getAttribute("disabled"), null, "New/Clear re-enables editors");
  });
});
