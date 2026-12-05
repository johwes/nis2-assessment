"use strict";

// NIS-023: Accessible chart alternative (FR-S4, NFR-3).
// Acceptance: the data table is available to screen readers, axe passes.
// Axe itself is not vendored (offline, zero-deps), so this suite asserts the
// axe-relevant structure directly: named canvas, describedby link, captioned
// table with scoped headers, live region, keyboard reachability, and live
// updates that preserve focus/disclosure state.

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
  this.height = 0;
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

FakeElement.prototype.getContext = function (kind) {
  if (kind !== "2d") {
    return null;
  }
  if (!this._ctx) {
    this._ctx = { canvas: this, kind: "2d" };
  }
  return this._ctx;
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

function idsOf(root) {
  return findAll(root, (n) => n.getAttribute && n.getAttribute("id")).map((n) =>
    n.getAttribute("id")
  );
}

function loadRadar(extraGlobals) {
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
  vm.runInContext(read("js/scoring.js"), sandbox, { filename: "js/scoring.js" });
  sandbox.NIS2_ASSESSMENT = loadJson("data/nis2-assessment.json");
  vm.runInContext(read("js/radar.js"), sandbox, { filename: "js/radar.js" });
  assert.ok(sandbox.NIS2 && sandbox.NIS2.radar, "radar.js must expose NIS2.radar");
  return sandbox.NIS2;
}

function makeFakeChart() {
  const seen = [];
  function FakeChart(ctx, config) {
    const instance = {
      ctx,
      config,
      data: config.data,
      options: config.options,
      updateCalls: 0,
      destroyed: false,
      update() {
        this.updateCalls += 1;
      },
      destroy() {
        this.destroyed = true;
      },
    };
    seen.push(instance);
    return instance;
  }
  FakeChart.instances = seen;
  return FakeChart;
}

describe("NIS-023 hygiene (SPEC 2.5, NFR-6)", () => {
  it("stays a classic script with no fetch/innerHTML", () => {
    const code = read("js/radar.js");
    assert.doesNotMatch(code, /^\s*import\s+/m, "no ES import syntax (SPEC 2.5)");
    assert.doesNotMatch(code, /^\s*export\s+(default|const|let|var|function|class|\{)/m, "no ES export syntax");
    assert.doesNotMatch(code, /fetch\s*\(/, "no fetch() for data");
    assert.doesNotMatch(code, /innerHTML/, "no innerHTML (NFR-6)");
    assert.ok(code.includes("textContent"), "must render with textContent");
  });

  it("exposes the accessible-table API", () => {
    const NIS2 = loadRadar();
    for (const name of ["TABLE_ID", "formatTableScore", "buildDataRows", "buildDataTable"]) {
      assert.ok(NIS2.radar[name] !== undefined, `radar must expose ${name}`);
    }
  });

  it("layout.css styles the data-table disclosure without display:none hiding", () => {
    const css = read("css/layout.css");
    for (const cls of [".nis2-radar-data", ".nis2-radar-table"]) {
      assert.ok(css.includes(cls), `layout.css must style ${cls}`);
    }
    // The SR table must never be display:none-hidden; collapsed <details>
    // keeps it in the accessibility tree, unlike display:none.
    const dataBlock = css.slice(css.indexOf(".nis2-radar-data"));
    assert.doesNotMatch(dataBlock.slice(0, 2000), /display\s*:\s*none/, "data table must not be display:none");
    assert.ok(css.includes("summary:focus-visible"), "disclosure must show a focus ring");
  });
});

describe("NIS-023 pure data-table model (FR-S4)", () => {
  it("builds one row per axis with readable current/target text", () => {
    const NIS2 = loadRadar();
    const bank = loadJson("data/nis2-assessment.json");
    const model = NIS2.radar.buildRadarModel(bank, {}, 3.0);
    const rows = JSON.parse(JSON.stringify(NIS2.radar.buildDataRows(model)));
    assert.equal(rows.length, 13);
    for (const row of rows) {
      assert.ok(row.label.length > 0, "each row names its domain");
      assert.equal(row.current, null);
      assert.equal(row.currentText, "No data");
      assert.equal(row.target, 3.0);
      assert.equal(row.targetText, "3.0");
    }
    assert.equal(NIS2.radar.formatTableScore(null), "No data");
    assert.equal(NIS2.radar.formatTableScore(2), "2.0");
    assert.equal(NIS2.radar.formatTableScore(2.55), "2.6");
  });

  it("returns no rows for a missing/empty model instead of throwing", () => {
    const NIS2 = loadRadar();
    assert.deepEqual(JSON.parse(JSON.stringify(NIS2.radar.buildDataRows(null))), []);
    assert.deepEqual(JSON.parse(JSON.stringify(NIS2.radar.buildDataRows({}))), []);
  });
});

describe("NIS-023 axe-structural checks: canvas name, table semantics, live region", () => {
  it("render gives the canvas an accessible name linked to the table + status", () => {
    const FakeChart = makeFakeChart();
    const NIS2 = loadRadar({ Chart: FakeChart });
    const bank = loadJson("data/nis2-assessment.json");
    const doc = makeDoc();
    const host = makeHost(doc);
    NIS2.radar.render(host, { bank, responses: {}, target: 3.0, doc, Chart: FakeChart });
    const canvases = findAll(host, (n) => n.tagName === "CANVAS");
    assert.equal(canvases.length, 1);
    const canvas = canvases[0];
    // axe: canvas with role=img must have an accessible name.
    assert.equal(canvas.getAttribute("role"), "img");
    const name = canvas.getAttribute("aria-label") || "";
    assert.ok(name.includes("Maturity radar"), "canvas needs an accessible name");
    assert.ok(name.includes("Ch 1"), "name must summarise the axes");
    // Keyboard reachability (NFR-3).
    assert.equal(canvas.getAttribute("tabindex"), "0");
    // Describedby must resolve to elements that exist exactly once (axe id rules).
    const describedby = (canvas.getAttribute("aria-describedby") || "").split(/\s+/).filter(Boolean);
    assert.ok(describedby.includes(NIS2.radar.TABLE_ID), "canvas must reference the data table");
    assert.ok(describedby.includes(NIS2.radar.STATUS_ID), "canvas must reference the live status");
    const allIds = idsOf(host);
    assert.equal(new Set(allIds).size, allIds.length, "no duplicate ids (axe)");
    for (const ref of describedby) {
      const hits = findAll(host, (n) => n.getAttribute && n.getAttribute("id") === ref);
      assert.equal(hits.length, 1, `aria-describedby target #${ref} must exist exactly once`);
    }
    // Live text alternative stays (FR-S4).
    const status = findAll(
      host,
      (n) => n.tagName === "P" && (n.getAttribute("class") || "").includes("nis2-radar-status")
    );
    assert.equal(status.length, 1);
    assert.equal(status[0].getAttribute("aria-live"), "polite");
    assert.match(status[0].textContent, /0 of 13 domains scored/);
  });

  it("render includes a captioned data table with scoped headers (axe table rules)", () => {
    const FakeChart = makeFakeChart();
    const NIS2 = loadRadar({ Chart: FakeChart });
    const bank = loadJson("data/nis2-assessment.json");
    const doc = makeDoc();
    const host = makeHost(doc);
    NIS2.radar.render(host, { bank, responses: {}, target: 3.0, doc, Chart: FakeChart });
    const tables = findAll(host, (n) => n.tagName === "TABLE");
    assert.equal(tables.length, 1, "radar wrapper must hold exactly one data table");
    const table = tables[0];
    assert.equal(table.getAttribute("id"), NIS2.radar.TABLE_ID);
    // Caption = accessible table name.
    const captions = findAll(table, (n) => n.tagName === "CAPTION");
    assert.equal(captions.length, 1);
    assert.ok(captions[0].textContent.length > 10, "caption must describe the table");
    // Column headers with scope=col.
    const colHeaders = findAll(table, (n) => n.tagName === "TH" && n.getAttribute("scope") === "col");
    assert.deepEqual(
      colHeaders.map((h) => h.textContent),
      ["Domain", "Current", "Target"]
    );
    // One body row per domain with a row header (scope=row).
    const rowHeaders = findAll(table, (n) => n.tagName === "TH" && n.getAttribute("scope") === "row");
    assert.equal(rowHeaders.length, 13);
    assert.equal(new Set(rowHeaders.map((h) => h.textContent)).size, 13, "row headers must be distinct");
    const bodyCells = findAll(table, (n) => n.tagName === "TD");
    assert.equal(bodyCells.length, 26, "13 rows x Current + Target");
    // Keyboard-operable disclosure: <details><summary> is natively operable.
    const details = findAll(host, (n) => n.tagName === "DETAILS");
    assert.equal(details.length, 1);
    const summaries = findAll(host, (n) => n.tagName === "SUMMARY");
    assert.equal(summaries.length, 1);
    assert.match(summaries[0].textContent, /data table/i);
    // The disclosure must not hide the table with hidden/display:none.
    assert.equal(table.getAttribute("hidden"), null);
  });

  it("empty scores read as 'No data' instead of a bare dash", () => {
    const FakeChart = makeFakeChart();
    const NIS2 = loadRadar({ Chart: FakeChart });
    const bank = loadJson("data/nis2-assessment.json");
    const doc = makeDoc();
    const host = makeHost(doc);
    NIS2.radar.render(host, { bank, responses: {}, target: 3.0, doc, Chart: FakeChart });
    assert.match(host.textContent, /No data/);
  });
});

describe("NIS-023 live alternative: table + text update together, focus preserved", () => {
  it("refresh updates chart, canvas name, status and table cells in place", () => {
    const FakeChart = makeFakeChart();
    const NIS2 = loadRadar({ Chart: FakeChart });
    const bank = loadJson("data/nis2-assessment.json");
    const doc = makeDoc();
    const host = makeHost(doc);
    NIS2.radar.render(host, { bank, responses: {}, target: 3.0, doc, Chart: FakeChart });
    const canvasBefore = findAll(host, (n) => n.tagName === "CANVAS")[0];
    const detailsBefore = findAll(host, (n) => n.tagName === "DETAILS")[0];
    const tableBefore = findAll(host, (n) => n.tagName === "TABLE")[0];
    const chart = FakeChart.instances[0];
    const id0 = bank.domains[0].questions[0].id;
    const id1 = bank.domains[0].questions[1].id;
    const model = JSON.parse(
      JSON.stringify(
        NIS2.radar.refresh(host, bank, { [id0]: { score: 4 }, [id1]: { score: 2 } }, 3.0)
      )
    );
    assert.equal(model.current[0], 3.0);
    assert.equal(chart.updateCalls, 1);
    // Same DOM nodes: no rebuild, so focus and <details> open state survive.
    assert.equal(findAll(host, (n) => n.tagName === "CANVAS")[0], canvasBefore);
    assert.equal(findAll(host, (n) => n.tagName === "DETAILS")[0], detailsBefore);
    assert.equal(findAll(host, (n) => n.tagName === "TABLE")[0], tableBefore);
    // Canvas name + status + table cells all reflect the new scores.
    const canvasAfter = findAll(host, (n) => n.tagName === "CANVAS")[0];
    assert.ok((canvasAfter.getAttribute("aria-label") || "").includes("current 3"));
    const status = findAll(
      host,
      (n) => n.tagName === "P" && (n.getAttribute("class") || "").includes("nis2-radar-status")
    )[0];
    assert.match(status.textContent, /1 of 13 domains scored/);
    assert.match(tableBefore.textContent, /3\.0/);
    // Table row count is stable across updates.
    assert.equal(
      findAll(tableBefore, (n) => n.tagName === "TH" && n.getAttribute("scope") === "row").length,
      13
    );
    // A second refresh with no answers returns the table to "No data".
    NIS2.radar.refresh(host, bank, {}, 3.0);
    assert.match(tableBefore.textContent, /No data/);
    assert.equal(chart.data.datasets[0].data[0], null);
  });
});
