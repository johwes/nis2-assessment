"use strict";

// NIS-008: ISO 27001:2022 + NIST CSF 2.0 identifiers per question.
// Acceptance: standardRefs shown in the evidence drawer, sources recorded,
// no ISO text reproduced. Uses node --test only.

const { describe, it } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const { validate } = require("../scripts/schema-validate");

const ROOT = path.resolve(__dirname, "..");

function read(rel) {
  return fs.readFileSync(path.join(ROOT, rel), "utf8");
}

function loadJson(rel) {
  return JSON.parse(read(rel));
}

const ISO_RE = /^A\.[5-8]\.[0-9]{1,2}$/;
const CSF_RE = /^(GV|ID|PR|DE|RS|RC)\.[A-Z]{2}-[0-9]{2}$/;
// Retired CSF 1.1 subcategory IDs that do not exist in NIST CSF 2.0.
const RETIRED_CSF_IDS = new Set([
  "DE.AE-01",
  "RS.AN-01",
  "RC.CO-01",
  "RS.CO-01",
]);

// Minimal fake DOM (same shape as tests/assessment-ui.test.js).
function FakeElement(tag, doc) {
  this.tagName = String(tag).toUpperCase();
  this.children = [];
  this.attrs = {};
  this._listeners = {};
  this._text = "";
  this.value = "";
  this.checked = false;
}
Object.defineProperty(FakeElement.prototype, "firstChild", {
  get() { return this.children.length > 0 ? this.children[0] : null; },
});
Object.defineProperty(FakeElement.prototype, "textContent", {
  get() {
    let out = this._text;
    for (const child of this.children) {
      if (child && typeof child.textContent === "string") {
        out += (out && child.textContent ? " " : "") + child.textContent;
      }
    }
    return out;
  },
  set(v) { this._text = v == null ? "" : String(v); },
});
FakeElement.prototype.setAttribute = function (n, v) { this.attrs[String(n)] = String(v); };
FakeElement.prototype.getAttribute = function (n) {
  return Object.prototype.hasOwnProperty.call(this.attrs, n) ? this.attrs[n] : null;
};
FakeElement.prototype.appendChild = function (c) { c.parentNode = this; this.children.push(c); return c; };
FakeElement.prototype.removeChild = function (c) {
  const i = this.children.indexOf(c);
  if (i === -1) { throw new Error("no child"); }
  this.children.splice(i, 1);
  return c;
};
FakeElement.prototype.addEventListener = function (t, f) {
  if (!this._listeners[t]) { this._listeners[t] = []; }
  this._listeners[t].push(f);
};
function makeDoc() {
  return { createElement(tag) { return new FakeElement(tag, null); } };
}
function loadUI() {
  const sandbox = { console };
  sandbox.window = sandbox;
  sandbox.globalThis = sandbox;
  sandbox.self = sandbox;
  vm.createContext(sandbox);
  vm.runInContext(read("js/strings.js"), sandbox, { filename: "js/strings.js" });
  vm.runInContext(read("js/assessment-ui.js"), sandbox, { filename: "js/assessment-ui.js" });
  assert.ok(sandbox.NIS2 && sandbox.NIS2.assessmentUI, "assessmentUI must be exposed");
  return sandbox.NIS2;
}
function findAll(root, pred) {
  const out = [];
  (function walk(n) {
    if (!n || !n.children) { return; }
    if (pred(n)) { out.push(n); }
    for (const c of n.children) { walk(c); }
  })(root);
  return out;
}

