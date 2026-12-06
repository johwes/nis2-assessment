"use strict";

// NIS-015: N/A with justification (FR-A6).
// Acceptance: N/A answers are excluded from scores and shown in the report.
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
  const doc = {
    createElement(tag) {
      return new FakeElement(tag, doc);
    },
  };
  return doc;
}

function makeHost(doc, id) {
  const host = new FakeElement("div", doc);
  host.setAttribute("id", id || "assessment-root");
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

function loadUI() {
  const sandbox = { console };
  sandbox.window = sandbox;
  sandbox.globalThis = sandbox;
  sandbox.self = sandbox;
  vm.createContext(sandbox);
  vm.runInContext(read("js/strings.js"), sandbox, { filename: "js/strings.js" });
  vm.runInContext(read("js/assessment-ui.js"), sandbox, { filename: "js/assessment-ui.js" });
  assert.ok(sandbox.NIS2 && sandbox.NIS2.assessmentUI, "assessment-ui.js must expose NIS2.assessmentUI");
  return sandbox.NIS2;
}

function loadReport() {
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

describe("NIS-015 hygiene (SPEC 2.5, NFR-6)", () => {
  it("assessment-ui stays a classic script with no fetch/innerHTML", () => {
    const code = read("js/assessment-ui.js");
    assert.doesNotMatch(code, /^\s*import\s+/m, "no ES import syntax (SPEC 2.5)");
    assert.doesNotMatch(code, /^\s*export\s+(default|const|let|var|function|class|\{)/m, "no ES export syntax");
    assert.doesNotMatch(code, /fetch\s*\(/, "no fetch() for data");
    assert.doesNotMatch(code, /innerHTML/, "no innerHTML (NFR-6)");
    assert.ok(code.includes("textContent"), "must render with textContent");
  });

  it("report stays a classic script with no fetch/innerHTML", () => {
    const code = read("js/report.js");
    assert.doesNotMatch(code, /^\s*import\s+/m, "no ES import syntax");
    assert.doesNotMatch(code, /^\s*export\s+(default|const|let|var|function|class|\{)/m, "no ES export syntax");
    assert.doesNotMatch(code, /fetch\s*\(/, "no fetch() for data");
    assert.doesNotMatch(code, /innerHTML/, "no innerHTML (NFR-6)");
  });

  it("layout.css styles the N/A controls and focus rings", () => {
    const css = read("css/layout.css");
    for (const cls of [".nis2-na", ".nis2-na-why", ".nis2-na-hint", ".nis2-question.is-na"]) {
      assert.ok(css.includes(cls), `layout.css must style ${cls}`);
    }
    assert.ok(css.includes(":focus-visible"), "N/A controls must show a focus ring");
  });
});

describe("NIS-015 pure model (FR-A6, SPEC 3.2)", () => {
  it("normalizeResponse accepts the export-contract N/A shape", () => {
    const NIS2 = loadUI();
    const norm = NIS2.assessmentUI.normalizeResponse;
    const eq = (actual, expected) => assert.equal(JSON.stringify(actual), JSON.stringify(expected));
    eq(norm(null), { score: null, notes: "", na: false, naJustification: "", unknown: false });
    eq(norm({ score: 2, notes: "n" }), { score: 2, notes: "n", na: false, naJustification: "", unknown: false });
    eq(norm({ score: 1, notes: "", na: true, naJustification: "cloud-only" }), {
      score: 1,
      notes: "",
      na: true,
      naJustification: "cloud-only",
      unknown: false,
    });
    eq(norm({ score: null, notes: "", na: true, naJustification: "" }), {
      score: null,
      notes: "",
      na: true,
      naJustification: "",
      unknown: false,
    });
    // Bare numbers and legacy shapes default to applicable.
    eq(norm(3), { score: 3, notes: "", na: false, naJustification: "", unknown: false });
    // Non-boolean na never counts as N/A; non-string justification is dropped.
    eq(norm({ score: 2, notes: "", na: "yes", naJustification: 7 }), {
      score: 2,
      notes: "",
      na: false,
      naJustification: "",
      unknown: false,
    });
    eq(norm({ score: null, unknown: true }), { score: null, notes: "", na: false, naJustification: "", unknown: true });
  });

  it("isNotApplicable / isApplicable mark the scoring exclusion", () => {
    const NIS2 = loadUI();
    assert.equal(NIS2.assessmentUI.isNotApplicable({ score: 1, na: true, naJustification: "x" }), true);
    assert.equal(NIS2.assessmentUI.isNotApplicable({ score: 1, na: false }), false);
    assert.equal(NIS2.assessmentUI.isNotApplicable(null), false);
    assert.equal(NIS2.assessmentUI.isApplicable({ score: 1, na: true }), false);
    assert.equal(NIS2.assessmentUI.isApplicable({ score: 1 }), true);
    // N/A with a preserved score is still inapplicable: consumers must ignore it.
    assert.equal(NIS2.assessmentUI.isApplicable({ score: 4, na: true, naJustification: "y" }), false);
  });

  it("hasNaJustification detects the required justification", () => {
    const NIS2 = loadUI();
    assert.equal(NIS2.assessmentUI.hasNaJustification({ na: true, naJustification: "  " }), false);
    assert.equal(NIS2.assessmentUI.hasNaJustification({ na: true, naJustification: "no DC" }), true);
  });

  it("N/A entries are excluded from the applicable set used for scoring", () => {
    const NIS2 = loadUI();
    const bank = loadJson("data/nis2-assessment.json");
    const qids = [bank.domains[0].questions[0].id, bank.domains[0].questions[1].id];
    const responses = {
      [qids[0]]: { score: 4, notes: "", na: true, naJustification: "outsourced" },
      [qids[1]]: { score: 2, notes: "", na: false, naJustification: "" },
    };
    const applicable = qids.filter((id) => NIS2.assessmentUI.isApplicable(responses[id]));
    assert.deepEqual(applicable, [qids[1]]);
  });
});

describe("NIS-015 FR-A6: N/A checkbox with justification", () => {
  it("each question renders an N/A checkbox and a labelled justification field", () => {
    const NIS2 = loadUI();
    const bank = loadJson("data/nis2-assessment.json");
    const doc = makeDoc();
    const host = makeHost(doc);
    NIS2.assessmentUI.render(host, { bank, responses: {}, doc });
    // NIS-090 adds one Don't-know checkbox per question alongside the N/A
    // checkbox; count only the N/A boxes here (ids nis2-na-<qid>).
    const boxes = findAll(host, (n) => n.tagName === "INPUT" && n.getAttribute("type") === "checkbox" && ((n.getAttribute("id") || "").startsWith("nis2-na-")));
    assert.equal(boxes.length, NIS2.assessmentUI.countQuestions(bank));
    const whys = findAll(host, (n) => n.tagName === "TEXTAREA" && (n.getAttribute("id") || "").startsWith("nis2-na-why-"));
    assert.equal(whys.length, NIS2.assessmentUI.countQuestions(bank));
    const labels = findAll(host, (n) => n.tagName === "LABEL");
    for (const box of boxes) {
      const id = box.getAttribute("id");
      assert.ok(id && id.startsWith("nis2-na-"), "checkbox needs an nis2-na- id");
      const owners = labels.filter((l) => l.getAttribute("for") === id);
      assert.equal(owners.length, 1, `checkbox ${id} needs exactly one label`);
    }
    for (const why of whys) {
      const id = why.getAttribute("id");
      const owners = labels.filter((l) => l.getAttribute("for") === id);
      assert.equal(owners.length, 1, `justification ${id} needs exactly one label`);
    }
    assert.ok(host.textContent.includes("Not applicable"), "N/A toggle must be labelled");
    assert.ok(host.textContent.includes("Justification"), "justification must be labelled");
  });

  it("checking N/A marks the question, disables radios and notifies with the export shape", () => {
    const NIS2 = loadUI();
    const bank = loadJson("data/nis2-assessment.json");
    const qid = bank.domains[0].questions[0].id;
    const doc = makeDoc();
    const host = makeHost(doc);
    const responses = {};
    const calls = [];
    NIS2.assessmentUI.render(host, { bank, responses, doc, onAnswer: (id, e) => calls.push([id, e]) });
    const article = findAll(host, (n) => n.tagName === "ARTICLE" && n.getAttribute("data-question") === qid)[0];
    // NIS-092b: every question also renders 4 Reality Check checkboxes, so
    // select the N/A box by its stable id instead of first-checkbox index.
    const box = findAll(article, (n) => n.tagName === "INPUT" && n.getAttribute("id") === `nis2-na-${qid}`)[0];
    box.checked = true;
    fire(box, "change", {});
    assert.equal(responses[qid].na, true);
    assert.equal(calls.length, 1);
    assert.equal(calls[0][0], qid);
    assert.equal(calls[0][1].na, true);
    assert.equal(typeof calls[0][1].naJustification, "string");
    // Radios are disabled while N/A is checked.
    const radios = findAll(article, (n) => n.tagName === "INPUT" && n.getAttribute("type") === "radio");
    assert.equal(radios.length, 5);
    for (const r of radios) {
      assert.equal(r.getAttribute("disabled"), "disabled", "radio must be disabled while N/A");
    }
    assert.match(article.getAttribute("class"), /is-na/);
    assert.match(article.textContent, /Not applicable/);
    assert.match(article.textContent, /justification/i);
  });

  it("N/A keeps the score but reports it as excluded; unchecking restores scoring", () => {
    const NIS2 = loadUI();
    const bank = loadJson("data/nis2-assessment.json");
    const qid = bank.domains[0].questions[0].id;
    const doc = makeDoc();
    const host = makeHost(doc);
    const responses = { [qid]: { score: 3, notes: "", na: false, naJustification: "" } };
    NIS2.assessmentUI.render(host, { bank, responses, doc });
    const article = findAll(host, (n) => n.tagName === "ARTICLE" && n.getAttribute("data-question") === qid)[0];
    // NIS-092b: select the N/A box by id (Reality Check checkboxes share the article).
    const box = findAll(article, (n) => n.tagName === "INPUT" && n.getAttribute("id") === `nis2-na-${qid}`)[0];
    box.checked = true;
    fire(box, "change", {});
    assert.equal(responses[qid].score, 3, "score is preserved while N/A");
    assert.equal(NIS2.assessmentUI.isApplicable(responses[qid]), false, "N/A is excluded from scoring");
    box.checked = false;
    fire(box, "change", {});
    assert.equal(responses[qid].na, false);
    assert.equal(responses[qid].score, 3, "unchecking restores the score");
    assert.equal(NIS2.assessmentUI.isApplicable(responses[qid]), true);
    const radios = findAll(article, (n) => n.tagName === "INPUT" && n.getAttribute("type") === "radio");
    for (const r of radios) {
      assert.equal(r.getAttribute("disabled"), null, "radios re-enable after unchecking N/A");
    }
  });

  it("justification round-trips and prompts when empty", () => {
    const NIS2 = loadUI();
    const bank = loadJson("data/nis2-assessment.json");
    const qid = bank.domains[0].questions[0].id;
    const doc = makeDoc();
    const host = makeHost(doc);
    const responses = { [qid]: { score: null, notes: "", na: true, naJustification: "" } };
    const calls = [];
    NIS2.assessmentUI.render(host, { bank, responses, doc, onAnswer: (id, e) => calls.push([id, e]) });
    const article = findAll(host, (n) => n.tagName === "ARTICLE" && n.getAttribute("data-question") === qid)[0];
    assert.match(article.textContent, /Add a justification/);
    const why = findAll(article, (n) => n.tagName === "TEXTAREA" && n.getAttribute("id") === `nis2-na-why-${qid}`)[0];
    assert.equal(why.value, "");
    why.value = "No on-prem data centre";
    fire(why, "input", {});
    assert.equal(responses[qid].naJustification, "No on-prem data centre");
    assert.equal(calls[calls.length - 1][1].naJustification, "No on-prem data centre");
    assert.match(article.textContent, /Excluded from scores/);
  });

  it("pre-marked N/A renders disabled radios with its justification", () => {
    const NIS2 = loadUI();
    const bank = loadJson("data/nis2-assessment.json");
    const qid = bank.domains[0].questions[1].id;
    const doc = makeDoc();
    const host = makeHost(doc);
    NIS2.assessmentUI.render(host, {
      bank,
      responses: { [qid]: { score: 2, notes: "", na: true, naJustification: "SaaS only" } },
      doc,
    });
    const article = findAll(host, (n) => n.tagName === "ARTICLE" && n.getAttribute("data-question") === qid)[0];
    assert.match(article.getAttribute("class"), /is-na/);
    // NIS-092b: select the N/A box by id (Reality Check checkboxes share the article).
    const box = findAll(article, (n) => n.tagName === "INPUT" && n.getAttribute("id") === `nis2-na-${qid}`)[0];
    assert.equal(box.getAttribute("checked"), "checked");
    const why = findAll(article, (n) => n.tagName === "TEXTAREA" && n.getAttribute("id") === `nis2-na-why-${qid}`)[0];
    assert.equal(why.value, "SaaS only");
    const radios = findAll(article, (n) => n.tagName === "INPUT" && n.getAttribute("type") === "radio");
    for (const r of radios) {
      assert.equal(r.getAttribute("disabled"), "disabled");
    }
  });

  it("renders N/A justification markup as text, never as HTML", () => {
    const NIS2 = loadUI();
    const bank = loadJson("data/nis2-assessment.json");
    const qid = bank.domains[0].questions[0].id;
    const doc = makeDoc();
    const host = makeHost(doc);
    NIS2.assessmentUI.render(host, {
      bank,
      responses: { [qid]: { score: null, notes: "", na: true, naJustification: '<script>alert("xss")</script>' } },
      doc,
    });
    const article = findAll(host, (n) => n.tagName === "ARTICLE" && n.getAttribute("data-question") === qid)[0];
    assert.ok(article.textContent.includes('<script>alert("xss")</script>'));
    assert.equal(findAll(host, (n) => n.tagName === "SCRIPT").length, 0, "no script element may be created");
  });
});

describe("NIS-015 report: N/A shown in the report (FR-A6)", () => {
  it("listNotApplicable returns bank order with justifications", () => {
    const NIS2 = loadReport();
    const bank = loadJson("data/nis2-assessment.json");
    const q1 = bank.domains[0].questions[0].id;
    const q2 = bank.domains[1].questions[0].id;
    const list = NIS2.report.listNotApplicable(bank, {
      [q1]: { score: 1, na: true, naJustification: "reason one" },
      [q2]: { score: 2, na: false, naJustification: "" },
    });
    assert.equal(list.length, 1);
    assert.equal(list[0].questionId, q1);
    assert.equal(list[0].justification, "reason one");
    assert.ok(list[0].prompt.length > 0);
    assert.equal(NIS2.report.countNotApplicable(bank, { [q1]: { na: true } }), 1);
    // vm-context arrays fail strict prototype checks, so compare via JSON.
    assert.equal(JSON.stringify(NIS2.report.listNotApplicable(null, {})), "[]");
  });

  it("toMarkdown lists N/A with justifications and keeps the attribution", () => {
    const NIS2 = loadReport();
    const bank = loadJson("data/nis2-assessment.json");
    const q1 = bank.domains[0].questions[0].id;
    const md = NIS2.report.toMarkdown(bank, {
      [q1]: { score: null, notes: "", na: true, naJustification: "No data centre" },
    });
    assert.match(md, /Not applicable/);
    assert.ok(md.includes(q1), "report must cite the question id");
    assert.ok(md.includes("No data centre"), "report must show the justification");
    assert.match(md, /ENISA/);
    assert.match(md, /CC BY 4\.0/);
    // Empty justification is shown explicitly, never dropped silently.
    const mdEmpty = NIS2.report.toMarkdown(bank, { [q1]: { na: true, naJustification: "  " } });
    assert.match(mdEmpty, /no justification given/);
    // Attribution-only fallback is preserved for callers without a bank.
    assert.match(NIS2.report.toMarkdown(), /Attribution/);
  });
});
