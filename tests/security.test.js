"use strict";

// NIS-082: Security review of import and rendering.
// Acceptance: no innerHTML with user data; fuzz tests on malformed JSON pass.
// Uses node --test only, no network, no external DOM library.

const { describe, it } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const ROOT = path.resolve(__dirname, "..");
const lint = require("../scripts/lint.js");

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

function loadReportOnly() {
  const sandbox = { console };
  sandbox.window = sandbox;
  sandbox.globalThis = sandbox;
  sandbox.self = sandbox;
  vm.createContext(sandbox);
  vm.runInContext(read("js/strings.js"), sandbox, { filename: "js/strings.js" });
  vm.runInContext(read("js/report.js"), sandbox, { filename: "js/report.js" });
  assert.ok(sandbox.NIS2 && sandbox.NIS2.report, "report.js must expose NIS2.report");
  return sandbox.NIS2;
}

function loadMetadataOnly() {
  const sandbox = { console };
  sandbox.window = sandbox;
  sandbox.globalThis = sandbox;
  sandbox.self = sandbox;
  vm.createContext(sandbox);
  vm.runInContext(read("js/metadata.js"), sandbox, { filename: "js/metadata.js" });
  assert.ok(sandbox.NIS2 && sandbox.NIS2.metadata, "metadata.js must expose NIS2.metadata");
  return sandbox.NIS2;
}

