"use strict";

// NIS-090: Role profiles data model, Tab 1 filter/instances, Don't know
// state and v1.3.0 multi-instance export/import. Follows
// docs/profiles-prototype-spec.md sections 1-5, 7-8.

const { describe, it } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const ROOT = path.resolve(__dirname, "..");
const { validate } = require("../scripts/schema-validate");
const { findNeutralityViolations, loadNeutralityTerms, lintNeutrality } = require("../scripts/lint");

function read(rel) {
  return fs.readFileSync(path.join(ROOT, rel), "utf8");
}

function loadJson(rel) {
  return JSON.parse(read(rel));
}

function loadModule(rel, extra) {
  const sandbox = { console };
  sandbox.window = sandbox;
  sandbox.globalThis = sandbox;
  sandbox.self = sandbox;
  if (extra) {
    Object.assign(sandbox, extra);
  }
  vm.createContext(sandbox);
  vm.runInContext(read(rel), sandbox, { filename: rel });
  return sandbox.NIS2;
}

function loadProfilesAndState() {
  const sandbox = { console };
  sandbox.window = sandbox;
  sandbox.globalThis = sandbox;
  sandbox.self = sandbox;
  vm.createContext(sandbox);
  vm.runInContext(read("js/scoring.js"), sandbox);
  vm.runInContext(read("js/profiles.js"), sandbox);
  vm.runInContext(read("js/state.js"), sandbox);
  return sandbox.NIS2;
}

describe("NIS-090 profiles data model (prototype spec 2-3)", () => {
  it("content-src/profiles.js defines 7 vendor-neutral profiles with 100% coverage", () => {
    const { PROFILES, allQuestionIds } = require("../content-src/profiles");
    assert.equal(PROFILES.length, 7);
    const ids = PROFILES.map((p) => p.id);
    for (const want of ["technical-controls", "app-devsecops", "platform-ops", "network-infra", "iam-security", "secops-csirt", "grc-hr-facilities"]) {
      assert.ok(ids.includes(want), "missing profile " + want);
    }
    const bank = loadJson("data/nis2-assessment.json");
    const bankIds = new Set();
    for (const d of bank.domains) {
      for (const q of d.questions) {
        bankIds.add(q.id);
      }
    }
    assert.equal(bankIds.size, 53);
    const union = new Set(allQuestionIds());
    assert.equal(union.size, 53);
    for (const id of bankIds) {
      assert.ok(union.has(id), "question without a profile: " + id);
    }
    const counts = {};
    for (const p of PROFILES) {
      counts[p.id] = p.questionIds.length;
    }
    assert.deepEqual(counts, {
      "technical-controls": 26,
      "app-devsecops": 10,
      "platform-ops": 16,
      "network-infra": 9,
      "iam-security": 9,
      "secops-csirt": 11,
      "grc-hr-facilities": 32,
    });
  });

  it("bank carries profiles + per-question tags and validates against 1.4.0 schema", () => {
    const bank = loadJson("data/nis2-assessment.json");
    assert.equal(bank.schemaVersion, "1.4.0");
    assert.ok(Array.isArray(bank.profiles) && bank.profiles.length === 7);
    for (const d of bank.domains) {
      for (const q of d.questions) {
        assert.ok(Array.isArray(q.tags) && q.tags.length >= 1, q.id + " needs tags");
      }
    }
    const schema = loadJson("schemas/assessment.schema.json");
    assert.deepEqual(validate(bank, schema), []);
  });

  it("profiles and tags stay vendor-neutral (Tabs 1-2)", () => {
    assert.deepEqual(lintNeutrality(), []);
    const bank = loadJson("data/nis2-assessment.json");
    assert.deepEqual(findNeutralityViolations(bank, loadNeutralityTerms()), []);
  });

  it("js/profiles.js helpers filter by profile and tags", () => {
    const NIS2 = loadModule("js/profiles.js");
    const bank = loadJson("data/nis2-assessment.json");
    assert.equal(NIS2.profiles.questionsForProfile(bank, "app-devsecops").length, 10);
    assert.equal(NIS2.profiles.questionsForProfile(bank, "iam-security").length, 9);
    assert.equal(NIS2.profiles.questionsForProfile(bank, "all").length, 53);
    assert.equal(NIS2.profiles.questionsForProfile(bank, "merged").length, 53);
    const tags = NIS2.profiles.questionsForTags(bank, ["app-devsecops", "iam-security"]);
    assert.ok(tags.length >= 10 && tags.length <= 53);
    assert.deepEqual(NIS2.profiles.questionsForTags(bank, []), NIS2.profiles.questionsForProfile(bank, "all"));
  });
});

