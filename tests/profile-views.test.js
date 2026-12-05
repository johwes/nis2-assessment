"use strict";

// NIS-091: Per-instance & Merged views across Tab 2, Tab 3, dynamic-axis
// radar / bar fallback & reports. Follows docs/profiles-prototype-spec.md
// sections 6-8.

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

function loadNIS2(rels, extra) {
  const sandbox = { console };
  sandbox.window = sandbox;
  sandbox.globalThis = sandbox;
  sandbox.self = sandbox;
  if (extra) {
    Object.assign(sandbox, extra);
  }
  vm.createContext(sandbox);
  for (const rel of rels) {
    vm.runInContext(read(rel), sandbox, { filename: rel });
  }
  return sandbox.NIS2;
}

function makeDoc() {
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
    get() { return this.children.length > 0 ? this.children[0] : null; },
  });
  Object.defineProperty(FakeElement.prototype, "textContent", {
    get() {
      let out = this._text;
      for (const child of this.children) {
        if (child && typeof child.textContent === "string") {
          out += out && child.textContent ? " " + child.textContent : child.textContent;
        }
      }
      return out;
    },
    set(v) { this._text = v == null ? "" : String(v); },
  });
  FakeElement.prototype.setAttribute = function (n, v) { this.attrs[String(n)] = String(v); };
  FakeElement.prototype.getAttribute = function (n) { return Object.prototype.hasOwnProperty.call(this.attrs, n) ? this.attrs[n] : null; };
  FakeElement.prototype.removeAttribute = function (n) { delete this.attrs[n]; };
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
  FakeElement.prototype.getContext = function (kind) {
    if (kind !== "2d") { return null; }
    if (!this._ctx) { this._ctx = { canvas: this, kind: "2d" }; }
    return this._ctx;
  };
  const doc = {
    createElement(tag) { return new FakeElement(tag, doc); },
    getElementById() { return null; },
  };
  return doc;
}

function makeFakeChart() {
  const seen = [];
  function FakeChart(ctx, config) {
    const instance = { ctx, config, data: config.data, updateCalls: 0, update() { this.updateCalls += 1; }, destroy() {} };
    seen.push(instance);
    return instance;
  }
  FakeChart.instances = seen;
  return FakeChart;
}

describe("NIS-091 view resolution (prototype spec 7)", () => {
  it("merged is the default with weakest-link and a scope banner", () => {
    const NIS2 = loadNIS2(["js/profiles.js"]);
    const bank = loadJson("data/nis2-assessment.json");
    const instances = [
      { instanceId: "a", profileId: "platform-ops", name: "Platform", responses: { "6-6-patch-management": { score: 1 } } },
      { instanceId: "b", profileId: "app-devsecops", name: "Billing", responses: { "6-6-patch-management": { score: 3 } } },
    ];
    const view = NIS2.profiles.resolveView(bank, { instances, mergeStrategy: "weakest-link", activeProfileId: "merged", fallbackResponses: {} });
    assert.equal(view.mode, "merged");
    assert.equal(view.responses["6-6-patch-management"].score, 1);
    assert.equal(view.instanceCount, 2);
    assert.equal(view.inScopeQuestionIds.length, 53);
    const banner = NIS2.profiles.scopeBannerText(view, {});
    assert.match(banner, /Merged/);
    assert.match(banner, /weakest-link/);
    assert.match(banner, /53 questions/);
  });

  it("single instance view keeps its own answers and labels the team", () => {
    const NIS2 = loadNIS2(["js/profiles.js"]);
    const bank = loadJson("data/nis2-assessment.json");
    const instances = [
      { instanceId: "a", profileId: "platform-ops", name: "Platform", responses: { "6-6-patch-management": { score: 1 } } },
    ];
    const view = NIS2.profiles.resolveView(bank, { instances, mergeStrategy: "mean", activeInstanceId: "a", fallbackResponses: {} });
    assert.equal(view.mode, "single");
    assert.equal(view.responses["6-6-patch-management"].score, 1);
    assert.equal(view.instanceLabel, "Platform");
    assert.equal(view.inScopeQuestionIds.length, 16);
    const banner = NIS2.profiles.scopeBannerText(view, { mergeStrategy: "mean" });
    assert.match(banner, /Platform/);
    assert.match(banner, /mean/);
  });

  it("profile-template view merges only that profile's instances", () => {
    const NIS2 = loadNIS2(["js/profiles.js"]);
    const bank = loadJson("data/nis2-assessment.json");
    const instances = [
      { instanceId: "a", profileId: "platform-ops", name: "A", responses: { "6-6-patch-management": { score: 1 } } },
      { instanceId: "b", profileId: "iam-security", name: "B", responses: { "6-6-patch-management": { score: 4 } } },
    ];
    const view = NIS2.profiles.resolveView(bank, { instances, activeProfileId: "platform-ops", fallbackResponses: {} });
    assert.equal(view.mode, "profile");
    assert.equal(view.instanceCount, 1);
    assert.equal(view.responses["6-6-patch-management"].score, 1);
    assert.equal(view.inScopeQuestionIds.length, 16);
  });

  it("domain coverage reports X/Y in profile and X/Z overall", () => {
    const NIS2 = loadNIS2(["js/profiles.js"]);
    const bank = loadJson("data/nis2-assessment.json");
    const scoped = NIS2.profiles.questionsForProfile(bank, "iam-security");
    const domain = bank.domains.find((d) => (d.questions || []).some((q) => scoped.includes(q.id)));
    const cov = NIS2.profiles.domainCoverage(bank, domain.id, scoped, {});
    assert.match(cov.text, /in profile/);
    assert.match(cov.text, /overall/);
    assert.equal(cov.overall, domain.questions.length);
  });
});

