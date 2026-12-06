"use strict";

// NIS-092a: Collapsed "Help me score this" Reality Check + offline AI prompt
// (framework, UI & 4 pilot questions). Uses node --test only.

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
  this.disabled = false;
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

function hasClass(node, cls) {
  const raw = (node.getAttribute && node.getAttribute("class")) || "";
  return (" " + raw + " ").includes(" " + cls + " ");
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

function articleFor(host, qid) {
  return findAll(host, (n) => n.tagName === "ARTICLE" && n.getAttribute("data-question") === qid)[0];
}

function helperFor(host, qid) {
  const article = articleFor(host, qid);
  if (!article) {
    return null;
  }
  return findAll(article, (n) => n.tagName === "DETAILS" && hasClass(n, "nis2-score-helper"))[0] || null;
}

function setBox(box, checked) {
  box.checked = checked;
  if (checked) {
    box.setAttribute("checked", "checked");
  } else if (typeof box.removeAttribute === "function") {
    box.removeAttribute("checked");
  }
  fire(box, "change", {});
}

const PILOTS = [
  "5-1-supply-chain-policy",
  "4-2-backup-redundancy",
  "6-6-patch-management",
  "11-3-privileged-accounts",
];

describe("NIS-092a schema: optional selfCheck (1.4.0)", () => {
  it("assessment schema accepts baseline[3] + optimised[1] and rejects bad shapes", () => {
    const { validate } = require("../scripts/schema-validate");
    const schema = loadJson("schemas/assessment.schema.json");
    const bank = loadJson("data/nis2-assessment.json");
    assert.deepEqual(validate(bank, schema), [], "shipped bank must validate");
    const q = bank.domains.flatMap((d) => d.questions).find((x) => x.id === "5-1-supply-chain-policy");
    assert.ok(q && q.selfCheck, "pilot must carry selfCheck");
    const bad = JSON.parse(JSON.stringify(bank));
    const target = bad.domains.flatMap((d) => d.questions).find((x) => x.id === "5-1-supply-chain-policy");
    target.selfCheck.baseline = ["only one"];
    assert.ok(validate(bad, schema).length > 0, "baseline with 1 item must fail");
    const bad2 = JSON.parse(JSON.stringify(bank));
    const target2 = bad2.domains.flatMap((d) => d.questions).find((x) => x.id === "5-1-supply-chain-policy");
    target2.selfCheck.optimised = [];
    assert.ok(validate(bad2, schema).length > 0, "empty optimised must fail");
  });

  it("NIS-092b: bank carries selfCheck on all 53 questions (212 checks)", () => {
    const bank = loadJson("data/nis2-assessment.json");
    assert.equal(bank.schemaVersion, "1.4.0");
    const questions = bank.domains.flatMap((d) => d.questions);
    assert.equal(questions.length, 53);
    const withHelper = questions
      .filter((q) => q.selfCheck)
      .map((q) => q.id)
      .sort();
    assert.deepEqual(withHelper, questions.map((q) => q.id).sort());
    let total = 0;
    for (const q of questions) {
      assert.equal(q.selfCheck.baseline.length, 3, q.id);
      assert.equal(q.selfCheck.optimised.length, 1, q.id);
      for (const text of [...q.selfCheck.baseline, ...q.selfCheck.optimised]) {
        assert.ok(text.length >= 20, `${q.id}: check too short`);
      }
      total += q.selfCheck.baseline.length + q.selfCheck.optimised.length;
    }
    assert.equal(total, 212);
    for (const qid of PILOTS) {
      const q = questions.find((x) => x.id === qid);
      assert.ok(q && q.selfCheck, `pilot still carries selfCheck: ${qid}`);
    }
  });
});

describe("NIS-092a deterministic suggestion rules (5 rows + guardrail)", () => {
  it("maps b/o to the specified guidance and suggested level", () => {
    const NIS2 = loadUI();
    const suggest = NIS2.assessmentUI.selfCheckSuggestion;
    let r = suggest(0, 0);
    assert.equal(r.suggested, null);
    assert.match(r.text, /0 of 3/);
    assert.match(r.text, /Level 0/);
    r = suggest(0, 1);
    assert.equal(r.suggested, null, "o alone never unlocks a level");
    assert.match(r.text, /Level 4 requires/);
    r = suggest(1, 0);
    assert.equal(r.suggested, 1);
    assert.match(r.text, /Level 1/);
    r = suggest(2, 0);
    assert.equal(r.suggested, 2);
    assert.match(r.text, /Level 2/);
    r = suggest(3, 0);
    assert.equal(r.suggested, 3);
    assert.match(r.text, /Level 3/);
    r = suggest(3, 1);
    assert.equal(r.suggested, 4);
    assert.match(r.text, /Level 4/);
  });

  it("appends the o=1, b<3 guardrail and never auto-applies", () => {
    const NIS2 = loadUI();
    for (const [b, o] of [[1, 1], [2, 1]]) {
      const r = NIS2.assessmentUI.selfCheckSuggestion(b, o);
      assert.match(r.text, /Level 4 requires meeting all 3 baseline checks first/);
    }
    const clean = NIS2.assessmentUI.selfCheckSuggestion(3, 0);
    assert.doesNotMatch(clean.text, /Level 4 requires/);
    const top = NIS2.assessmentUI.selfCheckSuggestion(3, 1);
    assert.doesNotMatch(top.text, /Level 4 requires meeting all 3/);
  });
});

describe("NIS-092a UI: collapsed helper under the prompt, above the radios", () => {
  it("NIS-092b: renders on every question, collapsed, with 4 checkboxes", () => {
    const NIS2 = loadUI();
    const bank = loadJson("data/nis2-assessment.json");
    const doc = makeDoc();
    const host = makeHost(doc);
    NIS2.assessmentUI.render(host, { bank, responses: {}, doc });
    const pilot = helperFor(host, "5-1-supply-chain-policy");
    assert.ok(pilot, "pilot must render .nis2-score-helper");
    assert.equal(pilot.getAttribute("open"), null, "helper must start collapsed");
    const boxes = findAll(pilot, (n) => n.tagName === "INPUT" && n.getAttribute("type") === "checkbox");
    assert.equal(boxes.length, 4, "3 baseline + 1 optimised");
    for (const box of boxes) {
      assert.equal(box.getAttribute("height"), null);
    }
    const formerNonPilot = bank.domains
      .flatMap((d) => d.questions)
      .map((q) => q.id)
      .find((id) => !PILOTS.includes(id));
    assert.ok(helperFor(host, formerNonPilot), "NIS-092b: every question renders a helper");
    const allIds = bank.domains.flatMap((d) => d.questions).map((q) => q.id);
    for (const qid of allIds) {
      assert.ok(helperFor(host, qid), `NIS-092b: helper missing for ${qid}`);
    }
  });

  it("sits under the prompt/legend and above the 0-4 radios in DOM order", () => {
    const NIS2 = loadUI();
    const bank = loadJson("data/nis2-assessment.json");
    const doc = makeDoc();
    const host = makeHost(doc);
    NIS2.assessmentUI.render(host, { bank, responses: {}, doc });
    const article = articleFor(host, "6-6-patch-management");
    const fieldset = findAll(article, (n) => n.tagName === "FIELDSET")[0];
    const order = fieldset.children.map((c) => (c.getAttribute("class") || c.tagName));
    const legendIdx = fieldset.children.findIndex((c) => c.tagName === "LEGEND");
    const helperIdx = fieldset.children.findIndex((c) => hasClass(c, "nis2-score-helper"));
    const optionsIdx = fieldset.children.findIndex((c) => hasClass(c, "nis2-options"));
    assert.ok(legendIdx !== -1 && helperIdx !== -1 && optionsIdx !== -1, `order: ${order.join(",")}`);
    assert.ok(legendIdx < helperIdx && helperIdx < optionsIdx, "helper must sit between legend and radios");
  });

  it("ticks update the live suggestion; Apply is disabled at b=0 and enabled at b>=1", () => {
    const NIS2 = loadUI();
    const bank = loadJson("data/nis2-assessment.json");
    const doc = makeDoc();
    const host = makeHost(doc);
    const responses = {};
    NIS2.assessmentUI.render(host, { bank, responses, doc });
    const helper = helperFor(host, "4-2-backup-redundancy");
    const boxes = findAll(helper, (n) => n.tagName === "INPUT" && n.getAttribute("type") === "checkbox");
    const suggestion = findAll(helper, (n) => hasClass(n, "nis2-score-suggestion"))[0];
    const apply = findAll(helper, (n) => n.tagName === "BUTTON" && hasClass(n, "nis2-score-apply"))[0];
    assert.match(suggestion.textContent, /0 of 3/);
    assert.equal(apply.getAttribute("disabled"), "disabled", "Apply disabled at b=0");
    setBox(boxes[0], true);
    assert.match(suggestion.textContent, /Level 1/);
    assert.equal(apply.getAttribute("disabled"), null, "Apply enabled at b=1");
    assert.match(apply.textContent, /Apply Level 1/);
    setBox(boxes[1], true);
    setBox(boxes[2], true);
    assert.match(suggestion.textContent, /Level 3/);
    assert.match(apply.textContent, /Apply Level 3/);
    setBox(boxes[3], true);
    assert.match(suggestion.textContent, /Level 4/);
    assert.match(apply.textContent, /Apply Level 4/);
    assert.equal(responses["4-2-backup-redundancy"], undefined, "ticks must stay ephemeral (no auto-write)");
  });

  it("Apply writes the suggested score and clears unknown (radio-click parity)", () => {
    const NIS2 = loadUI();
    const bank = loadJson("data/nis2-assessment.json");
    const doc = makeDoc();
    const host = makeHost(doc);
    const responses = { "6-6-patch-management": { score: null, notes: "", unknown: true } };
    const calls = [];
    NIS2.assessmentUI.render(host, { bank, responses, doc, onAnswer: (id, e) => calls.push([id, e]) });
    const helper = helperFor(host, "6-6-patch-management");
    const boxes = findAll(helper, (n) => n.tagName === "INPUT" && n.getAttribute("type") === "checkbox");
    setBox(boxes[0], true);
    setBox(boxes[1], true);
    const apply = findAll(helper, (n) => n.tagName === "BUTTON" && hasClass(n, "nis2-score-apply"))[0];
    fire(apply, "click", {});
    assert.equal(responses["6-6-patch-management"].score, 2, "Apply Level 2");
    assert.equal(responses["6-6-patch-management"].unknown, undefined, "Apply clears unknown");
    assert.equal(calls.length, 1);
  });

  it("N/A disables Apply with an explanatory note; read-only views disable Apply", () => {
    const NIS2 = loadUI();
    const bank = loadJson("data/nis2-assessment.json");
    // N/A case.
    const doc = makeDoc();
    const host = makeHost(doc);
    const responses = { "5-1-supply-chain-policy": { score: null, notes: "", na: true, naJustification: "x" } };
    NIS2.assessmentUI.render(host, { bank, responses, doc });
    const helper = helperFor(host, "5-1-supply-chain-policy");
    const suggestion = findAll(helper, (n) => hasClass(n, "nis2-score-suggestion"))[0];
    const apply = findAll(helper, (n) => n.tagName === "BUTTON" && hasClass(n, "nis2-score-apply"))[0];
    assert.match(suggestion.textContent, /Not Applicable.*uncheck N\/A/);
    assert.equal(apply.getAttribute("disabled"), "disabled");
    // Read-only (Merged view) case: ticks still work, Apply stays disabled.
    const doc2 = makeDoc();
    const host2 = makeHost(doc2);
    NIS2.assessmentUI.render(host2, { bank, responses: {}, doc: doc2, readOnly: true });
    const helper2 = helperFor(host2, "5-1-supply-chain-policy");
    const boxes2 = findAll(helper2, (n) => n.tagName === "INPUT" && n.getAttribute("type") === "checkbox");
    const apply2 = findAll(helper2, (n) => n.tagName === "BUTTON" && hasClass(n, "nis2-score-apply"))[0];
    setBox(boxes2[0], true);
    assert.match(helper2.textContent, /Level 1/, "learning ticks still guide in read-only");
    assert.equal(apply2.getAttribute("disabled"), "disabled", "Apply must stay disabled in read-only");
  });

  it("copy button excludes score, org name and notes; privacy note is shown", () => {
    const NIS2 = loadUI();
    const bank = loadJson("data/nis2-assessment.json");
    const q = bank.domains.flatMap((d) => d.questions).find((x) => x.id === "11-3-privileged-accounts");
    const text = NIS2.assessmentUI.selfCheckPromptText(q, [true, false, true, false]);
    assert.match(text, /Annex 11\.3/);
    assert.match(text, /\[Yes\]/);
    assert.match(text, /\[No\/Unsure\]/);
    for (let level = 0; level <= 4; level++) {
      assert.ok(text.includes(q.rubric[String(level)].slice(0, 30)), `prompt must carry rubric ${level}`);
    }
    assert.match(text, /Ask me 2.*practical questions/);
    assert.doesNotMatch(text, /Example|ACME|secret note/i);
    // Rendered copy control carries the offline label and privacy note.
    const doc = makeDoc();
    const host = makeHost(doc);
    NIS2.assessmentUI.render(host, { bank, responses: {}, doc });
    const helper = helperFor(host, "11-3-privileged-accounts");
    const copy = findAll(helper, (n) => n.tagName === "BUTTON" && hasClass(n, "nis2-score-copy"))[0];
    assert.match(copy.textContent, /Copy discussion prompt \(offline, nothing is sent\)/);
    assert.match(helper.textContent, /no organisation name, score, or notes included/);
    // Clicking copy reports status via a polite live region, with zero network.
    const status = findAll(helper, (n) => hasClass(n, "nis2-score-copy-status"))[0];
    assert.equal(status.getAttribute("aria-live"), "polite");
    fire(copy, "click", {});
    assert.ok(status.textContent.length > 10, "copy must announce a status");
  });
});

describe("NIS-092a hygiene: classic script, textContent, a11y, print, neutrality", () => {
  it("stays a classic script with no fetch/innerHTML/network", () => {
    const code = read("js/assessment-ui.js");
    assert.doesNotMatch(code, /^\s*import\s+/m);
    assert.doesNotMatch(code, /fetch\s*\(/);
    assert.doesNotMatch(code, /innerHTML/);
    assert.ok(code.includes("clipboard"), "offline clipboard path");
    assert.ok(code.includes("writeText"), "offline clipboard path");
    assert.doesNotMatch(code, /XMLHttpRequest|WebSocket|EventSource|sendBeacon/);
  });

  it("helper is accessible: labelled checkboxes, live suggestion, focus styles", () => {
    const NIS2 = loadUI();
    const bank = loadJson("data/nis2-assessment.json");
    const doc = makeDoc();
    const host = makeHost(doc);
    NIS2.assessmentUI.render(host, { bank, responses: {}, doc });
    const helper = helperFor(host, "5-1-supply-chain-policy");
    const suggestion = findAll(helper, (n) => hasClass(n, "nis2-score-suggestion"))[0];
    assert.equal(suggestion.getAttribute("aria-live"), "polite");
    const rows = findAll(helper, (n) => hasClass(n, "nis2-score-check"));
    assert.equal(rows.length, 4);
    for (const row of rows) {
      assert.equal(row.tagName, "LABEL", "clickable label row (WCAG 2.5.8)");
    }
    const css = read("css/layout.css");
    assert.match(css, /\.nis2-score-helper/);
    assert.match(css, /\.nis2-score-check input\[type="checkbox"\][\s\S]{0,200}1\.5rem/);
    assert.match(css, /\.nis2-score-apply[\s\S]{0,400}:focus-visible/);
    assert.ok(css.includes("min-height: 2.25rem"), "buttons meet 2.25rem min-height");
  });

  it("print stylesheet hides the helper so reports stay clean", () => {
    assert.match(read("css/print.css"), /\.nis2-score-helper[\s\S]{0,80}display:\s*none/);
  });

  it("selfCheck strings pass the neutrality gate and sync check", () => {
    const { lintNeutrality } = require("../scripts/lint");
    assert.deepEqual(lintNeutrality(), [], "shipped bank (incl. selfCheck) must be neutral");
    const bank = loadJson("data/nis2-assessment.json");
    const { findNeutralityViolations, loadNeutralityTerms } = require("../scripts/lint");
    const pilot = bank.domains.flatMap((d) => d.questions).find((x) => x.id === "6-6-patch-management");
    pilot.selfCheck.baseline[0] += " We run OpenShift everywhere.";
    assert.ok(
      findNeutralityViolations(bank, loadNeutralityTerms()).some((v) => v.location.includes("selfCheck")),
      "selfCheck hits must be located"
    );
    const generated = read("data/generated/nis2-assessment.js");
    assert.ok(generated.includes("selfCheck"), "generated bundle must carry selfCheck");
    assert.ok(generated.includes('"schemaVersion": "1.4.0"'));
  });
});