describe("NIS-090 merge rules (prototype spec 5.4)", () => {
  it("weakest-link min is the default and mean rounds", () => {
    const NIS2 = loadProfilesAndState();
    const instances = [
      { instanceId: "a", profileId: "platform-ops", name: "A", responses: { q1: { score: 1, notes: "old" } } },
      { instanceId: "b", profileId: "network-infra", name: "B", responses: { q1: { score: 3, notes: "patched" } } },
    ];
    const weak = NIS2.state.mergeProfileInstances(instances, "weakest-link");
    assert.equal(weak.merged.q1.score, 1);
    assert.match(weak.merged.q1.notes, /\[A\]/);
    assert.match(weak.merged.q1.notes, /\[B\]/);
    assert.equal(weak.divergences.q1.min, 1);
    assert.equal(weak.divergences.q1.max, 3);
    const mean = NIS2.state.mergeProfileInstances(instances, "mean");
    assert.equal(mean.merged.q1.score, 2);
    const def = NIS2.state.mergeProfileInstances(instances);
    assert.equal(def.merged.q1.score, 1);
  });

  it("N/A only when every answering instance marked N/A", () => {
    const NIS2 = loadProfilesAndState();
    const mixed = [
      { instanceId: "a", profileId: "p", name: "A", responses: { q1: { score: null, na: true, naJustification: "no cloud" } } },
      { instanceId: "b", profileId: "p", name: "B", responses: { q1: { score: 2, notes: "ok" } } },
    ];
    assert.equal(NIS2.state.mergeProfileInstances(mixed, "weakest-link").merged.q1.score, 2);
    const allNa = [
      { instanceId: "a", profileId: "p", name: "A", responses: { q1: { score: null, na: true, naJustification: "x" } } },
      { instanceId: "b", profileId: "p", name: "B", responses: { q1: { score: null, na: true, naJustification: "y" } } },
    ];
    const merged = NIS2.state.mergeProfileInstances(allNa, "weakest-link").merged.q1;
    assert.equal(merged.na, true);
  });

  it("unknown resolves on numeric, otherwise stays in follow-up and out of top-level", () => {
    const NIS2 = loadProfilesAndState();
    const resolved = [
      { instanceId: "a", profileId: "p", name: "A", responses: { q1: { score: null, unknown: true, notes: "ask IAM" } } },
      { instanceId: "b", profileId: "p", name: "B", responses: { q1: { score: 2 } } },
    ];
    const r = NIS2.state.mergeProfileInstances(resolved, "weakest-link");
    assert.equal(r.merged.q1.score, 2);
    assert.equal(r.unknownIds.length, 0);
    const allUnknown = [
      { instanceId: "a", profileId: "p", name: "A", responses: { q1: { score: null, unknown: true } } },
    ];
    const u = NIS2.state.mergeProfileInstances(allUnknown, "weakest-link");
    assert.ok(!Object.prototype.hasOwnProperty.call(u.merged, "q1"), "unresolved unknown omitted from merged");
    assert.equal(JSON.stringify(u.unknownIds), JSON.stringify(["q1"]));
  });

  it("per-instance notes are truncated with a marker", () => {
    const NIS2 = loadProfilesAndState();
    const long = "x".repeat(500);
    const instances = [
      { instanceId: "a", profileId: "p", name: "A", responses: { q1: { score: 1, notes: long } } },
    ];
    const merged = NIS2.state.mergeProfileInstances(instances, "weakest-link").merged.q1;
    assert.ok(merged.notes.includes("… (truncated)"), "must cap notes");
    assert.ok(merged.notes.length < long.length + 20, "must shorten");
  });

  it("strict instanceId-matched import merge never wipes other teams", () => {
    const NIS2 = loadProfilesAndState();
    const current = [
      { instanceId: "a", profileId: "p", name: "A", responses: { q1: { score: 1 } } },
      { instanceId: "b", profileId: "p", name: "B", responses: { q1: { score: 3 } } },
    ];
    const updated = NIS2.state.mergeImportedInstance(current, { instanceId: "a", profileId: "p", name: "A renamed", responses: { q1: { score: 2 } } });
    assert.equal(updated.length, 2);
    assert.equal(updated[0].responses.q1.score, 2);
    assert.equal(updated[1].responses.q1.score, 3);
    const appended = NIS2.state.mergeImportedInstance(current, { instanceId: "c", profileId: "p", name: "C", responses: {} });
    assert.equal(appended.length, 3);
  });
});

