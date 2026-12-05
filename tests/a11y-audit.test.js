"use strict";

// NIS-081: accessibility audit (WCAG 2.2 AA, axe-structural + manual pass).
// The vendored audit in scripts/a11y-audit.js is dependency-free (offline,
// zero-deps per SPEC 2.5/NFR-1) and asserts the same structure axe would:
// names, roles, labels, captions, focus styles, contrast and target size.
// This suite unit-tests the audit helpers and asserts the shipped app has
// zero critical findings. The manual keyboard pass is recorded in
// docs/accessibility-audit.md.

const { describe, it } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const ROOT = path.resolve(__dirname, "..");
const audit = require("../scripts/a11y-audit.js");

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

function loadAssessmentUi() {
  const sandbox = { console };
  sandbox.window = sandbox;
  sandbox.globalThis = sandbox;
  sandbox.self = sandbox;
  vm.createContext(sandbox);
  vm.runInContext(read("js/strings.js"), sandbox, { filename: "js/strings.js" });
  vm.runInContext(read("js/scoring.js"), sandbox, { filename: "js/scoring.js" });
  sandbox.NIS2_ASSESSMENT = loadJson("data/nis2-assessment.json");
  vm.runInContext(read("js/assessment-ui.js"), sandbox, { filename: "js/assessment-ui.js" });
  assert.ok(sandbox.NIS2 && sandbox.NIS2.assessmentUI, "assessment-ui.js must expose NIS2.assessmentUI");
  return sandbox.NIS2;
}

function loadMetadata() {
  const sandbox = { console };
  sandbox.window = sandbox;
  sandbox.globalThis = sandbox;
  sandbox.self = sandbox;
  vm.createContext(sandbox);
  vm.runInContext(read("js/metadata.js"), sandbox, { filename: "js/metadata.js" });
  assert.ok(sandbox.NIS2 && sandbox.NIS2.metadata, "metadata.js must expose NIS2.metadata");
  return sandbox.NIS2;
}

describe("NIS-081 audit helpers: contrast math (WCAG 1.4.3)", () => {
  it("computes the black-on-white maximum", () => {
    assert.equal(audit.contrastRatio("#000000", "#ffffff").toFixed(2), "21.00");
    assert.equal(audit.contrastRatio("#ffffff", "#ffffff").toFixed(2), "1.00");
  });

  it("parses 3-digit and 6-digit hex", () => {
    assert.deepEqual(audit.hexToRgb("#fff"), { r: 255, g: 255, b: 255 });
    assert.deepEqual(audit.hexToRgb("#1a1a1a"), { r: 26, g: 26, b: 26 });
    assert.equal(audit.hexToRgb("not-a-colour"), null);
    assert.equal(audit.contrastRatio("#zzz", "#ffffff"), null);
  });

  it("passes the shipped text pairs at AA (>= 4.5:1)", () => {
    const vars = audit.parseCssVars(read("css/tokens.css"));
    const failures = audit.checkContrast(vars);
    assert.deepEqual(failures, [], `contrast failures: ${failures.join("; ")}`);
  });

  it("flags a low-contrast pair", () => {
    const failures = audit.checkContrast({
      "--nis2-fg": "#777777",
      "--nis2-bg": "#ffffff",
      "--nis2-muted": "#aaaaaa",
      "--nis2-surface": "#ffffff",
      "--nis2-accent": "#aaaaaa",
      "--nis2-accent-dark": "#aaaaaa",
      "--nis2-accent-soft": "#ffffff",
      "--nis2-accent-contrast": "#ffffff",
    });
    assert.ok(failures.length > 0, "low-contrast tokens must be flagged");
    assert.match(failures[0], /WCAG 1\.4\.3/);
  });
});

