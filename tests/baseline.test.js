"use strict";

// NIS-033: Baseline import and radar overlay with deltas (FR-I3).
// Acceptance: a previous polygon and a per-domain delta are shown.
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

// --- Minimal fake DOM (mirrors tests/radar.test.js + import.test.js) ---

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

FakeElement.prototype.hasAttribute = function (name) {
  return Object.prototype.hasOwnProperty.call(this.attrs, name);
};

FakeElement.prototype.removeAttribute = function (name) {
  delete this.attrs[name];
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

FakeElement.prototype.click = function () {
  const handlers = this._listeners.click || [];
  for (const fn of handlers) {
    fn.call(this, {});
  }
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

function makeHost(doc, id) {
  const host = new FakeElement("div", doc);
  host.setAttribute("id", id || "overview-root");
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

function fire(el, type, event) {
  const handlers = el._listeners[type] || [];
  for (const fn of handlers) {
    fn.call(el, event || {});
  }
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

function loadOverview() {
  const sandbox = { console };
  sandbox.window = sandbox;
  sandbox.globalThis = sandbox;
  sandbox.self = sandbox;
  vm.createContext(sandbox);
  vm.runInContext(read("js/scoring.js"), sandbox, { filename: "js/scoring.js" });
  sandbox.NIS2_ASSESSMENT = loadJson("data/nis2-assessment.json");
  vm.runInContext(read("js/overview.js"), sandbox, { filename: "js/overview.js" });
  return sandbox.NIS2;
}

function loadStateOnly() {
  const sandbox = { console };
  sandbox.window = sandbox;
  sandbox.globalThis = sandbox;
  sandbox.self = sandbox;
  vm.createContext(sandbox);
  vm.runInContext(read("js/state.js"), sandbox, { filename: "js/state.js" });
  return sandbox.NIS2.state;
}

function loadScoringAndState() {
  const sandbox = { console };
  sandbox.window = sandbox;
  sandbox.globalThis = sandbox;
  sandbox.self = sandbox;
  vm.createContext(sandbox);
  vm.runInContext(read("js/scoring.js"), sandbox, { filename: "js/scoring.js" });
  vm.runInContext(read("js/state.js"), sandbox, { filename: "js/state.js" });
  return sandbox.NIS2;
}

function answeredResponses(bank, score) {
  const out = {};
  for (const d of bank.domains) {
    for (const q of d.questions || []) {
      out[q.id] = { score, notes: "" };
    }
  }
  return out;
}

function halfResponses(bank, lowScore, highScore) {
  const out = {};
  bank.domains.forEach((d, di) => {
    for (const q of d.questions || []) {
      out[q.id] = { score: di % 2 === 0 ? lowScore : highScore, notes: "" };
    }
  });
  return out;
}

describe("NIS-033 hygiene (SPEC 2.5, NFR-6)", () => {
  it("stays classic with no fetch/innerHTML and keeps Tab 1 vendor-neutral", () => {
    for (const rel of ["js/radar.js", "js/overview.js", "js/state.js", "js/app.js"]) {
      const code = read(rel);
      assert.doesNotMatch(code, /^\s*import\s+/m, `${rel}: no ES import`);
      assert.doesNotMatch(code, /^\s*export\s+(default|const|let|var|function|class|\{)/m, `${rel}: no ES export`);
      assert.doesNotMatch(code, /fetch\s*\(/, `${rel}: no fetch()`);
      assert.doesNotMatch(code, /innerHTML/, `${rel}: no innerHTML`);
    }
    const baselineSlice = read("js/state.js").slice(read("js/state.js").indexOf("NIS-033") !== -1 ? read("js/state.js").indexOf("NIS-033") : 0);
    assert.ok(!/OpenShift/i.test(baselineSlice), "baseline logic must not mention product names");
  });

  it("exposes the baseline API", () => {
    const NIS2 = loadRadar();
    for (const name of ["buildRadarModel", "buildChartConfig", "formatDelta", "buildDataRows", "buildDataTable", "syncDataTable"]) {
      assert.ok(NIS2.radar[name] !== undefined, `radar must expose ${name}`);
    }
    const ov = loadOverview();
    assert.ok(ov.overview.formatDelta !== undefined, "overview must expose formatDelta");
    const state = loadStateOnly();
    for (const name of ["renderBaselineControls", "baselineDefaultStatusText", "MAX_IMPORT_BYTES"]) {
      assert.ok(state[name] !== undefined, `state must expose ${name}`);
    }
  });

  it("index.html hosts baseline controls in Tab 2 and CSS styles them", () => {
    const html = read("index.html");
    assert.ok(html.includes('id="baseline-controls"'), "Tab 2 needs #baseline-controls");
    assert.ok(html.indexOf('id="baseline-controls"') < html.indexOf('id="overview-root"'), "baseline controls sit above the chart");
    const css = read("css/layout.css");
    for (const cls of [".nis2-baseline-controls", ".nis2-baseline-status"]) {
      assert.ok(css.includes(cls), `layout.css must style ${cls}`);
    }
    assert.ok(css.includes("#nis2-baseline-clear"), "clear button must be styled");
  });
});

describe("NIS-033 radar: previous polygon + per-domain delta (FR-I3)", () => {
  it("builds baseline + deltas (current minus baseline) when provided", () => {
    const NIS2 = loadRadar();
    const bank = loadJson("data/nis2-assessment.json");
    const current = halfResponses(bank, 3, 1);
    const baseline = halfResponses(bank, 1, 1);
    const model = JSON.parse(JSON.stringify(NIS2.radar.buildRadarModel(bank, current, 3.0, { baselineResponses: baseline })));
    assert.equal(model.hasBaseline, true, "scored baseline must flag hasBaseline");
    assert.equal(model.baseline.length, 13);
    assert.equal(model.deltas.length, 13);
    // Even domains: current 3, baseline 1 -> delta +2. Odd: 1 vs 1 -> 0.
    assert.equal(model.baseline[0], 1);
    assert.equal(model.deltas[0], 2);
    assert.equal(model.deltas[1], 0);
    assert.equal(NIS2.radar.formatDelta(1.04), "+1.0");
    assert.equal(NIS2.radar.formatDelta(-0.5), "-0.5");
    assert.equal(NIS2.radar.formatDelta(0), "0.0");
    assert.equal(NIS2.radar.formatDelta(null), "No data");
  });

  it("stays backwards compatible without a baseline (2 datasets, 3 columns)", () => {
    const NIS2 = loadRadar();
    const bank = loadJson("data/nis2-assessment.json");
    const model = JSON.parse(JSON.stringify(NIS2.radar.buildRadarModel(bank, {}, 3.0)));
    assert.equal(model.hasBaseline, false);
    assert.equal(model.baseline, null);
    assert.equal(model.deltas, null);
    const config = JSON.parse(JSON.stringify(NIS2.radar.buildChartConfig(model)));
    assert.equal(config.data.datasets.length, 2, "no baseline keeps Current + Target only");
    assert.equal(config.data.datasets[0].label, "Current");
    assert.equal(config.data.datasets[1].label, "Target");
    const rows = JSON.parse(JSON.stringify(NIS2.radar.buildDataRows(model)));
    assert.equal(rows.length, 13);
    assert.equal(rows[0].delta, null);
    const doc = makeDoc();
    const built = NIS2.radar.buildDataTable(doc, model);
    const headers = findAll(built.table, (n) => n.tagName === "TH" && n.getAttribute("scope") === "col");
    assert.deepEqual(headers.map((h) => h.textContent), ["Domain", "Current", "Target"]);
  });

  it("adds the Baseline dataset + table columns when a baseline exists", () => {
    const NIS2 = loadRadar();
    const bank = loadJson("data/nis2-assessment.json");
    const current = halfResponses(bank, 3, 1);
    const baseline = halfResponses(bank, 1, 1);
    const model = JSON.parse(JSON.stringify(NIS2.radar.buildRadarModel(bank, current, 3.0, { baselineResponses: baseline })));
    const config = JSON.parse(JSON.stringify(NIS2.radar.buildChartConfig(model)));
    assert.equal(config.data.datasets.length, 3, "baseline adds a third polygon");
    assert.equal(config.data.datasets[2].label, "Baseline");
    assert.equal(config.data.datasets[2].data.length, 13);
    const doc = makeDoc();
    const built = NIS2.radar.buildDataTable(doc, model);
    const headers = findAll(built.table, (n) => n.tagName === "TH" && n.getAttribute("scope") === "col");
    assert.deepEqual(headers.map((h) => h.textContent), ["Domain", "Current", "Baseline", "Change", "Target"]);
    const cells = findAll(built.table, (n) => n.tagName === "TD");
    assert.equal(cells.length, 13 * 4, "13 rows x Current + Baseline + Change + Target");
    assert.match(built.table.textContent, /\+2\.0/);
    // Status + aria name mention the baseline.
    assert.match(NIS2.radar.statusText(model), /Baseline 13 of 13 domains/);
    assert.match(NIS2.radar.ariaLabelText(model), /baseline/);
  });

  it("an unscored baseline never draws a flat zero polygon", () => {
    const NIS2 = loadRadar();
    const bank = loadJson("data/nis2-assessment.json");
    const model = JSON.parse(JSON.stringify(NIS2.radar.buildRadarModel(bank, halfResponses(bank, 2, 2), 3.0, { baselineResponses: {} })));
    assert.equal(model.hasBaseline, false, "empty baseline must not overlay");
    const config = JSON.parse(JSON.stringify(NIS2.radar.buildChartConfig(model)));
    assert.equal(config.data.datasets.length, 2);
  });

  it("render draws the overlay and refresh swaps the layout without losing the canvas when scores change", () => {
    const FakeChart = makeFakeChart();
    const NIS2 = loadRadar({ Chart: FakeChart });
    const bank = loadJson("data/nis2-assessment.json");
    const doc = makeDoc();
    const host = makeHost(doc);
    const current = halfResponses(bank, 3, 1);
    const baseline = halfResponses(bank, 1, 1);
    NIS2.radar.render(host, { bank, responses: current, target: 3.0, baselineResponses: baseline, doc, Chart: FakeChart });
    assert.equal(FakeChart.instances.length, 1);
    assert.equal(FakeChart.instances[0].data.datasets.length, 3);
    const canvasBefore = findAll(host, (n) => n.tagName === "CANVAS")[0];
    // Same-layout refresh (still baseline): canvas preserved, chart.update called.
    const improved = halfResponses(bank, 4, 2);
    const model = JSON.parse(JSON.stringify(NIS2.radar.refresh(host, bank, improved, 3.0, { baselineResponses: baseline })));
    assert.equal(model.deltas[0], 3, "4 minus baseline 1");
    assert.equal(FakeChart.instances.length, 1, "same-layout refresh must not rebuild the chart");
    assert.equal(findAll(host, (n) => n.tagName === "CANVAS")[0], canvasBefore);
    assert.equal(FakeChart.instances[0].updateCalls, 1);
    // Delta cells update in place.
    assert.match(host.textContent, /\+3\.0/);
  });
});

describe("NIS-033 overview: baseline + delta columns (FR-I3)", () => {
  it("buildScoreRows adds baseline/delta and the overall change", () => {
    const NIS2 = loadOverview();
    const bank = loadJson("data/nis2-assessment.json");
    const current = halfResponses(bank, 3, 1);
    const baseline = halfResponses(bank, 1, 1);
    const model = JSON.parse(JSON.stringify(NIS2.overview.buildScoreRows(bank, current, 3.0, baseline)));
    assert.equal(model.hasBaseline, true);
    assert.equal(model.rows.length, 13);
    assert.equal(model.rows[0].baseline, 1);
    assert.equal(model.rows[0].delta, 2);
    assert.equal(model.baselineOverall, 1);
    // 7 even domains at 3 + 6 odd domains at 1 -> 27/13 current, 1 baseline.
    assert.ok(Math.abs(model.overallDelta - 14 / 13) < 1e-9, `overallDelta is 14/13, got ${model.overallDelta}`);
    assert.equal(NIS2.overview.formatDelta(2), "+2.0");
    assert.equal(NIS2.overview.formatDelta(null), "—");
  });

  it("keeps the NIS-022 layout without a baseline", () => {
    const NIS2 = loadOverview();
    const bank = loadJson("data/nis2-assessment.json");
    const model = JSON.parse(JSON.stringify(NIS2.overview.buildScoreRows(bank, {}, 3.0)));
    assert.equal(model.hasBaseline, false);
    for (const row of model.rows) {
      assert.equal(row.baseline, null);
      assert.equal(row.delta, null);
    }
  });

  it("render adds Baseline/Change columns + deltas only when a baseline exists", () => {
    const NIS2 = loadOverview();
    const bank = loadJson("data/nis2-assessment.json");
    const doc = makeDoc();
    const host = makeHost(doc);
    const plain = NIS2.overview.render(host, { bank, responses: halfResponses(bank, 2, 2), target: 3.0, doc });
    let headers = findAll(host, (n) => n.tagName === "TH" && n.getAttribute("scope") === "col").map((h) => h.textContent);
    assert.deepEqual(headers, ["Domain", "Score", "Target", "Gap", "Answered"]);
    assert.ok(!plain.scoreModel.hasBaseline);
    const current = halfResponses(bank, 3, 1);
    const baseline = halfResponses(bank, 1, 1);
    NIS2.overview.render(host, { bank, responses: current, target: 3.0, baselineResponses: baseline, doc });
    headers = findAll(host, (n) => n.tagName === "TH" && n.getAttribute("scope") === "col").map((h) => h.textContent);
    assert.deepEqual(headers, ["Domain", "Score", "Baseline", "Change", "Target", "Gap", "Answered"]);
    assert.match(host.textContent, /\+2\.0/);
    assert.match(host.textContent, /Baseline/);
  });
});

describe("NIS-033 baseline import controls (FR-I3)", () => {
  function validExport(bank, score, org) {
    const ids = [];
    for (const d of bank.domains) {
      for (const q of d.questions || []) {
        ids.push(q.id);
        if (ids.length >= 2) break;
      }
      if (ids.length >= 2) break;
    }
    return JSON.stringify({
      exportVersion: "1.2.0",
      assessmentSchemaVersion: "1.2.0",
      exportedAt: "2026-09-01T10:00:00.000Z",
      metadata: { organization: org || "Example AB", entityClassification: "essential", targetBaseline: 3.0 },
      responses: { [ids[0]]: { score }, [ids[1]]: { score } },
      computed: { domainScores: {}, overall: null },
    });
  }

  it("renders a file input + clear button + live status", () => {
    const state = loadStateOnly();
    const doc = makeDoc();
    const host = makeHost(doc, "baseline-controls");
    const controls = state.renderBaselineControls(host, { doc, getBank: () => loadJson("data/nis2-assessment.json"), onBaseline: () => {}, onClear: () => {} });
    assert.ok(controls && controls.input && controls.clearButton && controls.statusEl);
    assert.equal(controls.input.getAttribute("id"), "nis2-baseline-file");
    assert.equal(controls.clearButton.getAttribute("id"), "nis2-baseline-clear");
    assert.equal(controls.statusEl.getAttribute("aria-live"), "polite");
    assert.match(controls.statusEl.textContent, /baseline/i);
    assert.match(controls.statusEl.textContent, /untouched/);
  });

  it("a valid file sets the baseline without touching live answers", () => {
    const state = loadStateOnly();
    const bank = loadJson("data/nis2-assessment.json");
    const json = validExport(bank, 1);
    const doc = makeDoc();
    const host = makeHost(doc, "baseline-controls");
    let applied = null;
    const live = { responses: { keep: 1 } };
    const snapshot = JSON.stringify(live);
    const controls = state.renderBaselineControls(host, {
      doc,
      getBank: () => bank,
      readFile: (f, cb) => cb(null, json),
      onBaseline: (baselineState) => { applied = baselineState; },
    });
    controls.input.files = [{ name: "old-report.json", size: json.length }];
    fire(controls.input, "change");
    assert.ok(applied, "onBaseline must run for a valid file");
    assert.ok(applied.responses, "baseline carries responses");
    assert.equal(applied.exportedAt, "2026-09-01T10:00:00.000Z");
    assert.equal(applied.sourceName, "old-report.json");
    assert.equal(JSON.stringify(live), snapshot, "live answers untouched");
    assert.match(controls.statusEl.textContent, /Baseline set/);
    assert.match(controls.statusEl.textContent, /Change shows current minus baseline/);
  });

  it("invalid and oversize files never set a baseline", () => {
    const state = loadStateOnly();
    const bank = loadJson("data/nis2-assessment.json");
    const doc = makeDoc();
    const host = makeHost(doc, "baseline-controls");
    let calls = 0;
    const controls = state.renderBaselineControls(host, {
      doc,
      getBank: () => bank,
      readFile: (f, cb) => cb(null, "{broken"),
      onBaseline: () => { calls += 1; },
    });
    controls.input.files = [{ name: "broken.json", size: 8 }];
    fire(controls.input, "change");
    assert.equal(calls, 0);
    assert.match(controls.statusEl.textContent, /Baseline import failed/);
    assert.match(controls.statusEl.textContent, /left unchanged/);
    // Oversize rejected before reading.
    let reads = 0;
    const big = state.renderBaselineControls(makeHost(makeDoc(), "baseline-controls"), {
      doc: makeDoc(),
      getBank: () => bank,
      readFile: (f, cb) => { reads += 1; cb(null, "{}"); },
      onBaseline: () => { calls += 1; },
    });
    big.input.files = [{ name: "huge.json", size: state.MAX_IMPORT_BYTES + 1 }];
    fire(big.input, "change");
    assert.equal(reads, 0);
    assert.equal(calls, 0);
    assert.match(big.statusEl.textContent, /2 MB/);
  });

  it("unknown IDs warn but still set the baseline; clear resets", () => {
    const NIS2 = loadScoringAndState();
    const bank = loadJson("data/nis2-assessment.json");
    const doc = makeDoc();
    const host = makeHost(doc, "baseline-controls");
    const parsed = JSON.parse(validExport(bank, 2));
    parsed.responses["future-q-9"] = { score: 2 };
    let applied = null;
    let cleared = 0;
    const controls = NIS2.state.renderBaselineControls(host, {
      doc,
      getBank: () => bank,
      readFile: (f, cb) => cb(null, JSON.stringify(parsed)),
      onBaseline: (b) => { applied = b; },
      onClear: () => { cleared += 1; },
    });
    controls.input.files = [{ name: "newer.json", size: 99 }];
    fire(controls.input, "change");
    assert.ok(applied);
    assert.ok(!Object.prototype.hasOwnProperty.call(applied.responses, "future-q-9"), "unknowns dropped");
    assert.match(controls.statusEl.textContent, /Warnings:/);
    controls.clearButton.click();
    assert.equal(cleared, 1);
    assert.match(controls.statusEl.textContent, /previous report as a baseline/);
  });
});

describe("NIS-033 app wiring (FR-I3)", () => {
  function loadApp() {
    const sandbox = { console };
    sandbox.window = sandbox;
    sandbox.globalThis = sandbox;
    sandbox.self = sandbox;
    vm.createContext(sandbox);
    vm.runInContext(read("js/strings.js"), sandbox, { filename: "js/strings.js" });
    vm.runInContext(read("js/scoring.js"), sandbox, { filename: "js/scoring.js" });
    vm.runInContext(read("js/state.js"), sandbox, { filename: "js/state.js" });
    vm.runInContext(read("js/radar.js"), sandbox, { filename: "js/radar.js" });
    vm.runInContext(read("js/overview.js"), sandbox, { filename: "js/overview.js" });
    sandbox.NIS2_ASSESSMENT = loadJson("data/nis2-assessment.json");
    sandbox.document = { getElementById() { return null; }, addEventListener() {} };
    sandbox.location = { hash: "" };
    sandbox.history = {};
    sandbox.addEventListener = function () {};
    vm.runInContext(read("js/app.js"), sandbox, { filename: "js/app.js" });
    return sandbox.NIS2;
  }

  it("stores the baseline in memory and clears it", () => {
    const NIS2 = loadApp();
    assert.ok(typeof NIS2.app.setBaseline === "function");
    assert.ok(typeof NIS2.app.clearBaseline === "function");
    assert.ok(typeof NIS2.app.getBaselineResponses === "function");
    assert.ok(typeof NIS2.app.initBaselineControls === "function");
    assert.equal(NIS2.app.getBaselineResponses(), null);
    assert.equal(NIS2.app.setBaseline(null), false);
    assert.equal(NIS2.app.setBaseline({ responses: { a: { score: 1 } }, metadata: null }), true);
    assert.deepEqual(NIS2.app.getBaselineResponses(), { a: { score: 1 } });
    NIS2.app.clearBaseline();
    assert.equal(NIS2.app.getBaselineResponses(), null);
  });

  it("initOverview/refreshOverview thread the stored baseline into radar + overview", () => {
    const code = read("js/app.js");
    assert.ok(code.includes("baselineResponses"), "app must thread baselineResponses");
    assert.ok(code.includes("initBaselineControls"), "app must init baseline controls");
    assert.ok(code.includes("currentBaseline"), "app must hold the baseline in memory");
  });
});