describe("NIS-090 v1.3.0 export/import (two $defs, never unknown in top-level)", () => {
  it("full-bundle export merges, keeps instances, validates and never emits unknown on top", () => {
    const NIS2 = loadProfilesAndState();
    const bank = loadJson("data/nis2-assessment.json");
    const doc = NIS2.state.buildExportDocument(bank, {
      metadata: { organization: "Acme", entityClassification: "essential", targetBaseline: 3.0 },
      responses: {},
      profileInstances: [
        { instanceId: "a", profileId: "platform-ops", name: "Platform", responses: { "6-6-patch-management": { score: 1, notes: "lag" } } },
        { instanceId: "b", profileId: "app-devsecops", name: "Billing", responses: { "6-6-patch-management": { score: null, unknown: true, notes: "ask owner" } } },
      ],
      mergeStrategy: "weakest-link",
    }, { now: "2026-12-05T13:00:00Z" });
    assert.equal(doc.exportVersion, "1.3.0");
    assert.equal(doc.mergeStrategy, "weakest-link");
    assert.equal(doc.profileInstances.length, 2);
    assert.equal(doc.responses["6-6-patch-management"].score, 1);
    assert.ok(!("unknown" in doc.responses["6-6-patch-management"]), "top-level must never carry unknown");
    const schema = loadJson("schemas/export.schema.json");
    assert.deepEqual(validate(doc, schema), []);
  });

  it("single-instance export omits unknown from top-level but keeps it in the bucket", () => {
    const NIS2 = loadProfilesAndState();
    const bank = loadJson("data/nis2-assessment.json");
    const doc = NIS2.state.buildSingleInstanceExport(bank,
      { organization: "Acme", entityClassification: "essential", targetBaseline: 3.0 },
      { instanceId: "a", profileId: "p", name: "A", responses: { "6-6-patch-management": { score: null, unknown: true, notes: "Owner: IAM" } } },
      { now: "2026-12-05T13:00:00Z" });
    assert.ok(!Object.prototype.hasOwnProperty.call(doc.responses, "6-6-patch-management"), "unknown omitted from top-level");
    assert.equal(doc.profileInstances[0].responses["6-6-patch-management"].unknown, true);
    const schema = loadJson("schemas/export.schema.json");
    assert.deepEqual(validate(doc, schema), []);
  });

  it("import validates instances strictly and rejects top-level unknown", () => {
    const NIS2 = loadProfilesAndState();
    const bank = loadJson("data/nis2-assessment.json");
    const q = bank.domains[0].questions[0].id;
    const base = {
      exportVersion: "1.3.0",
      assessmentSchemaVersion: "1.3.0",
      exportedAt: "2026-12-05T13:00:00Z",
      metadata: { organization: "Acme", entityClassification: "essential", targetBaseline: 3.0 },
      responses: { [q]: { score: 2 } },
    };
    const bad = JSON.parse(JSON.stringify(base));
    bad.responses[q] = { score: 2, unknown: true };
    assert.equal(NIS2.state.importFromText(JSON.stringify(bad), bank).ok, false);
    const dup = JSON.parse(JSON.stringify(base));
    dup.profileInstances = [
      { instanceId: "a", profileId: "p", name: "A", responses: {} },
      { instanceId: "a", profileId: "p", name: "A2", responses: {} },
    ];
    assert.equal(NIS2.state.importFromText(JSON.stringify(dup), bank).ok, false);
    const good = JSON.parse(JSON.stringify(base));
    good.profileInstances = [{ instanceId: "a", profileId: "platform-ops", name: "Platform", responses: { [q]: { score: 1 } } }];
    good.mergeStrategy = "mean";
    const result = NIS2.state.importFromText(JSON.stringify(good), bank);
    assert.equal(result.ok, true);
    assert.equal(result.state.mergeStrategy, "mean");
    assert.equal(result.state.profileInstances.length, 1);
  });

  it("1.2.0 files without instances still import", () => {
    const NIS2 = loadProfilesAndState();
    const bank = loadJson("data/nis2-assessment.json");
    const q = bank.domains[0].questions[0].id;
    const doc = {
      exportVersion: "1.2.0",
      assessmentSchemaVersion: "1.2.0",
      exportedAt: "2026-12-05T13:00:00Z",
      metadata: { organization: "Acme", entityClassification: "essential", targetBaseline: 3.0 },
      responses: { [q]: { score: 2 } },
    };
    const result = NIS2.state.importFromText(JSON.stringify(doc), bank);
    assert.equal(result.ok, true);
    assert.ok(result.warnings.length >= 1);
  });
});

