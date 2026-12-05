"use strict";

// NIS-014: metadata form and entity classification, targets.
// Acceptance: FR-A3. Changing the classification updates the default target.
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

// --- Minimal fake DOM (mirrors tests/assessment-ui.test.js) ---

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

FakeElement.prototype.hasAttribute = function (name) {
  return Object.prototype.hasOwnProperty.call(this.attrs, name);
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
  host.setAttribute("id", "metadata-root");
  return host;
}

function fire(el, type, event) {
  const handlers = el._listeners[type] || [];
  for (const fn of handlers) {
    fn.call(el, event || {});
  }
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

function loadMetadata(extraGlobals) {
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
  vm.runInContext(read("js/metadata.js"), sandbox, { filename: "js/metadata.js" });
  assert.ok(sandbox.NIS2 && sandbox.NIS2.metadata, "metadata.js must expose NIS2.metadata");
  return sandbox.NIS2;
}

describe("NIS-014 hygiene (SPEC 2.5, NFR-6)", () => {
  it("stays a classic script with no fetch/innerHTML", () => {
    const code = read("js/metadata.js");
    assert.doesNotMatch(code, /^\s*import\s+/m, "no ES import syntax (SPEC 2.5)");
    assert.doesNotMatch(code, /^\s*export\s+(default|const|let|var|function|class|\{)/m, "no ES export syntax");
    assert.doesNotMatch(code, /fetch\s*\(/, "no fetch() for data");
    assert.doesNotMatch(code, /innerHTML/, "no innerHTML (NFR-6)");
    assert.ok(code.includes("textContent"), "must render with textContent");
  });

  it("exposes the metadata API", () => {
    const NIS2 = loadMetadata();
    for (const name of [
      "getDefaultTarget",
      "normalizeClassification",
      "normalizeTarget",
      "defaultMetadata",
      "normalizeMetadata",
      "effectiveTarget",
      "isCustomTarget",
      "render",
    ]) {
      assert.ok(NIS2.metadata[name] !== undefined, `metadata must expose ${name}`);
    }
  });

  it("index.html provides #metadata-root and loads metadata.js as a classic script", () => {
    const html = read("index.html");
    assert.ok(html.includes('id="metadata-root"'), "Tab 1 needs #metadata-root");
    assert.ok(html.includes('src="js/metadata.js"'), "must load js/metadata.js as a classic script");
    assert.doesNotMatch(html, /type\s*=\s*["']module["']/);
  });

  it("layout.css styles the metadata form and focus rings", () => {
    const css = read("css/layout.css");
    for (const cls of [".nis2-metadata", ".nis2-metadata-row", ".nis2-classification"]) {
      assert.ok(css.includes(cls), `layout.css must style ${cls}`);
    }
    assert.ok(css.includes(":focus-visible"), "metadata controls must show a focus ring");
  });
});

describe("NIS-014 pure logic (FR-A3)", () => {
  it("reads default targets from the bank (Important 2.5, Essential 3.0)", () => {
    const NIS2 = loadMetadata();
    const bank = loadJson("data/nis2-assessment.json");
    assert.equal(NIS2.metadata.getDefaultTarget(bank, "important"), 2.5);
    assert.equal(NIS2.metadata.getDefaultTarget(bank, "essential"), 3.0);
  });

  it("falls back to SPEC 6 constants when the bank is missing", () => {
    const NIS2 = loadMetadata();
    assert.equal(NIS2.metadata.getDefaultTarget(null, "important"), 2.5);
    assert.equal(NIS2.metadata.getDefaultTarget(null, "essential"), 3.0);
    assert.equal(NIS2.metadata.getDefaultTarget({}, "essential"), 3.0);
  });

  it("normalises unknown classifications to the default", () => {
    const NIS2 = loadMetadata();
    assert.equal(NIS2.metadata.normalizeClassification("Essential"), "essential");
    assert.equal(NIS2.metadata.normalizeClassification("IMPORTANT"), "important");
    assert.equal(NIS2.metadata.normalizeClassification("bogus"), "essential");
    assert.equal(NIS2.metadata.normalizeClassification(null), "essential");
  });

  it("defaultMetadata uses Essential / 3.0", () => {
    const NIS2 = loadMetadata();
    const bank = loadJson("data/nis2-assessment.json");
    const meta = NIS2.metadata.defaultMetadata(bank);
    assert.equal(meta.entityClassification, "essential");
    assert.equal(meta.targetBaseline, 3.0);
    assert.equal(meta.organization, "");
  });

  it("normalizeMetadata sanitises the export-contract shape", () => {
    const NIS2 = loadMetadata();
    const bank = loadJson("data/nis2-assessment.json");
    const clean = NIS2.metadata.normalizeMetadata(
      { organization: "Example AB", entityClassification: "important", targetBaseline: 2.5 },
      bank
    );
    assert.equal(clean.organization, "Example AB");
    assert.equal(clean.entityClassification, "important");
    assert.equal(clean.targetBaseline, 2.5);
    const fixed = NIS2.metadata.normalizeMetadata(
      { organization: 7, entityClassification: "bogus", targetBaseline: 99 },
      bank
    );
    assert.equal(fixed.organization, "");
    assert.equal(fixed.entityClassification, "essential");
    assert.equal(fixed.targetBaseline, 3.0);
  });

  it("effectiveTarget prefers the stored baseline, else the default", () => {
    const NIS2 = loadMetadata();
    const bank = loadJson("data/nis2-assessment.json");
    assert.equal(
      NIS2.metadata.effectiveTarget({ entityClassification: "important", targetBaseline: 2.0 }, bank),
      2.0
    );
    assert.equal(NIS2.metadata.effectiveTarget({ entityClassification: "important" }, bank), 2.5);
    assert.equal(NIS2.metadata.effectiveTarget(null, bank), 3.0);
  });

  it("isCustomTarget detects an overridden target", () => {
    const NIS2 = loadMetadata();
    const bank = loadJson("data/nis2-assessment.json");
    assert.equal(
      NIS2.metadata.isCustomTarget({ entityClassification: "essential", targetBaseline: 3.0 }, bank),
      false
    );
    assert.equal(
      NIS2.metadata.isCustomTarget({ entityClassification: "essential", targetBaseline: 2.0 }, bank),
      true
    );
  });
});

describe("NIS-014 FR-A3: metadata form", () => {
  it("renders organisation, classification and target controls with labels", () => {
    const NIS2 = loadMetadata();
    const bank = loadJson("data/nis2-assessment.json");
    const doc = makeDoc();
    const host = makeHost(doc);
    const meta = NIS2.metadata.render(host, { bank, metadata: {}, doc });
    assert.ok(meta, "render must return metadata");
    const org = findAll(host, (n) => n.tagName === "INPUT" && n.getAttribute("id") === "nis2-org")[0];
    assert.ok(org, "needs an organisation input");
    assert.equal(org.getAttribute("type"), "text");
    const labels = findAll(host, (n) => n.tagName === "LABEL");
    const orgLabels = labels.filter((l) => l.getAttribute("for") === "nis2-org");
    assert.equal(orgLabels.length, 1, "organisation input needs exactly one label");
    const radios = findAll(
      host,
      (n) => n.tagName === "INPUT" && n.getAttribute("type") === "radio"
    );
    assert.equal(radios.length, 2);
    const values = radios.map((r) => r.getAttribute("value")).sort();
    assert.deepEqual(values, ["essential", "important"]);
    const names = new Set(radios.map((r) => r.getAttribute("name")));
    assert.equal(names.size, 1, "one radio group for classification");
    const fieldsets = findAll(host, (n) => n.tagName === "FIELDSET");
    assert.ok(fieldsets.length >= 1, "classification needs a fieldset");
    assert.ok(fieldsets[0].textContent.includes("Entity classification"));
    const target = findAll(host, (n) => n.tagName === "INPUT" && n.getAttribute("id") === "nis2-target")[0];
    assert.ok(target, "needs a target input");
    assert.equal(target.getAttribute("type"), "number");
    assert.equal(target.getAttribute("min"), "0");
    assert.equal(target.getAttribute("max"), "4");
    const targetLabels = labels.filter((l) => l.getAttribute("for") === "nis2-target");
    assert.equal(targetLabels.length, 1, "target input needs exactly one label");
    const hint = findAll(host, (n) => n.getAttribute && n.getAttribute("id") === "nis2-target-hint")[0];
    assert.ok(hint, "needs a target hint");
    assert.match(hint.textContent, /Default for essential is 3/);
  });

  it("changing the classification updates the default target (FR-A3)", () => {
    const NIS2 = loadMetadata();
    const bank = loadJson("data/nis2-assessment.json");
    const doc = makeDoc();
    const host = makeHost(doc);
    const metadata = { organization: "", entityClassification: "essential", targetBaseline: 3.0 };
    const calls = [];
    NIS2.metadata.render(host, { bank, metadata, doc, onChange: (m) => calls.push(m.targetBaseline) });
    const radios = findAll(host, (n) => n.tagName === "INPUT" && n.getAttribute("type") === "radio");
    const important = radios.find((r) => r.getAttribute("value") === "important");
    fire(important, "change", {});
    assert.equal(metadata.entityClassification, "important");
    assert.equal(metadata.targetBaseline, 2.5);
    const target = findAll(host, (n) => n.tagName === "INPUT" && n.getAttribute("id") === "nis2-target")[0];
    assert.equal(target.getAttribute("value"), "2.5");
    const hint = findAll(host, (n) => n.getAttribute && n.getAttribute("id") === "nis2-target-hint")[0];
    assert.match(hint.textContent, /Default for important is 2\.5/);
    assert.ok(calls.length >= 1);
    assert.equal(calls[calls.length - 1], 2.5);
    // And back to Essential restores 3.0.
    const essential = radios.find((r) => r.getAttribute("value") === "essential");
    fire(essential, "change", {});
    assert.equal(metadata.targetBaseline, 3.0);
  });

  it("the user can override the target and reset to the default", () => {
    const NIS2 = loadMetadata();
    const bank = loadJson("data/nis2-assessment.json");
    const doc = makeDoc();
    const host = makeHost(doc);
    const metadata = { organization: "", entityClassification: "essential", targetBaseline: 3.0 };
    NIS2.metadata.render(host, { bank, metadata, doc });
    const target = findAll(host, (n) => n.tagName === "INPUT" && n.getAttribute("id") === "nis2-target")[0];
    target.value = "2.0";
    fire(target, "input", {});
    assert.equal(metadata.targetBaseline, 2.0);
    const hint = findAll(host, (n) => n.getAttribute && n.getAttribute("id") === "nis2-target-hint")[0];
    assert.match(hint.textContent, /Custom target 2/);
    const reset = findAll(host, (n) => n.tagName === "BUTTON" && n.getAttribute("id") === "nis2-target-reset")[0];
    assert.ok(reset, "needs a reset-to-default button");
    fire(reset, "click", {});
    assert.equal(metadata.targetBaseline, 3.0);
  });

  it("organisation edits update metadata and notify onChange", () => {
    const NIS2 = loadMetadata();
    const bank = loadJson("data/nis2-assessment.json");
    const doc = makeDoc();
    const host = makeHost(doc);
    const metadata = { organization: "", entityClassification: "essential", targetBaseline: 3.0 };
    const seen = [];
    NIS2.metadata.render(host, { bank, metadata, doc, onChange: (m) => seen.push(m.organization) });
    const org = findAll(host, (n) => n.tagName === "INPUT" && n.getAttribute("id") === "nis2-org")[0];
    org.value = "Example Energy Grid AB";
    fire(org, "input", {});
    assert.equal(metadata.organization, "Example Energy Grid AB");
    assert.equal(seen[seen.length - 1], "Example Energy Grid AB");
  });

  it("renders organisation markup as text, never as HTML", () => {
    const NIS2 = loadMetadata();
    const bank = loadJson("data/nis2-assessment.json");
    const doc = makeDoc();
    const host = makeHost(doc);
    // Hostile organisation text must appear as a value/text only.
    NIS2.metadata.render(host, {
      bank,
      metadata: { organization: '<script>alert("xss")</script>', entityClassification: "essential", targetBaseline: 3 },
      doc,
    });
    const org = findAll(host, (n) => n.tagName === "INPUT" && n.getAttribute("id") === "nis2-org")[0];
    assert.equal(org.getAttribute("value"), '<script>alert("xss")</script>');
    assert.equal(findAll(host, (n) => n.tagName === "SCRIPT").length, 0, "no script element may be created");
  });

  it("returns null when the host is missing", () => {
    const NIS2 = loadMetadata();
    assert.equal(NIS2.metadata.render(null, { doc: makeDoc() }), null);
  });
});
