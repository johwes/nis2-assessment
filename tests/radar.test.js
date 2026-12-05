"use strict";

// NIS-021: 13-axis radar chart — current and target (FR-S3, updates live).
// Acceptance: 13 axes, current + target datasets, live updates.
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

// --- Minimal fake DOM (mirrors tests/progress.test.js) ---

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

// Fake Chart.js constructor: records configs, exposes data + update().
function makeFakeChart() {
  const seen = [];
  function FakeChart(ctx, config) {
    const instance = {
      ctx,
      config,
      data: JSON.parse(JSON.stringify(config.data)),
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
    // Keep a live link like real Chart.js: chart.data mirrors config.data.
    instance.data = config.data;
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
  // Bank global as loaded via data/generated in the browser.
  sandbox.NIS2_ASSESSMENT = loadJson("data/nis2-assessment.json");
  vm.runInContext(read("js/radar.js"), sandbox, { filename: "js/radar.js" });
  assert.ok(sandbox.NIS2 && sandbox.NIS2.radar, "radar.js must expose NIS2.radar");
  return sandbox.NIS2;
}

describe("NIS-021 hygiene (SPEC 2.5, NFR-6)", () => {
  it("stays a classic script with no fetch/innerHTML", () => {
    const code = read("js/radar.js");
    assert.doesNotMatch(code, /^\s*import\s+/m, "no ES import syntax (SPEC 2.5)");
    assert.doesNotMatch(code, /^\s*export\s+(default|const|let|var|function|class|\{)/m, "no ES export syntax");
    assert.doesNotMatch(code, /fetch\s*\(/, "no fetch() for data");
    assert.doesNotMatch(code, /innerHTML/, "no innerHTML (NFR-6)");
    assert.ok(code.includes("textContent"), "must render with textContent");
  });

  it("exposes the radar API", () => {
    const NIS2 = loadRadar();
    for (const name of [
      "buildRadarModel",
      "buildChartConfig",
      "statusText",
      "render",
      "refresh",
      "destroy",
      "axisLabel",
      "normalizeTarget",
    ]) {
      assert.ok(NIS2.radar[name] !== undefined, `radar must expose ${name}`);
    }
  });

  it("index.html loads the vendored chart before radar.js and keeps #overview-root", () => {
    const html = read("index.html");
    assert.ok(html.includes('src="vendor/chart.umd.min.js"'), "must load vendored Chart.js");
    assert.ok(html.includes('src="js/radar.js"'), "must load js/radar.js as a classic script");
    assert.ok(
      html.indexOf("vendor/chart.umd.min.js") < html.indexOf("js/radar.js"),
      "Chart.js must load before radar.js"
    );
    assert.ok(html.includes('id="overview-root"'), "Tab 2 needs #overview-root");
  });

  it("layout.css styles the radar container, canvas holder and status", () => {
    const css = read("css/layout.css");
    for (const cls of [".nis2-radar", ".nis2-radar-canvas-holder", ".nis2-radar-status"]) {
      assert.ok(css.includes(cls), `layout.css must style ${cls}`);
    }
  });
});

describe("NIS-021 pure model: 13 axes, current + target", () => {
  it("builds 13 labelled axes with null current and a flat target when empty", () => {
    const NIS2 = loadRadar();
    const bank = loadJson("data/nis2-assessment.json");
    const model = JSON.parse(JSON.stringify(NIS2.radar.buildRadarModel(bank, {}, 3.0)));
    assert.equal(model.labels.length, 13);
    assert.equal(model.current.length, 13);
    assert.equal(model.target.length, 13);
    assert.equal(model.total, 13);
    assert.equal(model.scored, 0);
    assert.equal(model.targetValue, 3.0);
    for (const v of model.current) {
      assert.equal(v, null);
    }
    for (const v of model.target) {
      assert.equal(v, 3.0);
    }
    // Labels are distinct per chapter.
    assert.equal(new Set(model.labels).size, 13);
  });

  it("computes domain means and excludes N/A from the current polygon", () => {
    const NIS2 = loadRadar();
    const bank = loadJson("data/nis2-assessment.json");
    const d0 = bank.domains[0];
    const responses = {
      [d0.questions[0].id]: { score: 1, notes: "" },
      [d0.questions[1].id]: { score: 3, notes: "" },
    };
    const model = JSON.parse(JSON.stringify(NIS2.radar.buildRadarModel(bank, responses, 3.0)));
    assert.equal(model.current[0], 2.0);
    assert.equal(model.scored, 1);
    // N/A answers never contribute: an all-N/A domain stays null.
    const naResponses = {};
    for (const q of d0.questions) {
      naResponses[q.id] = { score: 4, na: true, naJustification: "outsourced" };
    }
    const naModel = JSON.parse(JSON.stringify(NIS2.radar.buildRadarModel(bank, naResponses, 3.0)));
    assert.equal(naModel.current[0], null);
    assert.equal(naModel.scored, 0);
  });

  it("normalises invalid targets instead of throwing", () => {
    const NIS2 = loadRadar();
    const bank = loadJson("data/nis2-assessment.json");
    assert.equal(NIS2.radar.normalizeTarget("bogus", 3.0), 3.0);
    assert.equal(NIS2.radar.normalizeTarget(99, 3.0), 3.0);
    assert.equal(NIS2.radar.normalizeTarget(2.5, 3.0), 2.5);
    const model = JSON.parse(JSON.stringify(NIS2.radar.buildRadarModel(bank, {}, "bogus")));
    assert.equal(model.targetValue, 3.0);
  });

  it("returns null for a missing bank and tolerates malformed input", () => {
    const NIS2 = loadRadar();
    assert.equal(NIS2.radar.buildRadarModel(null, {}, 3.0), null);
    assert.equal(NIS2.radar.statusText(null), "No assessment data. Answer questions in Tab 1 to draw the chart.");
    const empty = JSON.parse(JSON.stringify(NIS2.radar.buildRadarModel({ domains: [] }, {}, 3.0)));
    assert.deepEqual(empty.labels, []);
    assert.deepEqual(empty.current, []);
  });

  it("buildChartConfig is a radar config with Current + Target datasets scaled 0-4", () => {
    const NIS2 = loadRadar();
    const bank = loadJson("data/nis2-assessment.json");
    const model = JSON.parse(JSON.stringify(NIS2.radar.buildRadarModel(bank, {}, 2.5)));
    const config = JSON.parse(JSON.stringify(NIS2.radar.buildChartConfig(model)));
    assert.equal(config.type, "radar");
    assert.equal(config.data.labels.length, 13);
    assert.equal(config.data.datasets.length, 2);
    assert.equal(config.data.datasets[0].label, "Current");
    assert.equal(config.data.datasets[1].label, "Target");
    assert.deepEqual(config.data.datasets[1].data, new Array(13).fill(2.5));
    assert.equal(config.options.scales.r.min, 0);
    assert.equal(config.options.scales.r.max, 4);
    assert.equal(config.options.scales.r.ticks.stepSize, 1);
  });
});

describe("NIS-021 FR-S3: render + live update", () => {
  it("render creates a canvas, live-region status and a 13-point Chart", () => {
    const FakeChart = makeFakeChart();
    const NIS2 = loadRadar({ Chart: FakeChart });
    const bank = loadJson("data/nis2-assessment.json");
    const doc = makeDoc();
    const host = makeHost(doc);
    const record = NIS2.radar.render(host, { bank, responses: {}, target: 3.0, doc, Chart: FakeChart });
    assert.ok(record, "render must return a record");
    assert.equal(FakeChart.instances.length, 1);
    const chart = FakeChart.instances[0];
    assert.equal(chart.data.labels.length, 13);
    assert.equal(chart.data.datasets.length, 2);
    assert.equal(chart.data.datasets[0].data.length, 13);
    const canvases = findAll(host, (n) => n.tagName === "CANVAS");
    assert.equal(canvases.length, 1);
    assert.equal(canvases[0].getAttribute("role"), "img");
    assert.ok((canvases[0].getAttribute("aria-label") || "").includes("Maturity radar"));
    const status = findAll(host, (n) => n.tagName === "P" && (n.getAttribute("class") || "").includes("nis2-radar-status"));
    assert.equal(status.length, 1);
    assert.equal(status[0].getAttribute("aria-live"), "polite");
    assert.match(status[0].textContent, /0 of 13 domains scored/);
  });

  it("refresh pushes new scores into the same chart without rebuilding the canvas", () => {
    const FakeChart = makeFakeChart();
    const NIS2 = loadRadar({ Chart: FakeChart });
    const bank = loadJson("data/nis2-assessment.json");
    const doc = makeDoc();
    const host = makeHost(doc);
    const responses = {};
    NIS2.radar.render(host, { bank, responses, target: 3.0, doc, Chart: FakeChart });
    const canvasBefore = findAll(host, (n) => n.tagName === "CANVAS")[0];
    const chart = FakeChart.instances[0];
    responses[bank.domains[0].questions[0].id] = { score: 4, notes: "" };
    responses[bank.domains[0].questions[1].id] = { score: 2, notes: "" };
    const model = JSON.parse(JSON.stringify(NIS2.radar.refresh(host, bank, responses, 3.0)));
    assert.equal(model.current[0], 3.0);
    assert.equal(chart.updateCalls, 1, "refresh must call chart.update()");
    assert.equal(FakeChart.instances.length, 1, "refresh must not create a second chart");
    const canvasAfter = findAll(host, (n) => n.tagName === "CANVAS")[0];
    assert.equal(canvasAfter, canvasBefore, "canvas element must be preserved across live updates");
    assert.equal(chart.data.datasets[0].data[0], 3.0);
    const status = findAll(host, (n) => n.tagName === "P" && (n.getAttribute("class") || "").includes("nis2-radar-status"))[0];
    assert.match(status.textContent, /1 of 13 domains scored/);
    // A changed target redraws the flat target polygon too.
    NIS2.radar.refresh(host, bank, responses, 2.5);
    assert.equal(chart.updateCalls, 2);
    // JSON round-trip: chart arrays live in the vm realm, so compare values.
    assert.deepEqual(JSON.parse(JSON.stringify(chart.data.datasets[1].data)), new Array(13).fill(2.5));
  });

  it("render without a Chart library shows a text fallback instead of throwing", () => {
    const NIS2 = loadRadar();
    const bank = loadJson("data/nis2-assessment.json");
    const doc = makeDoc();
    const host = makeHost(doc);
    const record = NIS2.radar.render(host, { bank, responses: {}, target: 3.0, doc, Chart: null });
    assert.ok(record, "render must still return a record without Chart.js");
    assert.equal(record.chart, null);
    assert.match(host.textContent, /Chart library not loaded/);
  });

  it("refresh before render and render without a bank return null", () => {
    const FakeChart = makeFakeChart();
    const NIS2 = loadRadar({ Chart: FakeChart });
    const doc = makeDoc();
    const host = makeHost(doc);
    assert.equal(NIS2.radar.refresh(host, loadJson("data/nis2-assessment.json"), {}, 3.0), null);
    assert.equal(NIS2.radar.render(host, { bank: null, responses: {}, target: 3.0, doc, Chart: FakeChart }), null);
  });
});

describe("NIS-021 app wiring (live Tab 2)", () => {
  function loadApp() {
    const sandbox = { console };
    sandbox.window = sandbox;
    sandbox.globalThis = sandbox;
    sandbox.self = sandbox;
    vm.createContext(sandbox);
    vm.runInContext(read("js/strings.js"), sandbox, { filename: "js/strings.js" });
    vm.runInContext(read("js/scoring.js"), sandbox, { filename: "js/scoring.js" });
    vm.runInContext(read("js/radar.js"), sandbox, { filename: "js/radar.js" });
    sandbox.NIS2_ASSESSMENT = loadJson("data/nis2-assessment.json");
    sandbox.document = {
      getElementById() {
        return null;
      },
      addEventListener() {},
    };
    sandbox.location = { hash: "" };
    sandbox.history = {};
    sandbox.addEventListener = function () {};
    vm.runInContext(read("js/app.js"), sandbox, { filename: "js/app.js" });
    return sandbox.NIS2;
  }

  it("exposes initOverview/refreshOverview and resolves the effective target", () => {
    const NIS2 = loadApp();
    assert.ok(typeof NIS2.app.initOverview === "function", "app must expose initOverview");
    assert.ok(typeof NIS2.app.refreshOverview === "function", "app must expose refreshOverview");
    assert.equal(NIS2.app.currentTargetValue({ targetBaseline: 2.5 }, null), 2.5);
    assert.equal(NIS2.app.currentTargetValue(null, null), 3.0);
  });
});
