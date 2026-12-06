"use strict";

// NIS-013: Question renderer — 0-4 selector, rubric text, notes, evidence drawer.
// Acceptance: FR-A1 + FR-A2, built with textContent only (NFR-6).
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

// --- Minimal fake DOM (enough for assessment-ui.js) ---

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

function makeHost(doc) {
  const host = new FakeElement("div", doc);
  host.setAttribute("id", "assessment-root");
  return host;
}

function fire(el, type, event) {
  const handlers = el._listeners[type] || [];
  for (const fn of handlers) {
    fn.call(el, event || {});
  }
}

// Walk the fake tree.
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

function loadUI(extraGlobals) {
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
  vm.runInContext(read("js/strings.js"), sandbox, { filename: "js/strings.js" });
  vm.runInContext(read("js/assessment-ui.js"), sandbox, { filename: "js/assessment-ui.js" });
  assert.ok(sandbox.NIS2 && sandbox.NIS2.assessmentUI, "assessment-ui.js must expose NIS2.assessmentUI");
  return sandbox.NIS2;
}

describe("NIS-013 renderer hygiene (SPEC 2.5, NFR-6)", () => {
  it("stays a classic script with no fetch/innerHTML", () => {
    const code = read("js/assessment-ui.js");
    assert.doesNotMatch(code, /^\s*import\s+/m, "no ES import syntax (SPEC 2.5)");
    assert.doesNotMatch(code, /^\s*export\s+(default|const|let|var|function|class|\{)/m, "no ES export syntax");
    assert.doesNotMatch(code, /fetch\s*\(/, "no fetch() for data");
    assert.doesNotMatch(code, /innerHTML/, "no innerHTML (NFR-6)");
    assert.ok(code.includes("textContent"), "must render with textContent");
  });

  it("exposes the renderer API", () => {
    const NIS2 = loadUI();
    for (const name of [
      "render",
      "buildQuestion",
      "buildDomain",
      "getBank",
      "maturityLabel",
      "rubricText",
      "normalizeResponse",
      "countQuestions",
      "evidenceSourceLabel",
    ]) {
      assert.ok(NIS2.assessmentUI[name] !== undefined, `assessmentUI must expose ${name}`);
    }
  });

  it("index.html still provides #assessment-root for Tab 1", () => {
    const html = read("index.html");
    assert.ok(html.includes('id="assessment-root"'), "Tab 1 needs #assessment-root");
    assert.ok(html.includes('src="js/assessment-ui.js"'), "must load assessment-ui.js as a classic script");
  });

  it("layout.css styles questions, options, notes and the evidence drawer", () => {
    const css = read("css/layout.css");
    for (const cls of [".nis2-question", ".nis2-options", ".nis2-option", ".nis2-notes", ".nis2-evidence"]) {
      assert.ok(css.includes(cls), `layout.css must style ${cls}`);
    }
    assert.ok(css.includes(":focus-visible"), "renderer controls must show a focus ring");
  });
});

describe("NIS-013 pure helpers", () => {
  it("normalizeResponse accepts export-contract entries", () => {
    const NIS2 = loadUI();
    const norm = NIS2.assessmentUI.normalizeResponse;
    // Note: objects come from a vm context (different Object prototype), so
    // compare via JSON rather than assert.deepEqual (strict prototype check).
    const eq = (actual, expected) => assert.equal(JSON.stringify(actual), JSON.stringify(expected));
    // NIS-015: normalised shape carries the FR-A6 N/A fields (SPEC 3.2).
    // NIS-090: normalised shape also carries unknown (Don't know), false
    // unless explicitly marked with no score and not N/A.
    eq(norm(null), { score: null, notes: "", na: false, naJustification: "", unknown: false });
    eq(norm(undefined), { score: null, notes: "", na: false, naJustification: "", unknown: false });
    eq(norm({}), { score: null, notes: "", na: false, naJustification: "", unknown: false });
    eq(norm({ score: 3, notes: "hi" }), { score: 3, notes: "hi", na: false, naJustification: "", unknown: false });
    eq(norm({ score: 0, notes: "" }), { score: 0, notes: "", na: false, naJustification: "", unknown: false });
    eq(norm(2), { score: 2, notes: "", na: false, naJustification: "", unknown: false });
    eq(norm({ score: 9, notes: "x" }), { score: null, notes: "x", na: false, naJustification: "", unknown: false });
    eq(norm({ score: 2.5, notes: "" }), { score: null, notes: "", na: false, naJustification: "", unknown: false });
    eq(norm({ score: "3", notes: 7 }), { score: null, notes: "", na: false, naJustification: "", unknown: false });
    eq(norm({ score: 1, notes: "", na: true, naJustification: "out of scope" }), {
      score: 1,
      notes: "",
      na: true,
      naJustification: "out of scope",
      unknown: false,
    });
    eq(norm({ score: null, unknown: true }), { score: null, notes: "", na: false, naJustification: "", unknown: true });
  });

  it("maturityLabel and rubricText read the bank", () => {
    const NIS2 = loadUI();
    const bank = loadJson("data/nis2-assessment.json");
    assert.equal(NIS2.assessmentUI.maturityLabel(bank, 0), "Non-Existent");
    assert.equal(NIS2.assessmentUI.maturityLabel(bank, 4), "Optimised");
    assert.equal(NIS2.assessmentUI.maturityLabel(bank, 9), "");
    const q = bank.domains[0].questions[0];
    assert.ok(NIS2.assessmentUI.rubricText(q, 0).length > 10, "rubric 0 must be substantive");
    assert.ok(NIS2.assessmentUI.rubricText(q, 4).length > 10, "rubric 4 must be substantive");
    assert.equal(NIS2.assessmentUI.rubricText(q, 9), "");
  });

  it("countQuestions matches the bank total", () => {
    const NIS2 = loadUI();
    const bank = loadJson("data/nis2-assessment.json");
    const total = bank.domains.reduce((n, d) => n + d.questions.length, 0);
    assert.equal(NIS2.assessmentUI.countQuestions(bank), total);
    assert.ok(total >= 52 && total <= 54, `expected about 52 questions, got ${total}`);
  });

  it("evidenceSourceLabel carries the ENISA attribution", () => {
    const NIS2 = loadUI();
    const label = NIS2.assessmentUI.evidenceSourceLabel("Annex 5.1");
    assert.match(label, /ENISA/);
    assert.match(label, /Annex 5\.1/);
    assert.match(label, /CC BY 4\.0/);
  });

  it("returns null when the bank is missing", () => {
    const NIS2 = loadUI();
    const doc = makeDoc();
    const host = makeHost(doc);
    assert.equal(NIS2.assessmentUI.render(host, { bank: null, doc }), null);
    assert.equal(NIS2.assessmentUI.render(null, { doc }), null);
  });
});

describe("NIS-013 FR-A1: render all domains with a 0-4 rubric selector", () => {
  it("renders every domain and question from the bank", () => {
    const NIS2 = loadUI();
    const bank = loadJson("data/nis2-assessment.json");
    const doc = makeDoc();
    const host = makeHost(doc);
    const result = NIS2.assessmentUI.render(host, { bank, responses: {}, doc });
    assert.ok(result, "render must return counts");
    assert.equal(result.domains, 13);
    assert.equal(result.questions, bank.domains.reduce((n, d) => n + d.questions.length, 0));
    const articles = findAll(host, (n) => n.tagName === "ARTICLE" && (n.getAttribute("class") || "").includes("nis2-question"));
    assert.equal(articles.length, result.questions);
    const sections = findAll(host, (n) => n.tagName === "SECTION" && (n.getAttribute("class") || "").includes("nis2-domain"));
    assert.equal(sections.length, 13);
  });

  it("reads window.NIS2_ASSESSMENT when no bank is passed", () => {
    const bank = loadJson("data/nis2-assessment.json");
    const NIS2 = loadUI({ NIS2_ASSESSMENT: bank });
    const doc = makeDoc();
    const host = makeHost(doc);
    const result = NIS2.assessmentUI.render(host, { responses: {}, doc });
    assert.ok(result, "render must fall back to the global bank");
    assert.equal(result.domains, 13);
  });

  it("each question has a labelled radiogroup with 5 rubric options", () => {
    const NIS2 = loadUI();
    const bank = loadJson("data/nis2-assessment.json");
    const doc = makeDoc();
    const host = makeHost(doc);
    NIS2.assessmentUI.render(host, { bank, responses: {}, doc });
    const first = bank.domains[0].questions[0];
    const articles = findAll(host, (n) => n.tagName === "ARTICLE" && n.getAttribute("data-question") === first.id);
    assert.equal(articles.length, 1);
    const article = articles[0];
    const fieldsets = findAll(article, (n) => n.tagName === "FIELDSET");
    assert.equal(fieldsets.length, 1);
    const legends = findAll(article, (n) => n.tagName === "LEGEND");
    assert.equal(legends.length, 1);
    assert.ok(legends[0].textContent.includes(first.prompt.slice(0, 40)), "legend must hold the prompt");
    const radios = findAll(article, (n) => n.tagName === "INPUT" && n.getAttribute("type") === "radio");
    assert.equal(radios.length, 5);
    assert.deepEqual(
      radios.map((r) => r.getAttribute("value")),
      ["0", "1", "2", "3", "4"]
    );
    const names = new Set(radios.map((r) => r.getAttribute("name")));
    assert.equal(names.size, 1, "one radio group per question");
    // Each option shows its rubric text (FR-A1).
    for (let level = 0; level <= 4; level++) {
      const expected = first.rubric[String(level)].slice(0, 30);
      assert.ok(article.textContent.includes(expected), `option ${level} must show its rubric text`);
    }
    // Radio groups differ between questions.
    const allRadios = findAll(host, (n) => n.tagName === "INPUT" && n.getAttribute("type") === "radio");
    const allNames = new Set(allRadios.map((r) => r.getAttribute("name")));
    assert.equal(allNames.size, NIS2.assessmentUI.countQuestions(bank));
  });

  it("preselects scores from responses and leaves the rest unanswered", () => {
    const NIS2 = loadUI();
    const bank = loadJson("data/nis2-assessment.json");
    const q1 = bank.domains[0].questions[0].id;
    const doc = makeDoc();
    const host = makeHost(doc);
    NIS2.assessmentUI.render(host, { bank, responses: { [q1]: { score: 3, notes: "" } }, doc });
    const articles = findAll(host, (n) => n.tagName === "ARTICLE" && n.getAttribute("data-question") === q1);
    const radios = findAll(articles[0], (n) => n.tagName === "INPUT" && n.getAttribute("type") === "radio");
    const checked = radios.filter((r) => r.getAttribute("checked") === "checked" || r.checked === true);
    assert.equal(checked.length, 1);
    assert.equal(checked[0].getAttribute("value"), "3");
    // An untouched question has no checked radio and an unanswered hint.
    const q2 = bank.domains[0].questions[1].id;
    const other = findAll(host, (n) => n.tagName === "ARTICLE" && n.getAttribute("data-question") === q2)[0];
    const otherChecked = findAll(other, (n) => n.tagName === "INPUT").filter(
      (r) => r.getAttribute("checked") === "checked" || r.checked === true
    );
    assert.equal(otherChecked.length, 0);
    assert.match(other.textContent, /No answer yet/);
  });

  it("changing a radio updates responses and notifies onAnswer", () => {
    const NIS2 = loadUI();
    const bank = loadJson("data/nis2-assessment.json");
    const doc = makeDoc();
    const host = makeHost(doc);
    const responses = {};
    const calls = [];
    NIS2.assessmentUI.render(host, {
      bank,
      responses,
      doc,
      onAnswer: (id, entry) => calls.push([id, entry]),
    });
    const qid = bank.domains[0].questions[0].id;
    const article = findAll(host, (n) => n.tagName === "ARTICLE" && n.getAttribute("data-question") === qid)[0];
    const radios = findAll(article, (n) => n.tagName === "INPUT" && n.getAttribute("type") === "radio");
    const lvl2 = radios.find((r) => r.getAttribute("value") === "2");
    fire(lvl2, "change", {});
    assert.equal(responses[qid].score, 2);
    // vm-context object: compare fields, not prototypes.
    assert.equal(calls.length, 1);
    assert.equal(calls[0][0], qid);
    assert.equal(calls[0][1].score, 2);
    assert.equal(calls[0][1].notes, "");
    assert.match(article.getAttribute("class"), /is-answered/);
  });

  it("renders prompt markup as text, never as HTML", () => {
    const NIS2 = loadUI();
    const doc = makeDoc();
    const host = makeHost(doc);
    const evil = {
      schemaVersion: "1.2.0",
      framework: "t",
      maturityLevels: [0, 1, 2, 3, 4].map((level) => ({ level, label: "L" + level, summary: "s" })),
      targets: { important: 2.5, essential: 3.0 },
      domains: [
        {
          id: "ch1-x",
          chapter: 1,
          title: "X",
          weight: 1,
          questions: [
            {
              id: "q-evil",
              enisaRef: "Annex 1.1",
              controlCategory: "governance_physical",
              prompt: '<script>alert("xss")</script>',
              rubric: { 0: "r0", 1: "r1", 2: "r2", 3: "r3", 4: "r4" },
              auditEvidence: ["e1", "e2"],
            },
          ],
        },
      ],
    };
    NIS2.assessmentUI.render(host, { bank: evil, responses: {}, doc });
    const prompts = findAll(host, (n) => n.tagName === "SPAN" && (n.getAttribute("class") || "") === "nis2-prompt");
    assert.equal(prompts.length, 1);
    assert.ok(prompts[0].textContent.includes('<script>alert("xss")</script>'));
    assert.equal(findAll(host, (n) => n.tagName === "SCRIPT").length, 0, "no script element may be created");
  });
});

describe("NIS-013 FR-A2: notes and collapsible audit-evidence", () => {
  it("each question has a labelled notes field", () => {
    const NIS2 = loadUI();
    const bank = loadJson("data/nis2-assessment.json");
    const doc = makeDoc();
    const host = makeHost(doc);
    NIS2.assessmentUI.render(host, { bank, responses: {}, doc });
    // NIS-015 adds a second textarea per question (N/A justification):
    // count only the notes fields here; N/A fields are covered in na.test.js.
    const areas = findAll(
      host,
      (n) => n.tagName === "TEXTAREA" && (n.getAttribute("id") || "").startsWith("nis2-notes-")
    );
    assert.equal(areas.length, NIS2.assessmentUI.countQuestions(bank));
    const labels = findAll(host, (n) => n.tagName === "LABEL");
    for (const area of areas) {
      const id = area.getAttribute("id");
      assert.ok(id, "textarea needs an id");
      const owners = labels.filter((l) => l.getAttribute("for") === id);
      assert.equal(owners.length, 1, `textarea ${id} needs exactly one label`);
    }
  });

  it("notes round-trip through responses and onAnswer", () => {
    const NIS2 = loadUI();
    const bank = loadJson("data/nis2-assessment.json");
    const qid = bank.domains[0].questions[0].id;
    const doc = makeDoc();
    const host = makeHost(doc);
    const responses = { [qid]: { score: 1, notes: "existing" } };
    const calls = [];
    NIS2.assessmentUI.render(host, { bank, responses, doc, onAnswer: (id, e) => calls.push([id, e]) });
    const article = findAll(host, (n) => n.tagName === "ARTICLE" && n.getAttribute("data-question") === qid)[0];
    const area = findAll(article, (n) => n.tagName === "TEXTAREA")[0];
    assert.equal(area.value, "existing");
    area.value = "auditor note";
    fire(area, "input", {});
    assert.equal(responses[qid].notes, "auditor note");
    assert.equal(responses[qid].score, 1, "editing notes must keep the score");
    assert.equal(calls.length, 1);
    assert.equal(calls[0][0], qid);
    assert.equal(calls[0][1].score, 1);
    assert.equal(calls[0][1].notes, "auditor note");
  });

  it("each question has a collapsible evidence drawer with attribution", () => {
    const NIS2 = loadUI();
    const bank = loadJson("data/nis2-assessment.json");
    const doc = makeDoc();
    const host = makeHost(doc);
    NIS2.assessmentUI.render(host, { bank, responses: {}, doc });
    // NIS-092a adds a second <details> per pilot question (the Reality Check
    // helper), so select the evidence drawer by class, not by tag.
    const details = findAll(
      host,
      (n) => n.tagName === "DETAILS" && (n.getAttribute("class") || "").split(" ").includes("nis2-evidence")
    );
    assert.equal(details.length, NIS2.assessmentUI.countQuestions(bank));
    const first = bank.domains[0].questions[0];
    const article = findAll(host, (n) => n.tagName === "ARTICLE" && n.getAttribute("data-question") === first.id)[0];
    const drawer = findAll(
      article,
      (n) => n.tagName === "DETAILS" && (n.getAttribute("class") || "").split(" ").includes("nis2-evidence")
    )[0];
    const summaries = findAll(drawer, (n) => n.tagName === "SUMMARY");
    assert.equal(summaries.length, 1);
    assert.match(summaries[0].textContent, /Audit evidence/);
    const items = findAll(drawer, (n) => n.tagName === "LI");
    assert.ok(items.length >= 2 && items.length <= 5, `evidence list must hold 2-5 items, got ${items.length}`);
    for (let i = 0; i < first.auditEvidence.length; i++) {
      assert.ok(drawer.textContent.includes(first.auditEvidence[i].slice(0, 30)));
    }
    if (Array.isArray(first.guidance) && first.guidance.length > 0) {
      assert.match(summaries[0].textContent, /Guidance & Audit evidence/);
      const guidanceNodes = findAll(drawer, (n) => n.getAttribute("class") === "nis2-guidance-item");
      assert.equal(guidanceNodes.length, first.guidance.length, "must render every guidance bullet via textContent");
      assert.ok(drawer.textContent.includes(first.guidance[0].slice(0, 30)));
    }
    assert.ok(drawer.textContent.includes(first.enisaRef), "drawer must cite the Annex section");
    assert.match(drawer.textContent, /ENISA/);
    assert.match(drawer.textContent, /CC BY 4\.0/);
  });
});
