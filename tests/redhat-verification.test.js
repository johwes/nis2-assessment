"use strict";

// NIS-046: visible "proposed / verified" badge and lifecycle (GA / preview)
// labels in Tab 3. Unverified mappings are labelled; a filter can hide them.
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

// --- Minimal fake DOM (mirrors tests/redhat-tab.test.js) ---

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
        lifecycle: "preview",
        status: "verified",
      },
    },
    questionMappings: [
      { questionId: "qa", coverage: "redhat_core", solutionIds: ["p-a"], howItHelps: "Helps A", confidence: "high", status: "proposed" },
      { questionId: "qb", coverage: "redhat_core", solutionIds: ["p-b"], howItHelps: "Helps B", confidence: "medium", status: "verified" },
    ],
  };
}

function plain(value) {
  return JSON.parse(JSON.stringify(value));
}

describe("NIS-046 hygiene (SPEC 2.5, NFR-6)", () => {
  it("stays a classic script with no fetch/innerHTML", () => {
    const code = read("js/redhat-mapper.js");
    assert.doesNotMatch(code, /^\s*import\s+/m, "no ES import syntax (SPEC 2.5)");
    assert.doesNotMatch(code, /^\s*export\s+(default|const|let|var|function|class|\{)/m, "no ES export syntax");
    assert.doesNotMatch(code, /fetch\s*\(/, "no fetch() for data");
    assert.doesNotMatch(code, /innerHTML/, "no innerHTML (NFR-6)");
    assert.ok(code.includes("textContent"), "Tab 3 UI must use textContent");
  });

  it("exposes the NIS-046 verification API", () => {
    const NIS2 = loadTab();
    for (const name of [
      "verificationStatusOf",
      "isVerifiedStatus",
      "statusBadgeText",
      "lifecycleBadgeText",
      "filterGapsByVerification",
      "filterProductsByVerification",
    ]) {
      assert.ok(NIS2.redhatMapper[name] !== undefined, `redhatMapper must expose ${name}`);
    }
  });

  it("app shell persists the verified-only filter without leaking into Tabs 1-2", () => {
    const appCode = read("js/app.js");
    assert.doesNotMatch(appCode, /innerHTML/, "no innerHTML (NFR-6)");
    assert.ok(appCode.includes("redhatHideUnverified"), "app.js must persist the NIS-046 filter");
    assert.ok(appCode.includes("redhat-root"), "Tab 3 wiring must target #redhat-root only");
  });
});

describe("NIS-046 pure verification helpers", () => {
  it("normalises status and formats badge text", () => {
    const NIS2 = loadTab();
    const m = NIS2.redhatMapper;
    assert.equal(m.verificationStatusOf("verified"), "verified");
    assert.equal(m.verificationStatusOf("VERIFIED"), "verified");
    assert.equal(m.verificationStatusOf("proposed"), "proposed");
    assert.equal(m.verificationStatusOf("bogus"), "proposed");
    assert.equal(m.verificationStatusOf(null), "proposed");
    assert.equal(m.isVerifiedStatus("verified"), true);
    assert.equal(m.isVerifiedStatus("proposed"), false);
    assert.equal(m.isVerifiedStatus(""), false);
    assert.equal(m.statusBadgeText("verified"), "Verified");
    assert.equal(m.statusBadgeText("proposed"), "Proposed");
    assert.equal(m.statusBadgeText("bogus"), "Proposed");
  });

  it("formats lifecycle labels for GA / preview / emerging", () => {
    const NIS2 = loadTab();
    const m = NIS2.redhatMapper;
    assert.equal(m.lifecycleBadgeText("ga"), "GA");
    assert.equal(m.lifecycleBadgeText("GA"), "GA");
    assert.equal(m.lifecycleBadgeText("preview"), "Preview");
    assert.equal(m.lifecycleBadgeText("emerging"), "Emerging");
    assert.equal(m.lifecycleBadgeText("bogus"), "\u2014");
    assert.equal(m.lifecycleBadgeText(null), "\u2014");
  });

  it("filters gaps and products by verification", () => {
    const NIS2 = loadTab();
    const m = NIS2.redhatMapper;
    const gaps = plain(m.findGaps(tinyBank(), tinyCatalogue(), { qa: { score: 0 }, qb: { score: 0 } }, 3.0));
    assert.equal(gaps.length, 2);
    assert.deepEqual(plain(m.filterGapsByVerification(gaps, false)).map((g) => g.questionId).sort(), ["qa", "qb"]);
    assert.deepEqual(plain(m.filterGapsByVerification(gaps, true)).map((g) => g.questionId), ["qb"]);
    assert.deepEqual(plain(m.filterGapsByVerification("bogus", true)), []);
    const ranked = plain(m.rankProducts(gaps, tinyCatalogue()));
    assert.equal(ranked.length, 2);
    assert.deepEqual(plain(m.filterProductsByVerification(ranked, false)).map((r) => r.solutionId).sort(), ["p-a", "p-b"]);
    assert.deepEqual(plain(m.filterProductsByVerification(ranked, true)).map((r) => r.solutionId), ["p-b"]);
    assert.deepEqual(plain(m.filterProductsByVerification(null, true)), []);
  });
});

describe("NIS-046 badges and filter in Tab 3", () => {
  it("labels every mapping and solution with Proposed/Verified plus lifecycle", () => {
    const NIS2 = loadTab();
    const doc = makeDoc();
    const host = makeHost(doc, "redhat-root");
    NIS2.redhatMapper.render(host, {
      bank: tinyBank(),
      catalogue: tinyCatalogue(),
      responses: { qa: { score: 0 }, qb: { score: 0 } },
      target: 3.0,
      metadata: {},
      sourceName: "current session",
      doc,
    });
    const text = host.textContent;
    assert.ok(text.includes("Proposed"), "unverified mappings must be labelled Proposed");
    assert.ok(text.includes("Verified"), "verified mappings must be labelled Verified");
    assert.ok(text.includes("GA"), "GA lifecycle must be labelled");
    assert.ok(text.includes("Preview"), "Preview lifecycle must be labelled");
    const badges = findAll(host, (n) => (n.getAttribute("class") || "").includes("nis2-badge"));
    assert.ok(badges.length >= 4, `expected status + lifecycle badges, got ${badges.length}`);
  });

  it("renders a Hide-unverified filter checkbox that hides proposed mappings", () => {
    const NIS2 = loadTab();
    const doc = makeDoc();
    const host = makeHost(doc, "redhat-root");
    NIS2.redhatMapper.render(host, {
      bank: tinyBank(),
      catalogue: tinyCatalogue(),
      responses: { qa: { score: 0 }, qb: { score: 0 } },
      target: 3.0,
      metadata: {},
      sourceName: "current session",
      doc,
    });
    const boxes = findAll(host, (n) => n.getAttribute("id") === "nis2-redhat-hide-unverified");
    assert.equal(boxes.length, 1, "filter checkbox must be rendered once");
    assert.ok(host.textContent.includes("Hide unverified"), "filter must be labelled");

    const doc2 = makeDoc();
    const host2 = makeHost(doc2, "redhat-root");
    const model = NIS2.redhatMapper.render(host2, {
      bank: tinyBank(),
      catalogue: tinyCatalogue(),
      responses: { qa: { score: 0 }, qb: { score: 0 } },
      target: 3.0,
      metadata: {},
      sourceName: "current session",
      hideUnverified: true,
      doc: doc2,
    });
    assert.equal(model.hideUnverified, true);
    assert.deepEqual(plain(model.gaps.map((g) => g.questionId)), ["qb"]);
    assert.deepEqual(plain(model.rankedProducts.map((r) => r.solutionId)), ["p-b"]);
    assert.ok(host2.textContent.includes("verified mappings only"), "filter note must explain the view");
    assert.ok(!host2.textContent.includes("Prompt A"), "proposed gap must be hidden when the filter is on");
    assert.ok(host2.textContent.includes("Prompt B"), "verified gap must stay visible");
  });

  it("checkbox change re-renders with the new flag via onFilterChange", () => {
    const NIS2 = loadTab();
    const doc = makeDoc();
    const host = makeHost(doc, "redhat-root");
    let seen = null;
    NIS2.redhatMapper.render(host, {
      bank: tinyBank(),
      catalogue: tinyCatalogue(),
      responses: { qa: { score: 0 }, qb: { score: 0 } },
      target: 3.0,
      metadata: {},
      sourceName: "current session",
      hideUnverified: false,
      onFilterChange(checked) {
        seen = checked;
      },
      doc,
    });
    const boxes = findAll(host, (n) => n.getAttribute("id") === "nis2-redhat-hide-unverified");
    assert.equal(boxes.length, 1);
    const box = boxes[0];
    box.checked = true;
    for (const fn of box._listeners.change || []) {
      fn({});
    }
    assert.equal(seen, true, "toggling the filter must call onFilterChange");
    assert.ok(host.textContent.includes("verified mappings only"), "view must re-render verified-only");
  });

  it("shipped catalogue labels verified data and the filter keeps verified gaps visible", () => {
    const NIS2 = loadTab();
    const bank = loadJson("data/nis2-assessment.json");
    const catalogue = loadJson("data/redhat-solutions.json");
    const doc = makeDoc();
    const host = makeHost(doc, "redhat-root");
    const responses = {};
    let n = 0;
    for (const domain of bank.domains) {
      for (const question of domain.questions) {
        if (n < 4) {
          responses[question.id] = { score: 0 };
        }
        n += 1;
      }
    }
    NIS2.redhatMapper.render(host, {
      bank, catalogue, responses, target: 3.0,
      metadata: {}, sourceName: "current session",
      doc,
    });
    assert.ok(host.textContent.includes("Verified"), "shipped verified data must show Verified badges");

    const doc2 = makeDoc();
    const host2 = makeHost(doc2, "redhat-root");
    const model = NIS2.redhatMapper.render(host2, {
      bank, catalogue, responses, target: 3.0,
      metadata: {}, sourceName: "current session",
      hideUnverified: true, doc: doc2,
    });
    assert.equal(plain(model.gaps).length, 4, "verified gaps must remain visible when Hide unverified is enabled");
    assert.ok(host2.textContent.includes("verified mappings only"));
  });

  it("only touches its own host (FR-R8)", () => {
    const NIS2 = loadTab();
    const doc = makeDoc();
    const tab3 = makeHost(doc, "redhat-root");
    const tab1 = makeHost(doc, "assessment-root");
    tab1.textContent = "tab1-marker";
    NIS2.redhatMapper.render(tab3, {
      bank: tinyBank(),
      catalogue: tinyCatalogue(),
      responses: { qa: { score: 0 } },
      target: 3.0,
      metadata: {},
      sourceName: "current session",
      doc,
    });
    assert.equal(tab1.textContent, "tab1-marker", "Tab 1 must be untouched (FR-R8)");
    assert.ok(tab3.children.length > 0);
  });
});
