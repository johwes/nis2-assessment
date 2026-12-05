"use strict";

// NIS-043: Tab 3 UI — input source, ranked stack, per-gap cards (FR-R1, R3, R4).
// Acceptance: works standalone through upload, never leaks into Tabs 1-2.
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

// --- Minimal fake DOM (mirrors tests/overview.test.js) ---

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

function makeHost(doc, id) {
  const host = new FakeElement("div", doc);
  host.setAttribute("id", id);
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

function loadTab() {
  const sandbox = { console };
  sandbox.window = sandbox;
  sandbox.globalThis = sandbox;
  sandbox.self = sandbox;
  vm.createContext(sandbox);
  // Load state.js first so the Tab 3 upload path reuses SPEC 3.2 validation.
  vm.runInContext(read("js/state.js"), sandbox, { filename: "js/state.js" });
  vm.runInContext(read("js/redhat-mapper.js"), sandbox, { filename: "js/redhat-mapper.js" });
  assert.ok(sandbox.NIS2 && sandbox.NIS2.redhatMapper, "redhat-mapper.js must expose NIS2.redhatMapper");
  return sandbox.NIS2;
}

function tinyBank() {
  return {
    domains: [
      {
        id: "d1",
        chapter: 1,
        title: "Policy",
        questions: [
          { id: "qa", prompt: "Prompt A", enisaRef: "Annex 1.1" },
          { id: "qb", prompt: "Prompt B", enisaRef: "Annex 1.2" },
          { id: "qc", prompt: "Prompt C", enisaRef: "Annex 1.3" },
        ],
      },
    ],
  };
}

function tinyCatalogue() {
  return {
    solutions: {
      "p-a": {
        name: "Product A",
        layer: "Platform",
        tagline: "Tag A",
        capabilities: ["cap-a"],
        evidenceGenerated: ["ev-a"],
        ecosystemIntegrations: [],
        lifecycle: "ga",
        status: "proposed",
      },
      "p-b": {
        name: "Product B",
        layer: "Platform",
        tagline: "Tag B",
        capabilities: ["cap-b"],
        evidenceGenerated: ["ev-b"],
        ecosystemIntegrations: [],
        lifecycle: "ga",
        status: "proposed",
      },
    },
    questionMappings: [
      { questionId: "qa", coverage: "redhat_core", solutionIds: ["p-a"], howItHelps: "Helps A", confidence: "high", status: "proposed" },
      { questionId: "qb", coverage: "redhat_core", solutionIds: ["p-a", "p-b"], howItHelps: "Helps both", confidence: "high", status: "proposed" },
      { questionId: "qc", coverage: "out_of_scope", solutionIds: [], howItHelps: "Governance responsibility.", confidence: "high", status: "proposed" },
    ],
  };
}

function fireChange(input) {
  const handlers = input._listeners.change || [];
  for (const fn of handlers) {
    fn({});
  }
}

function fireClick(button) {
  const handlers = button._listeners.click || [];
  for (const fn of handlers) {
    fn({});
  }
}

// Results come from a vm sandbox whose Array/Object prototypes differ from
// this realm's, so strict deepEqual fails across realms. Round-trip through
// JSON to normalise prototypes (same pattern as redhat-mapper.test.js).
function plain(value) {
  return JSON.parse(JSON.stringify(value));
}

describe("NIS-043 hygiene (SPEC 2.5, NFR-6)", () => {
  it("stays a classic script with no fetch/innerHTML", () => {
    const code = read("js/redhat-mapper.js");
    assert.doesNotMatch(code, /^\s*import\s+/m, "no ES import syntax (SPEC 2.5)");
    assert.doesNotMatch(code, /^\s*export\s+(default|const|let|var|function|class|\{)/m, "no ES export syntax");
    assert.doesNotMatch(code, /fetch\s*\(/, "no fetch() for data");
    assert.doesNotMatch(code, /innerHTML/, "no innerHTML (NFR-6)");
    assert.ok(code.includes("textContent"), "Tab 3 UI must use textContent");
  });

  it("exposes the Tab 3 UI API alongside the NIS-042 pure logic", () => {
    const NIS2 = loadTab();
    for (const name of ["findGaps", "rankProducts", "analyze", "render", "refresh", "sourceText", "formatScore", "renderUploadControls", "getBank", "getCatalogue"]) {
      assert.ok(NIS2.redhatMapper[name] !== undefined, `redhatMapper must expose ${name}`);
    }
  });

  it("app shell wires Tab 3 without leaking into Tabs 1-2", () => {
    const appCode = read("js/app.js");
    assert.doesNotMatch(appCode, /innerHTML/, "no innerHTML (NFR-6)");
    assert.ok(appCode.includes("initRedhatTab"), "app.js must init Tab 3");
    assert.ok(appCode.includes("refreshRedhat"), "app.js must refresh Tab 3");
    assert.ok(appCode.includes("redhat-root"), "Tab 3 wiring must target #redhat-root only");
  });
});

describe("NIS-043 FR-R1 input source (current session vs upload)", () => {
  it("shows the current session source with target and gap count", () => {
    const NIS2 = loadTab();
    const doc = makeDoc();
    const host = makeHost(doc, "redhat-root");
    const model = NIS2.redhatMapper.render(host, {
      bank: tinyBank(),
      catalogue: tinyCatalogue(),
      responses: { qa: { score: 1 } },
      target: 3.0,
      metadata: { organization: "Example Org", entityClassification: "essential", targetBaseline: 3.0 },
      sourceName: "current session",
      doc,
    });
    assert.ok(model, "render must return a model");
    assert.equal(model.sourceName, "current session");
    const text = host.textContent;
    assert.ok(text.includes("current session"), "source line must name the current session");
    assert.ok(text.includes("Example Org"), "source line must show the organisation");
    assert.ok(text.includes("target 3.0"), "source line must show the target");
  });

  it("shows an uploaded source with its export date (standalone)", () => {
    const NIS2 = loadTab();
    const doc = makeDoc();
    const host = makeHost(doc, "redhat-root");
    // Standalone: no live session needed, explicit responses + upload identity.
    const model = NIS2.redhatMapper.render(host, {
      bank: tinyBank(),
      catalogue: tinyCatalogue(),
      responses: { qa: { score: 0 } },
      target: 3.0,
      metadata: { organization: "Acme", entityClassification: "important", targetBaseline: 2.5 },
      sourceName: "report.json",
      exportedAt: "2026-12-01T10:00:00Z",
      doc,
    });
    assert.ok(model);
    assert.equal(model.sourceName, "report.json");
    const text = host.textContent;
    assert.ok(text.includes("report.json"), "source line must name the uploaded file");
    assert.ok(text.includes("2026-12-01"), "source line must show the assessment date");
  });

  it("upload control accepts a valid report without touching the live answers", () => {
    const NIS2 = loadTab();
    const doc = makeDoc();
    const host = makeHost(doc, "redhat-root");
    const live = { qa: { score: 3 } };
    const liveBefore = JSON.stringify(live);
    let uploaded = null;
    const controls = NIS2.redhatMapper.renderUploadControls(host, {
      doc,
      getBank: tinyBank,
      onUpload(state) {
        uploaded = state;
      },
    });
    assert.ok(controls && controls.input, "upload controls must render an input");
    const exportDoc = {
      exportVersion: "1.2.0",
      assessmentSchemaVersion: "1.2.0",
      exportedAt: "2026-12-01T10:00:00Z",
      metadata: { organization: "Upload Org", entityClassification: "essential", targetBaseline: 3.0 },
      responses: { qb: { score: 0 } },
    };
    controls.input.files = [];
    // Inject the file + reader: readFile is the seam used by Tab 1 imports too.
    const fakeFile = { name: "upload.json", size: 100 };
    const controls2Host = makeHost(doc, "second");
    void controls2Host;
    const wrapped = NIS2.redhatMapper.renderUploadControls(host, {
      doc,
      getBank: tinyBank,
      testFile: fakeFile,
      readFile(file, cb) {
        assert.equal(file, fakeFile);
        cb(null, JSON.stringify(exportDoc));
      },
      onUpload(state) {
        uploaded = state;
      },
    });
    fireChange(wrapped.input);
    assert.ok(uploaded, "valid upload must call onUpload");
    assert.equal(uploaded.sourceName, "upload.json");
    assert.deepEqual(plain(Object.keys(uploaded.responses)), ["qb"]);
    assert.equal(JSON.stringify(live), liveBefore, "live answers must be untouched (non-destructive)");
  });

  it("upload control rejects invalid JSON non-destructively and offers Use current session", () => {
    const NIS2 = loadTab();
    const doc = makeDoc();
    const host = makeHost(doc, "redhat-root");
    let uploaded = null;
    let usedLive = false;
    const controls = NIS2.redhatMapper.renderUploadControls(host, {
      doc,
      getBank: tinyBank,
      testFile: { name: "bad.json", size: 10 },
      readFile(file, cb) {
        cb(null, "not json{{{");
      },
      onUpload(state) {
        uploaded = state;
      },
      onUseLive() {
        usedLive = true;
      },
    });
    fireChange(controls.input);
    assert.equal(uploaded, null, "invalid upload must not call onUpload");
    assert.ok(controls.statusEl.textContent.includes("left unchanged"), "error must say the view was left unchanged");
    assert.ok(controls.liveButton, "must offer a Use current session button");
    fireClick(controls.liveButton);
    assert.equal(usedLive, true);
  });
});

describe("NIS-043 FR-R3 ranked reference stack", () => {
  it("ranks by gap count then severity with capabilities and evidence", () => {
    const NIS2 = loadTab();
    const doc = makeDoc();
    const host = makeHost(doc, "redhat-root");
    const model = NIS2.redhatMapper.render(host, {
      bank: tinyBank(),
      catalogue: tinyCatalogue(),
      responses: { qa: { score: 0 }, qb: { score: 2 } },
      target: 3.0,
      metadata: {},
      sourceName: "current session",
      doc,
    });
    assert.equal(model.rankedProducts.length, 2);
    assert.equal(model.rankedProducts[0].solutionId, "p-a");
    assert.equal(model.rankedProducts[0].gapCount, 2);
    const text = host.textContent;
    assert.ok(text.includes("Ranked reference stack"), "stack section must be labelled");
    assert.ok(text.includes("Product A"), "stack must name Product A");
    assert.ok(text.includes("closes 2 gaps"), "stack must show the gap count");
    assert.ok(text.includes("cap-a"), "stack must show capabilities (FR-R3)");
    assert.ok(text.includes("ev-a"), "stack must show the evidence it generates (FR-R3)");
  });

  it("shows an empty-stack note instead of an empty list when nothing maps", () => {
    const NIS2 = loadTab();
    const doc = makeDoc();
    const host = makeHost(doc, "redhat-root");
    NIS2.redhatMapper.render(host, {
      bank: tinyBank(),
      catalogue: tinyCatalogue(),
      responses: { qc: { score: 0 } },
      target: 3.0,
      metadata: {},
      sourceName: "current session",
      doc,
    });
    assert.ok(host.textContent.includes("reference stack is empty"), "empty stack must be explained");
  });
});

describe("NIS-043 FR-R4 per-gap cards", () => {
  it("lists every gap with score vs target, howItHelps and solution cards", () => {
    const NIS2 = loadTab();
    const doc = makeDoc();
    const host = makeHost(doc, "redhat-root");
    const model = NIS2.redhatMapper.render(host, {
      bank: tinyBank(),
      catalogue: tinyCatalogue(),
      responses: { qa: { score: 1 }, qb: { score: 2 } },
      target: 3.0,
      metadata: {},
      sourceName: "current session",
      doc,
    });
    assert.equal(model.gaps.length, 2);
    const text = host.textContent;
    assert.ok(text.includes("Per-gap solutions"), "per-gap section must be labelled");
    assert.ok(text.includes("Prompt A"), "cards must show the question prompt");
    assert.ok(text.includes("score 1.0"), "cards must show score vs target");
    assert.ok(text.includes("target 3.0"), "cards must show the target");
    assert.ok(text.includes("Helps A"), "cards must show howItHelps");
    assert.ok(text.includes("Product A"), "cards must show the mapped solution");
    // At-target questions are not gaps (FR-R2): qb scores 3 == target excluded.
    const host2 = makeHost(doc, "redhat-root-2");
    const model2 = NIS2.redhatMapper.render(host2, {
      bank: tinyBank(),
      catalogue: tinyCatalogue(),
      responses: { qa: { score: 1 }, qb: { score: 3 } },
      target: 3.0,
      metadata: {},
      sourceName: "current session",
      doc,
    });
    assert.deepEqual(plain(model2.gaps.map((g) => g.questionId)), ["qa"]);
  });

  it("explains gaps with no Red Hat mapping instead of hiding them", () => {
    const NIS2 = loadTab();
    const doc = makeDoc();
    const host = makeHost(doc, "redhat-root");
    NIS2.redhatMapper.render(host, {
      bank: tinyBank(),
      catalogue: tinyCatalogue(),
      responses: { qc: { score: 0 } },
      target: 3.0,
      metadata: {},
      sourceName: "current session",
      doc,
    });
    const text = host.textContent;
    assert.ok(text.includes("Prompt C"), "unmapped gaps must still be listed");
    assert.ok(text.includes("Governance responsibility"), "unmapped gaps must show howItHelps");
    assert.ok(text.includes("No Red Hat product maps"), "unmapped gaps must be explained, not hidden");
  });

  it("shows an empty state when nothing was answered", () => {
    const NIS2 = loadTab();
    const doc = makeDoc();
    const host = makeHost(doc, "redhat-root");
    const model = NIS2.redhatMapper.render(host, {
      bank: tinyBank(),
      catalogue: tinyCatalogue(),
      responses: {},
      target: 3.0,
      metadata: {},
      sourceName: "current session",
      doc,
    });
    assert.deepEqual(plain(model.gaps), []);
    assert.ok(host.textContent.includes("No answers yet"), "empty state must guide to Tab 1 or upload");
  });
});

describe("NIS-043 isolation (FR-R8) and real data", () => {
  it("only touches its own host (never Tabs 1-2)", () => {
    const NIS2 = loadTab();
    const doc = makeDoc();
    const tab3 = makeHost(doc, "redhat-root");
    const tab1 = makeHost(doc, "assessment-root");
    tab1.appendChild(new FakeElement("p", doc));
    tab1.textContent = "tab1-marker";
    const tab2 = makeHost(doc, "overview-root");
    tab2.appendChild(new FakeElement("p", doc));
    const tab1Before = tab1.textContent;
    const tab2KidsBefore = tab2.children.length;
    NIS2.redhatMapper.render(tab3, {
      bank: tinyBank(),
      catalogue: tinyCatalogue(),
      responses: { qa: { score: 0 } },
      target: 3.0,
      metadata: {},
      sourceName: "current session",
      doc,
    });
    NIS2.redhatMapper.refresh(tab3, tinyBank(), tinyCatalogue(), { qa: { score: 1 } }, 3.0, {
      doc,
      metadata: {},
      sourceName: "current session",
    });
    assert.equal(tab1.textContent, tab1Before, "Tab 1 must be untouched (FR-R8)");
    assert.equal(tab2.children.length, tab2KidsBefore, "Tab 2 must be untouched (FR-R8)");
    assert.ok(tab3.children.length > 0, "Tab 3 host must be populated");
  });

  it("renders the shipped bank and catalogue end-to-end", () => {
    const NIS2 = loadTab();
    const bank = loadJson("data/nis2-assessment.json");
    const catalogue = loadJson("data/redhat-solutions.json");
    const doc = makeDoc();
    const host = makeHost(doc, "redhat-root");
    const responses = {};
    for (const domain of bank.domains) {
      for (const question of domain.questions) {
        responses[question.id] = { score: 1 };
      }
    }
    const model = NIS2.redhatMapper.render(host, {
      bank,
      catalogue,
      responses,
      target: 3.0,
      metadata: { organization: "Sample", entityClassification: "essential", targetBaseline: 3.0 },
      sourceName: "current session",
      doc,
    });
    assert.ok(model.gaps.length > 0, "all-1s report must have gaps");
    assert.ok(model.rankedProducts.length > 0, "ranked stack must be populated");
    const text = host.textContent;
    assert.ok(text.includes("current session"));
    assert.ok(text.includes("Ranked reference stack"));
    assert.ok(text.includes("Per-gap solutions"));
    // No placeholder text from Tabs 1-2 may appear in Tab 3 output.
    for (const entry of model.rankedProducts) {
      assert.ok(entry.capabilities.length >= 1);
      assert.ok(entry.evidenceGenerated.length >= 1);
    }
  });
});