describe("NIS-091 radar: dynamic axes, bar fallback, coverage (prototype spec 6)", () => {
  it("merged view keeps the full 13-axis radar", () => {
    const NIS2 = loadNIS2(["js/strings.js", "js/scoring.js", "js/radar.js"]);
    const bank = loadJson("data/nis2-assessment.json");
    const model = NIS2.radar.buildViewModel(bank, {}, 3.0, { questionIds: null });
    assert.equal(model.chartType, "radar");
    assert.equal(model.labels.length, 13);
    assert.equal(model.inScopeChapters, 13);
    assert.equal(model.totalChapters, 13);
    const config = NIS2.radar.buildChartConfig(model);
    assert.equal(config.type, "radar");
  });

  it("single-profile view with >=3 chapters uses dynamic in-scope axes", () => {
    const NIS2 = loadNIS2(["js/profiles.js", "js/strings.js", "js/scoring.js", "js/radar.js"]);
    const bank = loadJson("data/nis2-assessment.json");
    const scoped = NIS2.profiles.questionsForProfile(bank, "iam-security");
    const model = NIS2.radar.buildViewModel(bank, {}, 3.0, { questionIds: scoped });
    assert.equal(model.chartType, "radar");
    assert.equal(model.labels.length, 3);
    assert.equal(model.inScopeChapters, 3);
    assert.match(model.scopeSubtitle, /3 of 13 ENISA chapters/);
    const rows = NIS2.radar.buildDataRows(model);
    assert.equal(rows.length, 3);
    for (const row of rows) {
      assert.ok(row.coverageText.includes("in profile"), "coverage rides the axis: " + row.coverageText);
    }
    const config = NIS2.radar.buildChartConfig(model);
    assert.equal(config.type, "radar");
    assert.equal(config.data.labels.length, 3);
  });

  it("narrow <3-chapter scope falls back to a horizontal 0-4 bar chart", () => {
    const NIS2 = loadNIS2(["js/strings.js", "js/scoring.js", "js/radar.js"]);
    const bank = loadJson("data/nis2-assessment.json");
    const oneChapter = bank.domains[0].questions.map((q) => q.id);
    const model = NIS2.radar.buildViewModel(bank, {}, 3.0, { questionIds: oneChapter });
    assert.equal(model.chartType, "bar");
    assert.ok(model.labels.length < 3);
    const config = NIS2.radar.buildChartConfig(model);
    assert.equal(config.type, "bar");
    assert.equal(config.options.indexAxis, "y");
    assert.equal(config.options.scales.x.min, 0);
    assert.equal(config.options.scales.x.max, 4);
    assert.equal(config.data.datasets.length, 2);
    assert.equal(config.data.datasets[0].label, "Current");
    assert.equal(config.data.datasets[1].label, "Target");
  });

  it("render with a profile scope shows the subtitle and bar canvas", () => {
    const FakeChart = makeFakeChart();
    const NIS2 = loadNIS2(["js/strings.js", "js/scoring.js", "js/radar.js"]);
    const bank = loadJson("data/nis2-assessment.json");
    const doc = makeDoc();
    const host = doc.createElement("div");
    const oneChapter = bank.domains[0].questions.map((q) => q.id);
    const record = NIS2.radar.render(host, { bank, responses: {}, target: 3.0, doc, Chart: FakeChart, profileQuestionIds: oneChapter });
    assert.ok(record, "render must return a record");
    assert.equal(record.config.type, "bar");
    assert.match(host.textContent, /ENISA chapters/);
  });

  it("default render without a scope stays a 13-axis radar (backwards compatible)", () => {
    const FakeChart = makeFakeChart();
    const NIS2 = loadNIS2(["js/strings.js", "js/scoring.js", "js/radar.js"]);
    const bank = loadJson("data/nis2-assessment.json");
    const doc = makeDoc();
    const host = doc.createElement("div");
    const record = NIS2.radar.render(host, { bank, responses: {}, target: 3.0, doc, Chart: FakeChart });
    assert.equal(record.config.type, "radar");
    assert.equal(record.config.data.labels.length, 13);
  });
});

