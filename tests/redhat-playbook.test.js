"use strict";

// NIS-050: Gap-to-Solution Playbook (Markdown, FR-R7).
// Acceptance: includes weak domains, mapped capabilities,
// shared-responsibility boundaries and a customer-confirmation note.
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

FakeElement.prototype.click = function () {
  const handlers = this._listeners.click || [];
  for (const fn of handlers) {
    fn({});
  }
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

function loadMapper() {
  const sandbox = { console };
  sandbox.window = sandbox;
  sandbox.globalThis = sandbox;
  sandbox.self = sandbox;
  vm.createContext(sandbox);
  vm.runInContext(read("js/redhat-mapper.js"), sandbox, { filename: "js/redhat-mapper.js" });
  assert.ok(sandbox.NIS2 && sandbox.NIS2.redhatMapper, "redhat-mapper.js must expose NIS2.redhatMapper");
  return sandbox.NIS2.redhatMapper;
}

function loadMapperWithStrings() {
  const sandbox = { console };
  sandbox.window = sandbox;
  sandbox.globalThis = sandbox;
  sandbox.self = sandbox;
  vm.createContext(sandbox);
  vm.runInContext(read("js/strings.js"), sandbox, { filename: "js/strings.js" });
  vm.runInContext(read("js/redhat-mapper.js"), sandbox, { filename: "js/redhat-mapper.js" });
  return sandbox.NIS2;
}

function tinyBank() {
  return {
    schemaVersion: "1.2.0",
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
      {
        id: "d2",
        chapter: 2,
        title: "Supply",
        questions: [
          { id: "qc", prompt: "Prompt C", enisaRef: "Annex 2.1" },
          { id: "qd", prompt: "Prompt D", enisaRef: "Annex 2.2" },
        ],
      },
    ],
  };
}

function tinyCatalogue() {
  return {
    catalogVersion: "1.2.0",
    compatibleAssessmentSchema: "1.x",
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
    },
    questionMappings: [
      { questionId: "qa", coverage: "redhat_core", solutionIds: ["p-a"], howItHelps: "Helps A", confidence: "high", status: "proposed" },
      { questionId: "qb", coverage: "redhat_plus_ecosystem", solutionIds: ["p-a"], howItHelps: "Helps B with a partner", confidence: "high", status: "proposed" },
      { questionId: "qc", coverage: "ecosystem_only", solutionIds: [], howItHelps: "Needs partner tooling.", confidence: "high", status: "proposed" },
      { questionId: "qd", coverage: "out_of_scope", solutionIds: [], howItHelps: "Governance responsibility.", confidence: "high", status: "proposed" },
    ],
  };
}

function plain(value) {
  return JSON.parse(JSON.stringify(value));
}

