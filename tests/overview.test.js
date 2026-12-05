"use strict";

// NIS-022: Overview tab — score table + ranked gap list (FR-S2).
// Acceptance: table + gaps sorted by gap, links back to the question.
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

// --- Minimal fake DOM (mirrors tests/radar.test.js) ---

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
  const doc = {
    createElement(tag) {
      return new FakeElement(tag, doc);
    },
  };
  return doc;
}

function makeHost(doc) {
  const host = new FakeElement("div", doc);
  host.setAttribute("id", "overview-root");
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

function loadOverview() {
  const sandbox = { console };
  sandbox.window = sandbox;
  sandbox.globalThis = sandbox;
  sandbox.self = sandbox;
  vm.createContext(sandbox);
  vm.runInContext(read("js/scoring.js"), sandbox, { filename: "js/scoring.js" });
  sandbox.NIS2_ASSESSMENT = loadJson("data/nis2-assessment.json");
  vm.runInContext(read("js/overview.js"), sandbox, { filename: "js/overview.js" });
  assert.ok(sandbox.NIS2 && sandbox.NIS2.overview, "overview.js must expose NIS2.overview");
  return sandbox.NIS2;
}

describe("NIS-022 hygiene (SPEC 2.5, NFR-6)", () => {
  it("stays a classic script with no fetch/innerHTML", () => {
    const code = read("js/overview.js");
    assert.doesNotMatch(code, /^\s*import\s+/m, "no ES import syntax (SPEC 2.5)");
    assert.doesNotMatch(code, /^\s*export\s+(default|const|let|var|function|class|\{)/m, "no ES export syntax");
    assert.doesNotMatch(code, /fetch\s*\(/, "no fetch() for data");
    assert.doesNotMatch(code, /innerHTML/, "no innerHTML (NFR-6)");
    assert.ok(code.includes("textContent"), "must render with textContent");
  });

  it("exposes the overview API", () => {
    const NIS2 = loadOverview();
    for (const name of [
      "buildScoreRows",
      "buildGapList",
      "formatScore",
      "summaryText",
      "render",
      "refresh",
    ]) {
      assert.ok(NIS2.overview[name] !== undefined, `overview must expose ${name}`);
    }
  });

  it("index.html loads overview.js as a classic script after the radar", () => {
    const html = read("index.html");
    assert.ok(html.includes('src="js/overview.js"'), "must load js/overview.js");
    assert.ok(
      html.indexOf("js/radar.js") < html.indexOf("js/overview.js"),
      "overview.js must load after radar.js"
    );
    assert.ok(
      html.indexOf("js/overview.js") < html.indexOf("js/app.js"),
      "overview.js must load before app.js"
    );
    assert.doesNotMatch(html, /type\s*=\s*["']module["']/);
  });

  it("layout.css styles the score table and gap list", () => {
    const css = read("css/layout.css");
    for (const cls of [".nis2-score-table", ".nis2-gap-list", ".nis2-gap-item", ".nis2-overview-scores"]) {
      assert.ok(css.includes(cls), `layout.css must style ${cls}`);
    }
  });

  it("app.js wires the overview into Tab 2 init + refresh", () => {
    const code = read("js/app.js");
    assert.ok(code.includes("NIS2.overview"), "app.js must reference NIS2.overview");
    assert.ok(code.includes("overview.render") || code.includes("overview.refresh"), "app must render/refresh the overview");
  });
});

describe("NIS-022 pure models (FR-S2)", () => {
  it("buildScoreRows returns 13 rows plus overall, null when empty", () => {
    const NIS2 = loadOverview();
    const bank = loadJson("data/nis2-assessment.json");
    const model = JSON.parse(JSON.stringify(NIS2.overview.buildScoreRows(bank, {}, 3.0)));
    assert.equal(model.rows.length, 13);
    assert.equal(model.target, 3.0);
    assert.equal(model.overall, null);
    for (const row of model.rows) {
      assert.equal(row.score, null);
      assert.equal(row.gap, null);
    }
    assert.equal(NIS2.overview.buildScoreRows(null, {}, 3.0), null);
    assert.equal(NIS2.overview.formatScore(null), "—");
    assert.equal(NIS2.overview.formatScore(2), "2.0");
  });

  it("domain means exclude N/A and feed the weighted overall", () => {
    const NIS2 = loadOverview();
    const bank = loadJson("data/nis2-assessment.json");
    const d0 = bank.domains[0];
    const responses = {
      [d0.questions[0].id]: { score: 1, notes: "" },
      [d0.questions[1].id]: { score: 3, notes: "" },
    };
    const model = JSON.parse(JSON.stringify(NIS2.overview.buildScoreRows(bank, responses, 3.0)));
    assert.equal(model.rows[0].score, 2.0);
    assert.equal(model.rows[0].gap, 1.0);
    assert.equal(model.overall, 2.0);
    assert.equal(model.rows[1].score, null);
  });

  it("buildGapList is sorted by gap desc and skips unanswered/N/A", () => {
    const NIS2 = loadOverview();
    const bank = loadJson("data/nis2-assessment.json");
    const a = bank.domains[0].questions[0].id;
    const b = bank.domains[0].questions[1].id;
    const c = bank.domains[1].questions[0].id;
    const naId = bank.domains[1].questions[1].id;
    const gaps = JSON.parse(
      JSON.stringify(
        NIS2.overview.buildGapList(
          bank,
          { [a]: { score: 0 }, [b]: { score: 3 }, [c]: { score: 1 }, [naId]: { score: 0, na: true, naJustification: "x" } },
          3.0
        )
      )
    );
    assert.equal(gaps.length, 3);
    assert.deepEqual(
      gaps.map((g) => g.gap),
      [3.0, 2.0, 0]
    );
    assert.equal(gaps[0].questionId, a);
    assert.ok(gaps[0].prompt.length > 0, "gap rows carry the prompt");
    assert.ok(gaps[0].domainLabel.length > 0, "gap rows carry the domain label");
    // Unanswered and N/A never rank.
    const empty = JSON.parse(JSON.stringify(NIS2.overview.buildGapList(bank, {}, 3.0)));
    assert.deepEqual(empty, []);
    assert.equal(NIS2.overview.buildGapList(null, {}, 3.0), null);
  });
});

describe("NIS-022 FR-S2: render + live update with links back", () => {
  it("render creates a 13-row score table and a ranked gap list with links", () => {
    const NIS2 = loadOverview();
    const bank = loadJson("data/nis2-assessment.json");
    const doc = makeDoc();
    const host = makeHost(doc);
    const a = bank.domains[0].questions[0].id;
    const b = bank.domains[0].questions[1].id;
    const result = NIS2.overview.render(host, {
      bank,
      responses: { [a]: { score: 0 }, [b]: { score: 3 } },
      target: 3.0,
      doc,
    });
    assert.ok(result, "render must return a model");
    const tables = findAll(host, (n) => n.tagName === "TABLE");
    assert.equal(tables.length, 1);
    const rows = findAll(host, (n) => n.tagName === "TR" && n.getAttribute("data-domain-row"));
    assert.equal(rows.length, 13, "one body row per domain");
    const lists = findAll(host, (n) => n.tagName === "OL" && (n.getAttribute("class") || "").includes("nis2-gap-list"));
    assert.equal(lists.length, 1);
    const items = findAll(host, (n) => n.tagName === "LI" && (n.getAttribute("class") || "").includes("nis2-gap-item"));
    assert.equal(items.length, 2);
    // Sorted by gap: score 0 (gap 3) before score 3 (gap 0).
    assert.equal(items[0].getAttribute("data-gap"), a);
    assert.equal(items[1].getAttribute("data-gap"), b);
    const links = findAll(host, (n) => n.tagName === "A" && n.getAttribute("data-question-link"));
    assert.equal(links.length, 2);
    for (const link of links) {
      assert.equal(link.getAttribute("href"), "#assessment", "gap link returns to Tab 1");
      assert.ok(link.textContent.includes("in assessment"), "link text names the destination");
    }
    assert.equal(links[0].getAttribute("data-question-link"), a);
    // Summary line reflects overall + counts.
    assert.match(host.textContent, /Overall/);
  });

  it("render shows an empty state when nothing is answered", () => {
    const NIS2 = loadOverview();
    const bank = loadJson("data/nis2-assessment.json");
    const doc = makeDoc();
    const host = makeHost(doc);
    NIS2.overview.render(host, { bank, responses: {}, target: 3.0, doc });
    assert.match(host.textContent, /No answered questions yet/);
  });

  it("render preserves sibling (radar) nodes and refresh updates scores live", () => {
    const NIS2 = loadOverview();
    const bank = loadJson("data/nis2-assessment.json");
    const doc = makeDoc();
    const host = makeHost(doc);
    // Simulate the radar wrapper rendered first by app.initOverview.
    const radarWrap = new FakeElement("div", doc);
    radarWrap.setAttribute("class", "nis2-radar");
    host.appendChild(radarWrap);
    const responses = { [bank.domains[0].questions[0].id]: { score: 1 } };
    NIS2.overview.render(host, { bank, responses, target: 3.0, doc });
    assert.ok(host.children.includes(radarWrap), "render must not wipe the radar");
    const before = findAll(host, (n) => n.tagName === "TABLE").length;
    assert.equal(before, 1);
    responses[bank.domains[0].questions[1].id] = { score: 1 };
    const model = NIS2.overview.refresh(host, bank, responses, 3.0, { doc });
    assert.ok(model, "refresh must return a model");
    assert.ok(host.children.includes(radarWrap), "refresh must preserve the radar node");
    assert.equal(findAll(host, (n) => n.tagName === "TABLE").length, 1, "refresh must not duplicate the table");
    const items = findAll(host, (n) => n.tagName === "LI" && (n.getAttribute("class") || "").includes("nis2-gap-item"));
    assert.equal(items.length, 2);
    assert.match(host.textContent, /2 of 53 answered|answered/);
  });

  it("refresh before render still populates, null bank returns null", () => {
    const NIS2 = loadOverview();
    const bank = loadJson("data/nis2-assessment.json");
    const doc = makeDoc();
    const host = makeHost(doc);
    const model = NIS2.overview.refresh(host, bank, {}, 3.0, { doc });
    assert.ok(model, "refresh on an empty host populates the sections");
    assert.equal(NIS2.overview.render(host, { bank: null, responses: {}, target: 3.0, doc }), null);
    assert.equal(NIS2.overview.refresh(host, null, {}, 3.0, { doc }), null);
  });
});