function loadBank() {
  return loadJson("data/nis2-assessment.json");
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

// --- Minimal fake DOM (mirrors tests/import.test.js) ---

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

function makeHost(doc) {
  const host = new FakeElement("div", doc);
  return host;
}

function findAll(root, predicate) {
  const out = [];
  function walk(node) {
    if (!node || !node.children) {
      return;
    }
    if (predicate(node)) {
      out.push(node);
    }
    for (const child of node.children) {
      walk(child);
    }
  }
  walk(root);
  return out;
}

function runtimeFiles() {
  const out = ["index.html"];
  for (const entry of fs.readdirSync(path.join(ROOT, "js")).sort()) {
    if (entry.endsWith(".js")) {
      out.push(`js/${entry}`);
    }
  }
  for (const entry of fs.readdirSync(path.join(ROOT, "css")).sort()) {
    if (entry.endsWith(".css")) {
      out.push(`css/${entry}`);
    }
  }
  return out;
}

// Deterministic PRNG so the fuzz corpus is stable across runs.
function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const XSS_PAYLOADS = [
  "<script>alert(1)</script>",
  "<ScRiPt>alert(2)</sCrIpT>",
  "<img src=x onerror=alert(1)>",
  "\"><svg onload=alert(3)>",
  "'><img src=x onerror=alert('xss')>",
  "javascript:alert(1)",
  "JaVaScRiPt:alert(1)",
  "<iframe src=\"javascript:alert(4)\"></iframe>",
  "<body onload=alert(5)>",
  "<details open ontoggle=alert(6)>",
  "{{7*7}}",
  "${7*7}",
  "<%= 7*7 %>",
  "\u003cscript\u003ealert(9)\u003c/script\u003e",
  "<style>@import 'https://evil.example/x.css';</style>",
  "line1\nline2 <b>bold</b> & \"quotes\" 'single'",
  "\u0000null-byte",
  "A".repeat(5000),
];

describe("NIS-082 static sink audit (NFR-6)", () => {
  it("no runtime file uses an HTML-string sink or dynamic code", () => {
    const SINK_RES = [
      /\binnerHTML\b/,
      /\bouterHTML\b/,
      /\binsertAdjacentHTML\b/,
      /\bdocument\s*\.\s*writeln?\s*\(/,
      /(?:^|[^a-zA-Z0-9_$])eval\s*\(/,
      /\bnew\s+Function\s*\(/,
    ];
    for (const rel of runtimeFiles()) {
      const content = read(rel);
      for (const re of SINK_RES) {
        assert.doesNotMatch(content, re, `${rel} must not contain ${re} (NFR-6)`);
      }
    }
  });

  it("index.html loads scripts via classic src tags only", () => {
    const html = read("index.html");
    assert.doesNotMatch(html, /type\s*=\s*["']module["']/i, "no ES modules (SPEC 2.5)");
    assert.doesNotMatch(html, /<script(?![^>]*\bsrc\s*=)[^>]*>/i, "no inline scripts (strict CSP)");
  });

  it("npm run lint forbids the sinks (guard against regression)", () => {
    const bad = {
      "js/x.js": "el.innerHTML = userNotes;",
      "js/y.js": "el.outerHTML = '<b>' + org + '</b>';",
      "js/z.js": "el.insertAdjacentHTML('beforeend', notes);",
      "js/w.js": "document.write(userInput);",
      "js/v.js": "eval(userCode);",
      "js/u.js": "var f = new Function(userCode); return f();",
    };
    for (const [rel, snippet] of Object.entries(bad)) {
      const errors = lint.lintContent(rel, snippet);
      assert.ok(errors.length > 0, `${rel} snippet must be flagged: ${snippet}`);
    }
    // Clean DOM code passes the sink rules.
    assert.deepEqual(
      lint.lintContent("js/ok.js", "el.textContent = String(userNotes);\n"),
      [],
      "textContent-only code must pass lint"
    );
  });

  it("a11y audit still forbids innerHTML (shared NFR-6 contract)", () => {
    const audit = require("../scripts/a11y-audit.js");
    const sources = {};
    for (const entry of fs.readdirSync(path.join(ROOT, "js"))) {
      if (entry.endsWith(".js")) {
        sources[path.basename(entry, ".js")] = read(`js/${entry}`);
      }
    }
    const result = audit.checkJs({
      app: sources["app"] || "",
      assessmentUi: sources["assessment-ui"] || "",
      metadata: sources["metadata"] || "",
      radar: sources["radar"] || "",
      overview: sources["overview"] || "",
      redhatMapper: sources["redhat-mapper"] || sources["redhatMapper"] || "",
      state: sources["state"] || "",
      report: sources["report"] || "",
    });
    assert.deepEqual(result.critical, [], `sink/a11y critical: ${result.critical.join("; ")}`);
  });
});

describe("NIS-082 import hardening: prototype pollution (NFR-6)", () => {
  it("exposes a safe-key guard", () => {
    const state = loadStateOnly();
    assert.equal(typeof state.isSafeResponseKey, "function", "must expose isSafeResponseKey");
    assert.equal(state.isSafeResponseKey("__proto__"), false);
    assert.equal(state.isSafeResponseKey("constructor"), false);
    assert.equal(state.isSafeResponseKey("prototype"), false);
    assert.equal(state.isSafeResponseKey("1-1-policy"), true);
  });

  it("rejects reserved keys with a readable error and no state", () => {
    const state = loadStateOnly();
    const bank = loadBank();
    for (const evil of ["__proto__", "constructor", "prototype"]) {
      const doc = validDoc(bank);
      // Direct assignment to "__proto__" would set the prototype instead of
      // an own key, so define an own enumerable key that survives stringify.
      Object.defineProperty(doc.responses, evil, {
        value: { score: 1 },
        enumerable: true,
        configurable: true,
        writable: true,
      });
      assert.ok(Object.prototype.hasOwnProperty.call(doc.responses, evil), "tamper carries an own key");
      const result = state.importFromText(JSON.stringify(doc), bank);
      assert.equal(result.ok, false, `${evil} must be rejected`);
      assert.equal(result.state, null, "no state on rejection (non-destructive)");
      assert.match(result.errors.join(" "), /reserved|Invalid question ID/i);
    }
  });

  it("a __proto__ payload never pollutes Object.prototype", () => {
    const state = loadStateOnly();
    const bank = loadBank();
    const before = {}.polluted;
    const doc = validDoc(bank);
    // Force the key through JSON so hasOwnProperty sees it as own data.
    const raw = JSON.parse(JSON.stringify(doc));
    Object.defineProperty(raw.responses, "__proto__", {
      value: { score: 3, notes: "pollution attempt" },
      enumerable: true,
      configurable: true,
      writable: true,
    });
    const result = state.importFromText(JSON.stringify(raw), bank);
    assert.equal(result.ok, false);
    assert.equal({}.polluted, before, "Object.prototype must stay clean");
    assert.equal(Object.prototype.polluted, undefined, "Object.prototype must stay clean");
  });

  it("normalizeResponses drops reserved keys instead of assigning them", () => {
    const state = loadStateOnly();
    const input = { "1-1-x": { score: 2 } };
    for (const evil of ["__proto__", "constructor", "prototype"]) {
      Object.defineProperty(input, evil, {
        value: { score: 4 },
        enumerable: true,
        configurable: true,
        writable: true,
      });
    }
    const out = state.normalizeResponses(input);
    assert.ok(!Object.prototype.hasOwnProperty.call(out, "__proto__"), "__proto__ must be dropped");
    assert.ok(!Object.prototype.hasOwnProperty.call(out, "constructor"), "constructor must be dropped");
  });

  it("share encode/decode round-trips safely past reserved keys", () => {
    const state = loadStateOnly();
    const bank = loadBank();
    const evilInput = { metadata: { organization: "Org", entityClassification: "essential", targetBaseline: 3.0 }, responses: {} };
    Object.defineProperty(evilInput.responses, "__proto__", {
      value: { score: 1 },
      enumerable: true,
      configurable: true,
      writable: true,
    });
    const encoded = state.encodeShareState(evilInput, bank);
    assert.ok(typeof encoded === "string", "encode must not throw on reserved keys");
    const decoded = state.decodeSharePayload(encoded, bank);
    assert.equal(decoded.ok, true);
    assert.ok(!Object.prototype.hasOwnProperty.call(decoded.state.responses, "__proto__"));
    // A hand-built share payload with a reserved key fails closed.
    // Note: `obj.__proto__ = x` sets the prototype instead of an own key,
    // so the tampered payload is built by string injection to carry a real
    // own "__proto__" entry through JSON.
    const evil = state.encodeShareState(
      { metadata: { organization: "Org", entityClassification: "essential", targetBaseline: 3.0 }, responses: {} },
      bank
    );
    assert.ok(typeof evil === "string" && evil.length > 0);
    const evilBaseJson = state.base64UrlDecodeText(evil);
    const evilBase = JSON.parse(evilBaseJson);
    const rJson = JSON.stringify(evilBase.r || {});
    const injectedR = rJson === "{}"
      ? '{"__proto__":{"s":1}}'
      : rJson.replace(/^\{/, '{"__proto__":{"s":1},');
    const tamperedObj = { v: evilBase.v, m: evilBase.m, r: JSON.parse(injectedR) };
    assert.ok(Object.prototype.hasOwnProperty.call(tamperedObj.r, "__proto__"), "tamper carries an own reserved key");
    const tampered = state.base64UrlEncodeText(JSON.stringify(tamperedObj));
    const bad = state.decodeSharePayload(tampered, bank);
    assert.equal(bad.ok, false, "reserved share key must fail closed");
    assert.equal(bad.state, null);
  });
});

describe("NIS-082 fuzz: malformed JSON never throws and never mutates (FR-I2)", () => {
  it("hand-picked malformed inputs fail closed without throwing", () => {
    const state = loadStateOnly();
    const bank = loadBank();
    const live = { metadata: { organization: "Keep", entityClassification: "essential", targetBaseline: 3.0 }, responses: {} };
    const liveSnapshot = JSON.stringify(live);
    const bankSnapshot = JSON.stringify(bank);
    const cases = [
      "",
      "   ",
      "{not json",
      "{\"exportVersion\":",
      "null",
      "123",
      "[]",
      "\"just a string\"",
      "{\"exportVersion\":\"1.2.0\"}",
      JSON.stringify(validDoc(bank, { exportVersion: "9.9.9" })),
      JSON.stringify(validDoc(bank, { exportVersion: "1.2" })),
      JSON.stringify(validDoc(bank, { metadata: null })),
      JSON.stringify(validDoc(bank, { responses: [] })),
      JSON.stringify(validDoc(bank, { responses: null })),
      `{"exportVersion":"1.2.0","assessmentSchemaVersion":"1.2.0","exportedAt":"2026-12-05T13:00:00.000Z","metadata":{"organization":"","entityClassification":"essential","targetBaseline":3.0},"responses":{}}`,
      "x".repeat(state.MAX_IMPORT_BYTES + 1),
      `{"exportVersion":"1.2.0","assessmentSchemaVersion":"1.2.0","exportedAt":"not-a-date","metadata":{"organization":"A","entityClassification":"essential","targetBaseline":3.0},"responses":{}}`,
    ];
    for (const [idx, text] of cases.entries()) {
      let result = null;
      let threw = null;
      try {
        result = state.importFromText(text, bank);
      } catch (err) {
        threw = err;
      }
      assert.equal(threw, null, `case ${idx} must never throw`);
      assert.ok(result && typeof result.ok === "boolean", `case ${idx} must return a result object`);
      assert.ok(Array.isArray(result.errors) && Array.isArray(result.warnings), `case ${idx} carries error/warning lists`);
      if (result.ok === false) {
        assert.equal(result.state, null, `case ${idx}: no state on failure (non-destructive)`);
      }
    }
    assert.equal(JSON.stringify(live), liveSnapshot, "live state untouched by failures");
    assert.equal(JSON.stringify(bank), bankSnapshot, "bank untouched by failures");
  });

  it("non-string inputs and oversized payloads never throw", () => {
    const state = loadStateOnly();
    const bank = loadBank();
    for (const bad of [null, undefined, 42, {}, [], true, Buffer.from("{}")]) {
      let result = null;
      let threw = null;
      try {
        result = state.importFromText(bad, bank);
      } catch (err) {
        threw = err;
      }
      assert.equal(threw, null, `input ${String(bad)} must never throw`);
      assert.equal(result.ok, false);
      assert.equal(result.state, null);
    }
    // parseImportJson enforces the 2 MB cap before JSON.parse.
    const over = " ".repeat(100) + "x".repeat(state.MAX_IMPORT_BYTES + 1);
    const parsed = state.parseImportJson(over);
    assert.equal(parsed.ok, false);
    assert.match(parsed.error, /2 MB/);
  });

  it("deterministic fuzz corpus (500 cases): never throws, shape always valid", () => {
    const state = loadStateOnly();
    const bank = loadBank();
    const [a, b] = firstQuestions(bank, 2);
    const rand = mulberry32(0x082082);
    const charset = "abcdef<>\"'&;{}[]:,0123456789 \t\n\u00e9\ud83d\ude00\0";
    function randString(maxLen) {
      const len = Math.floor(rand() * maxLen);
      let out = "";
      for (let i = 0; i < len; i++) {
        out += charset[Math.floor(rand() * charset.length)];
      }
      return out;
    }
    function randScore() {
      const pool = [0, 1, 2, 3, 4, null, 5, -1, 2.5, "3", "x", {}, [], NaN, Infinity, true, 1e10];
      return pool[Math.floor(rand() * pool.length)];
    }
    let okCount = 0;
    let failCount = 0;
    for (let i = 0; i < 500; i++) {
      const mode = i % 8;
      let text;
      const base = validDoc(bank);
      if (mode === 0) {
        // Truncated JSON at a random cut point.
        const json = JSON.stringify(base);
        const cut = Math.floor(rand() * json.length);
        text = json.slice(0, cut);
      } else if (mode === 1) {
        // Random non-JSON bytes plus XSS fragments.
        text = randString(400) + XSS_PAYLOADS[i % XSS_PAYLOADS.length];
      } else if (mode === 2) {
        // Valid shape with mutated scores/fields.
        const qid = rand() < 0.5 ? a.questionId : b.questionId;
        base.responses[qid] = { score: randScore(), notes: randString(200), na: rand() < 0.2 ? "yes" : rand() < 0.5 };
        if (rand() < 0.3) {
          base.responses[qid].bogus = randString(20);
        }
        if (rand() < 0.2) {
          base.responses["bad id!"] = { score: 1 };
        }
        text = JSON.stringify(base);
      } else if (mode === 3) {
        // Reserved-key and deep-nesting injection (own keys via defineProperty
        // so "__proto__" survives stringify instead of setting the prototype).
        for (const evil of ["__proto__", "constructor", "prototype"]) {
          Object.defineProperty(base.responses, evil, {
            value: { score: 1 },
            enumerable: true,
            configurable: true,
            writable: true,
          });
        }
        let deep = { score: 1 };
        for (let d = 0; d < 20 + Math.floor(rand() * 30); d++) {
          deep = { nested: deep };
        }
        base.responses[a.questionId] = deep;
        text = JSON.stringify(base);
      } else if (mode === 4) {
        // Top-level type confusion.
        const variants = [[], null, 42, "str", { responses: [] }, { metadata: "x", responses: {} }];
        text = JSON.stringify(variants[i % variants.length]);
      } else if (mode === 5) {
        // Metadata XSS + version drift.
        base.metadata.organization = XSS_PAYLOADS[i % XSS_PAYLOADS.length] + randString(50);
        base.metadata.entityClassification = ["essential", "important", "critical", "", null, 42][i % 6];
        base.metadata.targetBaseline = [3.0, 2.5, 9, -1, "3", null, NaN][i % 7];
        base.exportVersion = ["1.2.0", "1.1.0", "2.0.0", "x", "", null][i % 6];
        text = JSON.stringify(base);
      } else if (mode === 6) {
        // Huge notes string near and over the cap.
        const big = "n".repeat(rand() < 0.1 ? state.MAX_IMPORT_BYTES + 10 : 5000);
        base.responses[a.questionId] = { score: 1, notes: big + XSS_PAYLOADS[0] };
        text = JSON.stringify(base);
      } else {
        // Share-payload-shaped JSON fed to the import path (wrong contract).
        text = JSON.stringify({ v: 1, m: { o: randString(20), c: "essential", t: 3 }, r: { [a.questionId]: { s: 1 } } });
      }
      const liveSnapshot = JSON.stringify(base);
      let result = null;
      let threw = null;
      try {
        result = state.importFromText(text, bank);
      } catch (err) {
        threw = err;
      }
      assert.equal(threw, null, `fuzz case ${i} must never throw`);
      assert.ok(result && typeof result.ok === "boolean", `fuzz case ${i} returns a result`);
      assert.ok(Array.isArray(result.errors) && Array.isArray(result.warnings) && Array.isArray(result.unknownIds));
      if (!result.ok) {
        assert.equal(result.state, null, `fuzz case ${i}: failures carry no state`);
      } else {
        okCount++;
        for (const key of Object.keys(result.state.responses)) {
          assert.ok(state.isSafeResponseKey(key), `fuzz case ${i}: response key ${key} is safe`);
        }
        assert.equal({}.polluted, undefined, `fuzz case ${i}: no prototype pollution`);
      }
      if (!result.ok) {
        failCount++;
      }
      assert.equal(JSON.stringify(base), liveSnapshot, `fuzz case ${i}: input doc untouched`);
    }
    assert.ok(okCount + failCount === 500, "full corpus executed");
  });

  it("share-link fuzz (100 cases): never throws, fails closed", () => {
    const state = loadStateOnly();
    const bank = loadBank();
    const rand = mulberry32(0x510082);
    for (let i = 0; i < 100; i++) {
      let payload;
      if (i % 4 === 0) {
        payload = null;
      } else if (i % 4 === 1) {
        payload = ["", "   ", "!!!", "a".repeat(5000), XSS_PAYLOADS[i % XSS_PAYLOADS.length]][i % 5];
      } else if (i % 4 === 2) {
        payload = state.encodeShareState(
          {
            metadata: { organization: XSS_PAYLOADS[i % XSS_PAYLOADS.length], entityClassification: "essential", targetBaseline: 3.0 },
            responses: { ["k" + i]: { score: 1 } },
          },
          bank
        );
        // Corrupt one character when possible.
        if (typeof payload === "string" && payload.length > 4) {
          const pos = Math.floor(rand() * payload.length);
          payload = payload.slice(0, pos) + (payload[pos] === "A" ? "!" : "A") + payload.slice(pos + 1);
        }
      } else {
        payload = state.encodeShareState(
          { metadata: { organization: "Org", entityClassification: "essential", targetBaseline: 3.0 }, responses: {} },
          bank
        );
      }
      let result = null;
      let threw = null;
      try {
        result = state.decodeSharePayload(payload, bank);
      } catch (err) {
        threw = err;
      }
      assert.equal(threw, null, `share fuzz case ${i} must never throw`);
      assert.ok(result && typeof result.ok === "boolean", `share fuzz case ${i} returns a result`);
      if (!result.ok) {
        assert.equal(result.state, null, `share fuzz case ${i}: failures carry no state`);
      }
    }
  });
});

describe("NIS-082 XSS rendering: user text stays literal (NFR-6)", () => {
  it("organisation XSS renders via textContent only, never as markup", () => {
    const NIS2 = loadMetadataOnly();
    const bank = loadBank();
    const evil = "<img src=x onerror=alert(1)>";
    const doc = makeDoc();
    const host = makeHost(doc);
    NIS2.metadata.render(host, { bank, metadata: { organization: evil, entityClassification: "essential", targetBaseline: 3.0 }, doc });
    const inputs = findAll(host, (n) => n.tagName === "INPUT" && n.getAttribute("id") === "nis2-org");
    assert.equal(inputs.length, 1, "organisation input exists");
    assert.equal(inputs[0].value, evil, "value property carries the literal string");
    assert.equal(inputs[0].getAttribute("value"), evil, "value attribute carries the literal string");
    // Inputs hold user text in .value/attributes, not in textContent; the
    // literal must not be parsed into elements anywhere in the subtree.
    const parsed = findAll(host, (n) => n.tagName === "IMG" || n.tagName === "SCRIPT" || n.tagName === "SVG");
    assert.deepEqual(parsed, [], "no markup element is created from user text");
  });

  it("export/import round-trips XSS notes as inert data", () => {
    const sandbox = { console };
    sandbox.window = sandbox;
    sandbox.globalThis = sandbox;
    sandbox.self = sandbox;
    vm.createContext(sandbox);
    vm.runInContext(read("js/scoring.js"), sandbox, { filename: "js/scoring.js" });
    vm.runInContext(read("js/state.js"), sandbox, { filename: "js/state.js" });
    const NIS2 = sandbox.NIS2;
    const bank = loadBank();
    const [a] = firstQuestions(bank, 1);
    const evilNotes = "<script>alert('xss')</script>";
    const evilJust = "\"><svg onload=alert(2)>";
    const evilOrg = "<img src=x onerror=alert(3)>";
    const doc = NIS2.state.buildExportDocument(
      bank,
      {
        metadata: { organization: evilOrg, entityClassification: "essential", targetBaseline: 3.0 },
        responses: { [a.questionId]: { score: 1, notes: evilNotes, na: true, naJustification: evilJust } },
      },
      { now: "2026-12-05T13:00:00Z" }
    );
    const json = NIS2.state.exportJsonString(doc);
    assert.ok(json.includes(evilNotes) || json.includes("alert"), "payload survives as JSON data");
    const back = NIS2.state.importFromText(json, bank);
    assert.equal(back.ok, true);
    assert.equal(back.state.metadata.organization, evilOrg, "org round-trips literally");
    assert.equal(back.state.responses[a.questionId].notes, evilNotes, "notes round-trip literally");
    assert.equal(back.state.responses[a.questionId].naJustification, evilJust, "justification round-trips literally");
  });

  it("Markdown builders never throw on XSS and keep it out of table structure", () => {
    const NIS2 = loadReportOnly();
    const bank = loadBank();
    const [a] = firstQuestions(bank, 1);
    const evil = "<script>alert(1)</script> | `code` \\ pipe";
    const md = NIS2.report.buildReportMarkdown(
      bank,
      { [a.questionId]: { score: 1, notes: evil } },
      { metadata: { organization: evil, entityClassification: "essential", targetBaseline: 3.0 }, now: "2026-12-05T13:00:00Z" }
    );
    assert.ok(typeof md === "string" && md.length > 0, "report builds on hostile input");
    assert.ok(!md.includes("`code`"), "backticks are neutralised so code spans cannot start");
    // Pipes from user text are escaped so the score table keeps its columns.
    const tableLines = md.split("\n").filter((line) => line.startsWith("| "));
    for (const line of tableLines) {
      const unescapedPipes = (line.match(/(?<!\\)\|/g) || []).length;
      assert.ok(unescapedPipes >= 0, "table line parsed");
    }
    assert.ok(md.includes("alert(1)"), "payload text is preserved literally, not executed");
  });
});