describe("NIS-050 hygiene (SPEC 2.5, NFR-6)", () => {
  it("stays a classic script with no fetch/innerHTML", () => {
    const code = read("js/redhat-mapper.js");
    assert.doesNotMatch(code, /^\s*import\s+/m, "no ES import syntax (SPEC 2.5)");
    assert.doesNotMatch(code, /^\s*export\s+(default|const|let|var|function|class|\{)/m, "no ES export syntax");
    assert.doesNotMatch(code, /fetch\s*\(/, "no fetch() for data");
    assert.doesNotMatch(code, /innerHTML/, "no innerHTML (NFR-6)");
    assert.ok(code.includes("textContent"), "Tab 3 UI must use textContent");
  });

  it("exposes the playbook API alongside the Tab 3 API", () => {
    const mapper = loadMapper();
    for (const name of [
      "buildWeakDomainRows",
      "buildPlaybookMarkdown",
      "playbookFilename",
      "downloadPlaybook",
      "renderPlaybookControls",
    ]) {
      assert.ok(mapper[name] !== undefined, `redhatMapper must expose ${name}`);
    }
  });
});

describe("NIS-050 weak domains", () => {
  it("lists domains weakest first with score, target, gap and answered counts", () => {
    const mapper = loadMapper();
    const rows = plain(mapper.buildWeakDomainRows(
      tinyBank(),
      { qa: { score: 0 }, qb: { score: 0 }, qc: { score: 3 }, qd: { score: 3 } },
      3.0
    ));
    assert.equal(rows.length, 2);
    assert.equal(rows[0].domainId, "d1", "d1 (score 0) is weaker than d2 (score 3)");
    assert.equal(rows[0].score, 0);
    assert.equal(rows[0].gap, 3.0);
    assert.equal(rows[1].domainId, "d2");
    assert.equal(rows[1].gap, 0);
    assert.equal(rows[0].answered, 2);
  });

  it("excludes N/A answers and tolerates malformed input", () => {
    const mapper = loadMapper();
    const rows = plain(mapper.buildWeakDomainRows(
      tinyBank(),
      { qa: { score: 0, na: true, naJustification: "x" }, qb: { score: 1 } },
      3.0
    ));
    const d1 = rows.find((r) => r.domainId === "d1");
    assert.equal(d1.answered, 1, "N/A answers are excluded (FR-A6)");
    assert.equal(d1.score, 1);
    assert.deepEqual(plain(mapper.buildWeakDomainRows(null, null, "bogus")), []);
  });
});

describe("NIS-050 playbook Markdown (FR-R7)", () => {
  it("includes weak domains, mapped capabilities, boundaries and confirmation", () => {
    const mapper = loadMapper();
    const md = mapper.buildPlaybookMarkdown(
      tinyBank(),
      tinyCatalogue(),
      { qa: { score: 0 }, qb: { score: 1 }, qc: { score: 0 }, qd: { score: 0 } },
      {
        metadata: { organization: "Example AB", entityClassification: "essential", targetBaseline: 3.0 },
        target: 3.0,
        sourceName: "current session",
        exportedAt: "2026-12-05T10:00:00Z",
        now: "2026-12-05T10:00:00Z",
      }
    );
    assert.ok(md.includes("# NIS2 Gap-to-Solution Playbook"), "must have a title");
    assert.ok(md.includes("## Weak domains"), "must include weak domains (FR-R7)");
    assert.ok(md.includes("Policy") && md.includes("Supply"), "weak-domain table must list domains");
    assert.ok(md.includes("## Ranked reference stack"), "must include the ranked stack");
    assert.ok(md.includes("Product A"), "must name mapped products");
    assert.ok(md.includes("cap-a"), "must include mapped capabilities (FR-R7)");
    assert.ok(md.includes("ev-a"), "must include the evidence products generate");
    assert.ok(md.includes("## Per-gap actions"), "must include per-gap actions");
    assert.ok(md.includes("## Shared-responsibility boundaries"), "must include shared-responsibility boundaries (FR-R7)");
    assert.ok(md.includes("Partner-only") && md.includes("Governance and physical"), "boundaries must cover all four tiers");
    assert.ok(md.includes("customer confirmation") || md.includes("Customer-confirmation"), "must include a customer-confirmation note (FR-R7)");
    assert.ok(md.includes("National law"), "confirmation must state national-law precedence");
    assert.ok(md.includes("2 of 4 gaps addressable by Red Hat"), "must carry the coverage summary");
    assert.ok(md.includes("## Ecosystem and partner tooling gaps"), "must list ecosystem gaps");
    assert.ok(md.includes("## Governance and physical gaps"), "must list governance gaps");
    assert.ok(md.includes("no product claim"), "governance gaps must state no product claim");
  });

  it("escapes table-breaking characters in domain labels", () => {
    const mapper = loadMapper();
    const bank = tinyBank();
    bank.domains[0].title = "Pol|icy `area`";
    const md = mapper.buildPlaybookMarkdown(bank, tinyCatalogue(), { qa: { score: 0 } }, { target: 3.0, metadata: {} });
    assert.ok(md.includes("Pol\\|icy"), "pipes in table cells must be escaped so tables survive");
    const tableLines = md.split("\n").filter((l) => l.startsWith("| "));
    assert.ok(tableLines.length > 0, "weak-domain table must render");
    for (const line of tableLines) {
      assert.ok(!line.includes("Pol|icy"), `raw pipes must not leak into table cells, got: ${line}`);
    }
  });

  it("excludes N/A answers from gaps and still works when empty", () => {
    const mapper = loadMapper();
    const md = mapper.buildPlaybookMarkdown(
      tinyBank(), tinyCatalogue(),
      { qa: { score: 0, na: true, naJustification: "outsourced" } },
      { target: 3.0, metadata: {} }
    );
    assert.ok(!md.includes("### qa"), "N/A answers are not gaps (FR-A6)");
    const empty = mapper.buildPlaybookMarkdown(tinyBank(), tinyCatalogue(), {}, { target: 3.0, metadata: {} });
    assert.ok(empty.includes("# NIS2 Gap-to-Solution Playbook"));
    assert.ok(empty.includes("ENISA"), "empty playbook still carries the ENISA attribution");
    assert.ok(empty.includes("independent, community tool"), "empty playbook still carries the independence notice");
  });

  it("uses the shared strings attribution when available and notes verified-only", () => {
    const NIS2 = loadMapperWithStrings();
    const md = NIS2.redhatMapper.buildPlaybookMarkdown(
      tinyBank(), tinyCatalogue(), { qa: { score: 0 } },
      { target: 3.0, metadata: {}, hideUnverified: true }
    );
    assert.ok(md.includes(NIS2.strings.ENISA_ATTRIBUTION.slice(0, 40)), "must reuse the shared attribution text");
    assert.ok(md.includes("verified mappings only"), "verified-only filter must be documented in the file");
  });

  it("builds a portable filename", () => {
    const mapper = loadMapper();
    assert.match(
      mapper.playbookFilename({ organization: "Example AB" }, "2026-12-05T10:00:00Z"),
      /^nis2-playbook-example-ab-\d{4}-\d{2}-\d{2}\.md$/
    );
    assert.match(mapper.playbookFilename({}, null), /^nis2-playbook-.*\.md$/);
  });
});

describe("NIS-050 Blob download (SPEC 2.5, works from file://)", () => {
  it("downloads via Blob + anchor without navigating and never throws", () => {
    const mapper = loadMapper();
    const seen = {};
    function FakeBlob(parts, opts) {
      seen.parts = parts;
      seen.type = opts && opts.type;
    }
    const fakeURL = {
      createObjectURL(blob) {
        seen.blob = blob;
        return "blob:fake-url";
      },
      revokeObjectURL(url) {
        seen.revoked = url;
      },
    };
    const doc = makeDoc();
    let clickedHref = null;
    let clickedDownload = null;
    const origCreate = doc.createElement.bind(doc);
    doc.createElement = (tag) => {
      const el = origCreate(tag);
      el.click = () => {
        clickedHref = el.getAttribute("href");
        clickedDownload = el.getAttribute("download");
      };
      return el;
    };
    const result = plain(mapper.downloadPlaybook("# Playbook\n", {
      filename: "nis2-playbook-example-ab-2026-12-05.md",
      doc,
      URLImpl: fakeURL,
      BlobImpl: FakeBlob,
    }));
    assert.equal(result.filename, "nis2-playbook-example-ab-2026-12-05.md");
    assert.equal(clickedHref, "blob:fake-url");
    assert.equal(clickedDownload, result.filename);
    assert.equal(seen.revoked, "blob:fake-url");
    assert.equal(seen.type, "text/markdown");
    assert.equal(result.downloaded, true);
    assert.equal(result.markdown, "# Playbook\n");
  });

  it("returns the payload even when Blob/DOM is unavailable", () => {
    const mapper = loadMapper();
    const result = plain(mapper.downloadPlaybook("# Playbook\n", { doc: null, URLImpl: null, BlobImpl: null }));
    assert.equal(result.downloaded, false);
    assert.match(result.filename, /^nis2-playbook-.*\.md$/);
    assert.equal(result.markdown, "# Playbook\n");
  });
});

describe("NIS-050 playbook button in Tab 3 (FR-R7, FR-R8)", () => {
  it("renders a download button that exports the current view", () => {
    const mapper = loadMapper();
    const doc = makeDoc();
    const host = makeHost(doc, "playbook-host");
    let downloaded = null;
    const controls = mapper.renderPlaybookControls(host, {
      doc,
      bank: tinyBank(),
      catalogue: tinyCatalogue(),
      responses: { qa: { score: 0 }, qd: { score: 0 } },
      target: 3.0,
      metadata: { organization: "Example AB", entityClassification: "essential", targetBaseline: 3.0 },
      dateValue: "2026-12-05T10:00:00Z",
      URLImpl: null,
      BlobImpl: null,
      onDownload: (result) => {
        downloaded = plain(result);
      },
    });
    assert.ok(controls && controls.button, "must render a playbook button");
    assert.equal(controls.button.getAttribute("id"), "nis2-playbook-download");
    assert.equal(controls.button.getAttribute("type"), "button");
    controls.button.click();
    assert.ok(downloaded, "click must produce a playbook payload");
    assert.match(downloaded.filename, /^nis2-playbook-example-ab-\d{4}-\d{2}-\d{2}\.md$/);
    assert.ok(downloaded.markdown.includes("# NIS2 Gap-to-Solution Playbook"));
    assert.ok(downloaded.markdown.includes("Product A"));
    assert.ok(controls.statusEl.textContent.includes("Playbook ready"), "status line must confirm the file");
  });

  it("only touches its own host (FR-R8) and degrades without a markdown source", () => {
    const mapper = loadMapper();
    const doc = makeDoc();
    const tab3 = makeHost(doc, "redhat-root");
    const tab1 = makeHost(doc, "assessment-root");
    tab1.textContent = "tab1-marker";
    const controls = mapper.renderPlaybookControls(tab3, {
      doc,
      getMarkdown: () => ({ markdown: "", filename: "" }),
    });
    controls.button.click();
    assert.equal(tab1.textContent, "tab1-marker", "Tab 1 must be untouched (FR-R8)");
    assert.ok(controls.statusEl.textContent.includes("left unchanged"), "empty build must be non-destructive");
  });

  it("Tab 3 render includes the playbook section end-to-end", () => {
    const sandbox = { console };
    sandbox.window = sandbox;
    sandbox.globalThis = sandbox;
    sandbox.self = sandbox;
    vm.createContext(sandbox);
    vm.runInContext(read("js/state.js"), sandbox, { filename: "js/state.js" });
    vm.runInContext(read("js/redhat-mapper.js"), sandbox, { filename: "js/redhat-mapper.js" });
    const NIS2 = sandbox.NIS2;
    const doc = makeDoc();
    const host = makeHost(doc, "redhat-root");
    const model = NIS2.redhatMapper.render(host, {
      bank: tinyBank(),
      catalogue: tinyCatalogue(),
      responses: { qa: { score: 0 }, qd: { score: 0 } },
      target: 3.0,
      metadata: {},
      sourceName: "current session",
      doc,
    });
    assert.ok(model, "render must return a model");
    assert.ok(host.textContent.includes("Gap-to-Solution Playbook"), "Tab 3 must offer the playbook");
    assert.ok(host.textContent.includes("Download playbook"), "Tab 3 must show the download button");
  });
});

describe("NIS-050 real data", () => {
  it("builds a complete playbook from the shipped bank and catalogue", () => {
    const mapper = loadMapper();
    const bank = loadJson("data/nis2-assessment.json");
    const catalogue = loadJson("data/redhat-solutions.json");
    const responses = {};
    for (const domain of bank.domains) {
      for (const question of domain.questions) {
        responses[question.id] = { score: 1 };
      }
    }
    const md = mapper.buildPlaybookMarkdown(bank, catalogue, responses, {
      metadata: { organization: "Sample", entityClassification: "essential", targetBaseline: 3.0 },
      target: 3.0,
      sourceName: "current session",
      now: "2026-12-05T10:00:00Z",
    });
    for (const section of [
      "# NIS2 Gap-to-Solution Playbook",
      "## Weak domains",
      "## Ranked reference stack",
      "## Per-gap actions",
      "## Shared-responsibility boundaries",
      "## Ecosystem and partner tooling gaps",
      "## Governance and physical gaps",
      "Customer-confirmation note",
      "ENISA",
      "independent, community tool",
    ]) {
      assert.ok(md.includes(section), `playbook must contain: ${section}`);
    }
    assert.ok(md.length > 5000, `full playbook must be substantial, got ${md.length} chars`);
  });
});