describe("NIS-081 audit helpers: static HTML/CSS/JS rules", () => {
  it("flags a missing lang, title and skip link", () => {
    const result = audit.checkIndexHtml("<html><head></head><body></body></html>");
    assert.ok(result.critical.some((m) => m.includes("lang")), "lang is required");
    assert.ok(result.critical.some((m) => m.includes("<title>")), "title is required");
    assert.ok(result.critical.some((m) => m.includes("skip link")), "skip link is required");
  });

  it("flags duplicate ids (WCAG 4.1.1)", () => {
    const result = audit.checkIndexHtml(
      '<html lang="en"><head><title>T</title></head><body>' +
        '<a class="skip-link" href="#main">Skip</a><main id="main">' +
        '<div role="tablist" aria-label="X">' +
        '<button role="tab" aria-controls="a">1</button>' +
        '<button role="tab" aria-controls="b">2</button>' +
        '<button role="tab" aria-controls="c">3</button></div>' +
        '<h1>H</h1><span id="dup"></span><span id="dup"></span>' +
        "</main></body></html>"
    );
    assert.ok(result.critical.some((m) => m.includes('duplicate id="dup"')));
  });

  it("flags progress bars without an accessible name", () => {
    const sources = { assessmentUi: "syncProgressBar(bar, a, t); // no label ref" };
    const result = audit.checkJs(sources);
    assert.ok(result.critical.some((m) => m.includes("aria-labelledby")));
  });

  it("flags a misleading required organisation input", () => {
    const result = audit.checkJs({
      metadata: 'orgInput.setAttribute("required", "required");',
    });
    assert.ok(result.critical.some((m) => m.includes("required")));
  });
});

describe("NIS-081 shipped app: zero critical findings", () => {
  it("index.html meets the static tab/heading/id rules", () => {
    const result = audit.checkIndexHtml(read("index.html"));
    assert.deepEqual(result.critical, [], `index.html critical: ${result.critical.join("; ")}`);
  });

  it("CSS meets contrast, focus, reduced-motion and target-size rules", () => {
    const result = audit.checkCss(read("css/layout.css"), read("css/tokens.css"));
    assert.deepEqual(result.critical, [], `css critical: ${result.critical.join("; ")}`);
  });

  it("runtime sources meet naming, labelling and live-region rules", () => {
    const sources = {
      app: read("js/app.js"),
      assessmentUi: read("js/assessment-ui.js"),
      metadata: read("js/metadata.js"),
      radar: read("js/radar.js"),
      overview: read("js/overview.js"),
      redhatMapper: read("js/redhat-mapper.js"),
      state: read("js/state.js"),
      report: read("js/report.js"),
    };
    const result = audit.checkJs(sources);
    assert.deepEqual(result.critical, [], `js critical: ${result.critical.join("; ")}`);
  });

  it("auditAll() reports zero critical findings for the repo", () => {
    const result = audit.auditAll(ROOT);
    assert.deepEqual(result.critical, [], `audit critical: ${result.critical.join("; ")}`);
  });
});

describe("NIS-081 rendered output: accessible names survive render", () => {
  it("progress bars reference their visible label", () => {
    const NIS2 = loadAssessmentUi();
    const bank = loadJson("data/nis2-assessment.json");
    const doc = makeDoc();
    const host = new FakeElement("div", doc);
    NIS2.assessmentUI.render(host, { bank, responses: {}, doc });
    const bars = findAll(host, (n) => n.tagName === "PROGRESS");
    assert.ok(bars.length >= 14, `expected overall + 13 chapter bars, found ${bars.length}`);
    for (const bar of bars) {
      const labelledby = bar.getAttribute("aria-labelledby");
      assert.ok(labelledby, "each <progress> needs aria-labelledby");
      const targets = findAll(host, (n) => n.getAttribute && n.getAttribute("id") === labelledby);
      assert.equal(targets.length, 1, `aria-labelledby target #${labelledby} must exist exactly once`);
    }
  });

  it("organisation input has a label and no misleading required state", () => {
    const NIS2 = loadMetadata();
    const bank = loadJson("data/nis2-assessment.json");
    const doc = makeDoc();
    const host = new FakeElement("div", doc);
    NIS2.metadata.render(host, { bank, metadata: {}, doc });
    const org = findAll(host, (n) => n.tagName === "INPUT" && n.getAttribute("id") === "nis2-org")[0];
    assert.ok(org, "organisation input must exist");
    assert.equal(org.getAttribute("required"), null, "empty org is valid, so required must be absent");
    const labels = findAll(host, (n) => n.tagName === "LABEL");
    assert.equal(
      labels.filter((l) => l.getAttribute("for") === "nis2-org").length,
      1,
      "organisation input needs exactly one label"
    );
  });

  it("manual keyboard pass is recorded", () => {
    const doc = read("docs/accessibility-audit.md");
    assert.match(doc, /NIS-081/, "audit note must name the task");
    assert.match(doc, /keyboard/i, "audit note must record the keyboard pass");
    assert.match(doc, /2026-12-05/, "audit note must carry the audit date");
    assert.match(doc, /no critical/i, "audit note must state the outcome");
  });
});