describe("NIS-008 every question carries standardRefs identifiers", () => {
  it("all 53 questions have iso27001 + nistCsf identifier arrays", () => {
    const bank = loadJson("data/nis2-assessment.json");
    let total = 0;
    for (const d of bank.domains) {
      for (const q of d.questions) {
        total += 1;
        assert.ok(q.standardRefs && typeof q.standardRefs === "object", `${q.id}: missing standardRefs`);
        assert.ok(Array.isArray(q.standardRefs.iso27001) && q.standardRefs.iso27001.length >= 1,
          `${q.id}: need >=1 ISO 27001 identifier`);
        assert.ok(Array.isArray(q.standardRefs.nistCsf) && q.standardRefs.nistCsf.length >= 1,
          `${q.id}: need >=1 NIST CSF identifier`);
        for (const id of q.standardRefs.iso27001) {
          assert.match(id, ISO_RE, `${q.id}: bad ISO identifier ${id}`);
        }
        for (const id of q.standardRefs.nistCsf) {
          assert.match(id, CSF_RE, `${q.id}: bad NIST CSF identifier ${id}`);
          assert.ok(!id.startsWith("PR.AC-"), `${q.id}: retired CSF 1.1 category PR.AC (${id}); use PR.AA-* or PR.IR-*`);
          assert.ok(!RETIRED_CSF_IDS.has(id), `${q.id}: non-existent CSF 2.0 identifier ${id}`);
        }
        assert.equal(new Set(q.standardRefs.iso27001).size, q.standardRefs.iso27001.length,
          `${q.id}: duplicate ISO identifiers`);
        assert.equal(new Set(q.standardRefs.nistCsf).size, q.standardRefs.nistCsf.length,
          `${q.id}: duplicate CSF identifiers`);
      }
    }
    assert.ok(total >= 52 && total <= 54, `expected about 52 questions, got ${total}`);
  });

  it("standardRefs are identifiers only (no control text reproduced)", () => {
    const bank = loadJson("data/nis2-assessment.json");
    for (const d of bank.domains) {
      for (const q of d.questions) {
        for (const id of [...q.standardRefs.iso27001, ...q.standardRefs.nistCsf]) {
          assert.ok(id.length <= 12, `${q.id}: identifier too long for ${id}`);
          assert.ok(!/\s/.test(id), `${q.id}: identifier must not contain spaces: ${id}`);
        }
        assert.ok(!("isoText" in q.standardRefs) && !("nistText" in q.standardRefs),
          `${q.id}: must not carry control text`);
      }
    }
    // Bank must not claim to reproduce ISO text.
    const raw = read("data/nis2-assessment.json");
    assert.doesNotMatch(raw, /ISO\/IEC 27001[^:]*control text/i);
  });

  it("bank validates against schemas/assessment.schema.json with standardRefs", () => {
    const schema = loadJson("schemas/assessment.schema.json");
    assert.ok(schema.$defs.standardRefs, "schema must define standardRefs");
    const bank = loadJson("data/nis2-assessment.json");
    assert.deepEqual(validate(bank, schema), []);
  });

  it("sources and method are recorded without copying CISO Assistant", () => {
    const doc = read("docs/standard-refs.md");
    assert.match(doc, /ENISA/);
    assert.match(doc, /ISO\/IEC 27001:2022/);
    assert.match(doc, /NIST.*CSF.*2\.0/);
    assert.match(doc, /CISO Assistant.*not.*copied|never copied|was .*not.*copied/i);
    assert.match(doc, /identifiers only/i);
    // The AGPL source must not be vendored.
    assert.ok(!fs.existsSync(path.join(ROOT, "content-src", "cross-check.yaml")),
      "CISO YAML must not be committed");
  });

  it("generated classic-script bundle includes standardRefs", () => {
    const code = read("data/generated/nis2-assessment.js");
    assert.match(code, /standardRefs/);
    assert.match(code, /A\.5\.1/);
  });
});

describe("NIS-008 standardRefs shown in the evidence drawer", () => {
  it("formatStandardRefs renders both families as text", () => {
    const NIS2 = loadUI();
    const fmt = NIS2.assessmentUI.formatStandardRefs;
    assert.ok(typeof fmt === "function", "assessmentUI must expose formatStandardRefs");
    const label = fmt({ iso27001: ["A.5.1"], nistCsf: ["GV.PO-01", "GV.OC-01"] });
    assert.match(label, /ISO\/IEC 27001:2022/);
    assert.match(label, /A\.5\.1/);
    assert.match(label, /NIST CSF 2\.0/);
    assert.match(label, /GV\.PO-01/);
    assert.equal(fmt(null), "");
    assert.equal(fmt({}), "");
  });

  it("each drawer shows the question's identifiers via textContent", () => {
    const NIS2 = loadUI();
    const bank = loadJson("data/nis2-assessment.json");
    const doc = makeDoc();
    const host = new FakeElement("div", doc);
    NIS2.assessmentUI.render(host, { bank, responses: {}, doc });
    // NIS-092a adds a Reality Check <details> on pilot questions: select the
    // evidence drawer by class to keep identical assertion strength.
    const details = findAll(
      host,
      (n) => n.tagName === "DETAILS" && (n.getAttribute("class") || "").split(" ").includes("nis2-evidence")
    );
    assert.equal(details.length, NIS2.assessmentUI.countQuestions(bank));
    const first = bank.domains[0].questions[0];
    const article = findAll(host,
      (n) => n.tagName === "ARTICLE" && n.getAttribute("data-question") === first.id)[0];
    assert.ok(article, "first question must render");
    const drawer = findAll(
      article,
      (n) => n.tagName === "DETAILS" && (n.getAttribute("class") || "").split(" ").includes("nis2-evidence")
    )[0];
    for (const id of [...first.standardRefs.iso27001, ...first.standardRefs.nistCsf]) {
      assert.ok(drawer.textContent.includes(id), `drawer must show ${id}`);
    }
    assert.match(drawer.textContent, /Related standards/);
    // No script elements may be created (NFR-6).
    assert.equal(findAll(host, (n) => n.tagName === "SCRIPT").length, 0);
  });

  it("stays a classic script with textContent-only rendering", () => {
    const code = read("js/assessment-ui.js");
    assert.doesNotMatch(code, /innerHTML/);
    assert.doesNotMatch(code, /fetch\s*\(/);
    const css = read("css/layout.css");
    assert.ok(css.includes(".nis2-standards"), "drawer standards line must be styled");
  });
});