describe("NIS-090 Tab 1 controls and Don't know toggle", () => {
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
    const doc = {
      createElement(tag) { return new FakeElement(tag, doc); },
      getElementById() { return null; },
    };
    return doc;
  }

  it("profile controls render selector, add-instance and tag checkboxes with Merged guard", () => {
    const NIS2 = loadModule("js/profiles.js");
    const bank = loadJson("data/nis2-assessment.json");
    const doc = makeDoc();
    const host = doc.createElement("div");
    const controls = NIS2.profiles.renderProfileControls(host, { doc, bank, instances: [], activeProfileId: "merged", activeTags: [] });
    assert.ok(controls && controls.viewSelect, "needs view selector");
    assert.ok(controls && controls.addButton, "needs + Add team instance");
    assert.equal(controls.addButton.textContent, "+ Add team instance");
    assert.ok(host.textContent.includes("Merged view is read-only"), "needs Merged guard with Answer as prompt");
    assert.ok(host.textContent.includes("Answer as"), "guard must prompt Answer as");
  });

  it("questions render a Don't know toggle that marks follow-up without a score", () => {
    const sandbox = { console };
    sandbox.window = sandbox;
    sandbox.globalThis = sandbox;
    vm.createContext(sandbox);
    vm.runInContext(read("js/assessment-ui.js"), sandbox);
    const NIS2 = sandbox.NIS2;
    const bank = loadJson("data/nis2-assessment.json");
    const doc = makeDoc();
    const host = doc.createElement("div");
    const responses = {};
    NIS2.assessmentUI.render(host, { bank, responses, doc });
    assert.ok(host.textContent.includes("Don't know / Needs follow-up"), "toggle must be labelled");
    const qid = bank.domains[0].questions[0].id;
    const entry = NIS2.assessmentUI.normalizeResponse({ score: null, unknown: true });
    assert.equal(entry.unknown, true);
    assert.equal(NIS2.assessmentUI.isUnknown({ score: null, unknown: true }), true);
    assert.equal(NIS2.assessmentUI.isComplete({ score: null, unknown: true }), true);
  });

  it("SPEC documents 1.3.0 profiles, instances and merge rules", () => {
    const spec = read("SPEC.md");
    assert.match(spec, /1\.3\.0/);
    assert.match(spec, /profileInstances/);
    assert.match(spec, /mergeStrategy/);
    assert.match(spec, /weakest-link/);
    assert.match(spec, /never.*unknown|unknown.*never/i);
  });

  it("generated bundle is in sync and carries profiles", () => {
    const code = read("data/generated/nis2-assessment.js");
    assert.match(code, /NIS2_ASSESSMENT\s*=/);
    assert.match(code, /technical-controls/);
    assert.match(code, /app-devsecops/);
    const html = read("index.html");
    assert.ok(html.includes('id="profile-controls"'), "Tab 1 needs #profile-controls host");
    assert.ok(html.includes('src="js/profiles.js"'), "must load js/profiles.js as a classic script");
  });
});