describe("NIS-091 Tab 2: switcher, divergences, follow-up, banner", () => {
  function loadOverview() {
    return loadNIS2(["js/strings.js", "js/scoring.js", "js/overview.js"]);
  }

  it("view switcher renders Merged + mergeStrategy selects", () => {
    const NIS2 = loadOverview();
    const doc = makeDoc();
    const host = doc.createElement("div");
    const bank = loadJson("data/nis2-assessment.json");
    const controls = NIS2.overview.renderViewControls(host, {
      doc,
      instances: [{ instanceId: "a", profileId: "p", name: "A" }],
      profiles: bank.profiles,
      activeProfileId: "merged",
      mergeStrategy: "weakest-link",
      onChange() {},
    });
    assert.ok(controls && controls.viewSelect && controls.mergeSelect);
    assert.match(host.textContent, /Merged organisation view/);
    assert.match(host.textContent, /Merge strategy/);
  });

  it("divergence text names the spread across teams", () => {
    const NIS2 = loadOverview();
    const text = NIS2.overview.divergenceText("q1", {
      q1: { min: 1, max: 3, count: 3, perInstance: [{ name: "A", score: 1 }, { name: "B", score: 3 }] },
    });
    assert.match(text, /range 1–3 across 3 teams/);
    assert.match(text, /A 1/);
    assert.equal(NIS2.overview.divergenceText("q9", {}), "");
  });

  it("render adds the scope banner, divergence badges and follow-up panel", () => {
    const NIS2 = loadOverview();
    const bank = loadJson("data/nis2-assessment.json");
    const doc = makeDoc();
    const host = doc.createElement("div");
    const qid = bank.domains[0].questions[0].id;
    const result = NIS2.overview.render(host, {
      bank,
      responses: { [qid]: { score: 1 } },
      target: 3.0,
      doc,
      scopeText: "Viewing: Merged Organisation (Merged, 2 teams) · 53 questions · Merge strategy: weakest-link",
      divergences: { [qid]: { min: 1, max: 3, count: 2, perInstance: [] } },
      unknownIds: ["some-q"],
    });
    assert.ok(result);
    assert.match(host.textContent, /Viewing: Merged Organisation/);
    assert.match(host.textContent, /Merge strategy: weakest-link/);
    assert.match(host.textContent, /range 1–3 across 2 teams/);
    assert.match(host.textContent, /Open \/ Needs Follow-Up/);
  });
});

