"use strict";

// NIS-016: Progress indicators (FR-A5).
// Acceptance: per-chapter and overall completion is shown.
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

describe("NIS-016 hygiene (SPEC 2.5, NFR-6)", () => {
  it("stays a classic script with no fetch/innerHTML", () => {
    const code = read("js/assessment-ui.js");
    assert.doesNotMatch(code, /^\s*import\s+/m, "no ES import syntax (SPEC 2.5)");
    assert.doesNotMatch(code, /^\s*export\s+(default|const|let|var|function|class|\{)/m, "no ES export syntax");
    assert.doesNotMatch(code, /fetch\s*\(/, "no fetch() for data");
    assert.doesNotMatch(code, /innerHTML/, "no innerHTML (NFR-6)");
    assert.ok(code.includes("textContent"), "must render with textContent");
  });

  it("exposes the progress API", () => {
    const NIS2 = loadUI();
    for (const name of ["computeProgress", "computeDomainProgress", "isComplete", "progressLabelText", "refreshProgress", "percentOf"]) {
      assert.ok(NIS2.assessmentUI[name] !== undefined, `assessmentUI must expose ${name}`);
    }
  });

  it("layout.css styles overall and per-domain progress", () => {
    const css = read("css/layout.css");
    for (const cls of [".nis2-progress", ".nis2-domain-progress", ".nis2-progress-label", ".nis2-progress-bar"]) {
      assert.ok(css.includes(cls), `layout.css must style ${cls}`);
    }
    assert.ok(css.includes(":focus-visible"), "progress controls must show a focus ring");
  });
});

describe("NIS-016 pure model (FR-A5)", () => {
  it("empty responses yield zero progress with unanswered flagged", () => {
    const NIS2 = loadUI();
    const bank = loadJson("data/nis2-assessment.json");
    const p = JSON.parse(JSON.stringify(NIS2.assessmentUI.computeProgress(bank, {})));
    const total = bank.domains.reduce((n, d) => n + d.questions.length, 0);
    assert.equal(p.total, total);
    assert.equal(p.answered, 0);
    assert.equal(p.unanswered, total);
    assert.equal(p.percent, 0);
    assert.equal(p.domains.length, 13);
    for (const dp of p.domains) {
      assert.equal(dp.answered, 0);
      assert.equal(dp.unanswered, dp.total);
      assert.equal(dp.percent, 0);
    }
  });

  it("scores count as answered; missing entries count as unanswered", () => {
    const NIS2 = loadUI();
    const bank = loadJson("data/nis2-assessment.json");
    const q1 = bank.domains[0].questions[0].id;
    const q2 = bank.domains[0].questions[1].id;
    const p = JSON.parse(
      JSON.stringify(NIS2.assessmentUI.computeProgress(bank, { [q1]: { score: 2, notes: "" }, [q2]: { score: null, notes: "" } }))
    );
    assert.equal(p.answered, 1);
    assert.equal(p.unanswered, p.total - 1);
    assert.equal(p.domains[0].answered, 1);
    assert.equal(p.domains[0].total, bank.domains[0].questions.length);
  });

  it("N/A counts as complete (excluded from scoring but resolved for progress)", () => {
    const NIS2 = loadUI();
    const bank = loadJson("data/nis2-assessment.json");
    const q1 = bank.domains[0].questions[0].id;
    const p = JSON.parse(
      JSON.stringify(
        NIS2.assessmentUI.computeProgress(bank, { [q1]: { score: null, notes: "", na: true, naJustification: "SaaS only" } })
      )
    );
    assert.equal(p.answered, 1);
    assert.equal(p.na, 1);
    assert.equal(NIS2.assessmentUI.isComplete({ score: null, na: true, naJustification: "x" }), true);
    assert.equal(NIS2.assessmentUI.isComplete({ score: 3 }), true);
    assert.equal(NIS2.assessmentUI.isComplete(null), false);
    assert.equal(NIS2.assessmentUI.isComplete({ score: null }), false);
  });

  it("isComplete preserves scores held alongside N/A", () => {
    const NIS2 = loadUI();
    assert.equal(NIS2.assessmentUI.isComplete({ score: 4, na: true, naJustification: "y" }), true);
  });

  it("progressLabelText names answered, percent and the unanswered remainder", () => {
    const NIS2 = loadUI();
    assert.match(NIS2.assessmentUI.progressLabelText(0, 4), /0 of 4 answered/);
    assert.match(NIS2.assessmentUI.progressLabelText(0, 4), /4 unanswered/);
    assert.match(NIS2.assessmentUI.progressLabelText(1, 4), /25%/);
    assert.match(NIS2.assessmentUI.progressLabelText(4, 4), /Complete/);
    assert.equal(NIS2.assessmentUI.progressLabelText(0, 0), "No questions");
  });

  it("tolerates a missing or malformed bank", () => {
    const NIS2 = loadUI();
    const p = JSON.parse(JSON.stringify(NIS2.assessmentUI.computeProgress(null, {})));
    assert.equal(p.total, 0);
    assert.equal(p.answered, 0);
    assert.equal(p.percent, 0);
    assert.deepEqual(JSON.parse(JSON.stringify(p.domains)), []);
  });
});

describe("NIS-016 FR-A5: overall and per-chapter progress in the DOM", () => {
  it("render shows an overall banner plus one progress block per chapter", () => {
    const NIS2 = loadUI();
    const bank = loadJson("data/nis2-assessment.json");
    const doc = makeDoc();
    const host = makeHost(doc);
    NIS2.assessmentUI.render(host, { bank, responses: {}, doc });
    const overall = findAll(host, (n) => n.getAttribute && n.getAttribute("data-progress") === "overall");
    assert.equal(overall.length, 1, "one overall progress banner");
    assert.match(overall[0].textContent, /Overall progress/);
    assert.match(overall[0].textContent, /0 of \d+ answered/);
    assert.match(overall[0].textContent, /unanswered/);
    const perDomain = findAll(host, (n) => n.getAttribute && n.getAttribute("data-domain-progress") != null);
    assert.equal(perDomain.length, 13, "one progress block per chapter");
    const bars = findAll(host, (n) => n.tagName === "PROGRESS");
    assert.equal(bars.length, 14, "overall + 13 chapter bars");
    for (const bar of bars) {
      assert.ok(bar.getAttribute("max") !== null, "progress bar needs max");
      assert.ok(bar.getAttribute("value") !== null, "progress bar needs value");
    }
    // Screen-reader live updates on the labels.
    const labels = findAll(
      host,
      (n) => n.tagName === "P" && (n.getAttribute("class") || "").includes("nis2-progress-label")
    );
    assert.equal(labels.length, 14);
    for (const label of labels) {
      assert.equal(label.getAttribute("aria-live"), "polite");
    }
  });

  it("per-chapter blocks reflect their own answered counts", () => {
    const NIS2 = loadUI();
    const bank = loadJson("data/nis2-assessment.json");
    const q1 = bank.domains[0].questions[0].id;
    const doc = makeDoc();
    const host = makeHost(doc);
    NIS2.assessmentUI.render(host, { bank, responses: { [q1]: { score: 3, notes: "" } }, doc });
    const first = findAll(host, (n) => n.getAttribute && n.getAttribute("data-domain-progress") === bank.domains[0].id)[0];
    assert.ok(first, "first chapter progress block exists");
    assert.match(first.textContent, /1 of \d+ answered/);
    const second = findAll(host, (n) => n.getAttribute && n.getAttribute("data-domain-progress") === bank.domains[1].id)[0];
    assert.match(second.textContent, /0 of \d+ answered/);
  });

  it("answering a question updates overall and chapter progress live", () => {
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
      onAnswer: (id, e) => calls.push([id, JSON.parse(JSON.stringify(e))]),
    });
    const qid = bank.domains[0].questions[0].id;
    const article = findAll(host, (n) => n.tagName === "ARTICLE" && n.getAttribute("data-question") === qid)[0];
    const radios = findAll(article, (n) => n.tagName === "INPUT" && n.getAttribute("type") === "radio");
    fire(
      radios.find((r) => r.getAttribute("value") === "2"),
      "change",
      {}
    );
    assert.equal(calls.length, 1, "external onAnswer still fires");
    const overall = findAll(host, (n) => n.getAttribute && n.getAttribute("data-progress") === "overall")[0];
    assert.match(overall.textContent, /1 of \d+ answered/);
    const bars = findAll(host, (n) => n.tagName === "PROGRESS");
    const overallBar = bars[0];
    assert.equal(overallBar.getAttribute("value"), "1");
    const chapter = findAll(host, (n) => n.getAttribute && n.getAttribute("data-domain-progress") === bank.domains[0].id)[0];
    assert.match(chapter.textContent, /1 of \d+ answered/);
  });

  it("checking N/A advances progress and unchecking moves it back", () => {
    const NIS2 = loadUI();
    const bank = loadJson("data/nis2-assessment.json");
    const doc = makeDoc();
    const host = makeHost(doc);
    const responses = {};
    NIS2.assessmentUI.render(host, { bank, responses, doc });
    const qid = bank.domains[0].questions[0].id;
    const article = findAll(host, (n) => n.tagName === "ARTICLE" && n.getAttribute("data-question") === qid)[0];
    // NIS-092b: select the N/A box by id (Reality Check checkboxes share the article).
    const box = findAll(article, (n) => n.tagName === "INPUT" && n.getAttribute("id") === `nis2-na-${qid}`)[0];
    box.checked = true;
    fire(box, "change", {});
    let overall = findAll(host, (n) => n.getAttribute && n.getAttribute("data-progress") === "overall")[0];
    assert.match(overall.textContent, /1 of \d+ answered/);
    box.checked = false;
    fire(box, "change", {});
    overall = findAll(host, (n) => n.getAttribute && n.getAttribute("data-progress") === "overall")[0];
    assert.match(overall.textContent, /0 of \d+ answered/);
  });

  it("refreshProgress recomputes after an external import without re-rendering", () => {
    const NIS2 = loadUI();
    const bank = loadJson("data/nis2-assessment.json");
    const doc = makeDoc();
    const host = makeHost(doc);
    const responses = {};
    NIS2.assessmentUI.render(host, { bank, responses, doc });
    const before = findAll(host, (n) => n.tagName === "ARTICLE").length;
    responses[bank.domains[0].questions[0].id] = { score: 4, notes: "" };
    responses[bank.domains[1].questions[0].id] = { score: null, notes: "", na: true, naJustification: "no DC" };
    const p = JSON.parse(JSON.stringify(NIS2.assessmentUI.refreshProgress(host, bank, responses)));
    assert.equal(p.answered, 2);
    const overall = findAll(host, (n) => n.getAttribute && n.getAttribute("data-progress") === "overall")[0];
    assert.match(overall.textContent, /2 of \d+ answered/);
    assert.equal(
      findAll(host, (n) => n.tagName === "ARTICLE").length,
      before,
      "refresh must not rebuild the question tree"
    );
  });
});