describe("NIS-091 Tab 3 + reports scope to the active view", () => {
  function loadMapper() {
    return loadNIS2(["js/strings.js", "js/scoring.js", "js/redhat-mapper.js"]);
  }

  it("Tab 3 renders the mandatory scope banner and scopes the playbook", () => {
    const NIS2 = loadMapper();
    const bank = loadJson("data/nis2-assessment.json");
    const catalogue = loadJson("data/redhat-solutions.json");
    const doc = makeDoc();
    const host = doc.createElement("div");
    const qid = bank.domains[0].questions[0].id;
    const result = NIS2.redhatMapper.render(host, {
      bank,
      catalogue,
      responses: { [qid]: { score: 0 } },
      target: 3.0,
      doc,
      scopeText: "Viewing: Platform Ops (16 questions) · Merge strategy: weakest-link",
      mergeStrategy: "weakest-link",
    });
    assert.ok(result);
    assert.match(host.textContent, /Viewing: Platform Ops/);
    const md = NIS2.redhatMapper.buildPlaybookMarkdown(bank, catalogue, { [qid]: { score: 0 } }, {
      target: 3.0,
      scopeText: "Viewing: Platform Ops (16 questions) · Merge strategy: weakest-link",
      mergeStrategy: "weakest-link",
    });
    assert.match(md, /Viewing: Platform Ops/);
    assert.match(md, /Merge strategy: weakest-link/);
  });

  it("Markdown report carries scope, merge strategy and follow-up", () => {
    const NIS2 = loadNIS2(["js/strings.js", "js/scoring.js", "js/report.js"]);
    const bank = loadJson("data/nis2-assessment.json");
    const qid = bank.domains[0].questions[0].id;
    const md = NIS2.report.buildReportMarkdown(bank, { [qid]: { score: 1 } }, {
      metadata: { organization: "Acme", entityClassification: "essential", targetBaseline: 3.0 },
      target: 3.0,
      scopeText: "Viewing: Merged Organisation (Merged, 2 teams) · 53 questions · Merge strategy: mean",
      mergeStrategy: "mean",
      unknownIds: [qid],
    });
    assert.match(md, /Viewing: Merged Organisation/);
    assert.match(md, /Merge strategy: mean/);
    assert.match(md, /Open \/ Needs Follow-Up/);
  });
});

describe("NIS-091 share links encode merged view + active profile ID only", () => {
  it("round-trips the merged responses with the active profile id", () => {
    const NIS2 = loadNIS2(["js/scoring.js", "js/metadata.js", "js/state.js"]);
    const bank = loadJson("data/nis2-assessment.json");
    const qid = bank.domains[0].questions[0].id;
    const payload = NIS2.state.encodeShareState({
      metadata: { organization: "Acme", entityClassification: "essential", targetBaseline: 3.0 },
      responses: { [qid]: { score: 2 } },
      activeProfileId: "platform-ops",
    }, bank);
    assert.ok(payload);
    const decoded = NIS2.state.decodeSharePayload(payload, bank);
    assert.equal(decoded.ok, true);
    assert.equal(decoded.state.responses[qid].score, 2);
    assert.equal(decoded.state.activeProfileId, "platform-ops");
  });

  it("links without a profile id still decode (backwards compatible)", () => {
    const NIS2 = loadNIS2(["js/scoring.js", "js/metadata.js", "js/state.js"]);
    const bank = loadJson("data/nis2-assessment.json");
    const qid = bank.domains[0].questions[0].id;
    const payload = NIS2.state.encodeShareState({
      metadata: { organization: "Acme", entityClassification: "essential", targetBaseline: 3.0 },
      responses: { [qid]: { score: 2 } },
    }, bank);
    const decoded = NIS2.state.decodeSharePayload(payload, bank);
    assert.equal(decoded.ok, true);
    assert.equal(decoded.state.activeProfileId, null);
  });
});

describe("NIS-091 hygiene (SPEC 2.5, NFR-6)", () => {
  it("new view code stays classic with textContent and no network", () => {
    for (const rel of ["js/profiles.js", "js/radar.js", "js/overview.js", "js/redhat-mapper.js", "js/report.js", "js/state.js", "js/app.js"]) {
      const code = read(rel);
      assert.doesNotMatch(code, /innerHTML/, `${rel}: no innerHTML (NFR-6)`);
      assert.doesNotMatch(code, /fetch\s*\(/, `${rel}: no fetch() (SPEC 2.5)`);
    }
    const html = read("index.html");
    assert.ok(html.includes('id="view-controls"'), "Tab 2 needs #view-controls");
    assert.ok(html.includes('id="redhat-view-controls"'), "Tab 3 needs #redhat-view-controls");
  });
});
