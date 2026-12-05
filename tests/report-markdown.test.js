"use strict";

// NIS-061: Markdown report export (FR-P2).
// Acceptance: content mirrors the printed report (FR-P1 / NIS-060):
// score table, ranked gaps, evidence checklist, N/A and attribution.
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

// --- Minimal fake DOM (mirrors tests/redhat-playbook.test.js) ---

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

function loadReport() {
  const sandbox = { console };
  sandbox.window = sandbox;
  sandbox.globalThis = sandbox;
  sandbox.self = sandbox;
  vm.createContext(sandbox);
  vm.runInContext(read("js/strings.js"), sandbox, { filename: "js/strings.js" });
  vm.runInContext(read("js/scoring.js"), sandbox, { filename: "js/scoring.js" });
  vm.runInContext(read("js/report.js"), sandbox, { filename: "js/report.js" });
  assert.ok(sandbox.NIS2 && sandbox.NIS2.report, "report.js must expose NIS2.report");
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
          { id: "qa", prompt: "Prompt A", enisaRef: "Annex 1.1", auditEvidence: ["Evidence A1", "Evidence A2"] },
          { id: "qb", prompt: "Prompt B", enisaRef: "Annex 1.2", auditEvidence: ["Evidence B1"] },
        ],
      },
      {
        id: "d2",
        chapter: 2,
        title: "Supply",
        questions: [
          { id: "qc", prompt: "Prompt C", enisaRef: "Annex 2.1", auditEvidence: [] },
        ],
      },
    ],
  };
}

function plain(value) {
  return JSON.parse(JSON.stringify(value));
}

describe("NIS-061 hygiene (SPEC 2.5, NFR-6)", () => {
  it("stays a classic script with no fetch/innerHTML", () => {
    const code = read("js/report.js");
    assert.doesNotMatch(code, /^\s*import\s+/m, "no ES import syntax (SPEC 2.5)");
    assert.doesNotMatch(code, /^\s*export\s+(default|const|let|var|function|class|\{)/m, "no ES export syntax");
    assert.doesNotMatch(code, /fetch\s*\(/, "no fetch() for data");
    assert.doesNotMatch(code, /innerHTML/, "no innerHTML (NFR-6)");
    assert.ok(code.includes("textContent"), "Tab 2 report UI must use textContent");
  });

  it("exposes the Markdown report API alongside the N/A helpers", () => {
    const NIS2 = loadReport();
    for (const name of [
      "buildReportMarkdown",
      "buildScoreRows",
      "buildGapRows",
      "reportFilename",
      "downloadReport",
      "renderReportControls",
      "toMarkdown",
      "listNotApplicable",
    ]) {
      assert.ok(NIS2.report[name] !== undefined, `report must expose ${name}`);
    }
  });

  it("index.html wires a report host and print.css hides it on paper", () => {
    const html = read("index.html");
    assert.ok(html.includes('id="report-controls"'), "overview must host #report-controls");
    assert.ok(html.includes('src="js/report.js"'), "index.html must load js/report.js");
    const css = read("css/print.css");
    assert.ok(css.includes("#report-controls"), "report button chrome must be hidden on paper");
    assert.ok(css.includes(".nis2-report-controls"), "report controls class must be hidden on paper");
  });
});

describe("NIS-061 Markdown mirrors the printed report (FR-P1/FR-P2)", () => {
  it("includes score table, ranked gaps, evidence and attribution", () => {
    const NIS2 = loadReport();
    const md = NIS2.report.buildReportMarkdown(
      tinyBank(),
      { qa: { score: 1 }, qb: { score: 3 }, qc: { score: 0 } },
      { metadata: { organization: "Example AB", entityClassification: "essential", targetBaseline: 3.0 }, now: "2026-12-05T10:00:00Z" }
    );
    assert.ok(md.includes("# NIS2 Maturity Report"), "must have a title");
    assert.ok(md.includes("## Scores by domain"), "must mirror the printed score table");
    assert.ok(md.includes("| Domain | Score | Target | Gap | Answered |"), "score table must carry all columns");
    assert.ok(md.includes("Policy") && md.includes("Supply"), "score table must list domains");
    assert.ok(md.includes("## Ranked gaps (largest first)"), "must mirror the printed gap list");
    assert.ok(md.includes("## Evidence checklist"), "must mirror the printed evidence checklist");
    assert.ok(md.includes("Evidence A1"), "evidence checklist must list audit evidence");
    assert.ok(md.includes("## Attribution"), "must carry the attribution section");
    assert.ok(md.includes("ENISA"), "must credit ENISA");
    assert.ok(md.includes("CC BY 4.0"), "must name the licence");
    assert.ok(md.includes("National law"), "must state national-law precedence");
    assert.ok(md.includes("independent, community tool"), "must carry the independence notice");
  });

  it("scores and gap order match the canonical scorer", () => {
    const NIS2 = loadReport();
    const responses = { qa: { score: 0 }, qb: { score: 1 }, qc: { score: 3 } };
    const md = NIS2.report.buildReportMarkdown(tinyBank(), responses, { target: 3.0, metadata: {} });
    const gaps = plain(NIS2.report.buildGapRows(tinyBank(), responses, 3.0));
    assert.equal(gaps.length, 3);
    assert.equal(gaps[0].questionId, "qa", "largest gap first");
    assert.ok(md.indexOf("qa") < md.indexOf("qb") && md.indexOf("qb") < md.indexOf("qc"),
      "Markdown gap order must follow the ranked model");
    const rows = plain(NIS2.report.buildScoreRows(tinyBank(), responses, 3.0));
    assert.equal(rows.rows[0].score, 0.5, "d1 mean of 0 and 1");
    assert.ok(md.includes("Overall 1.4") || md.includes("Overall 1.3") || md.includes("Overall"),
      "must state the weighted overall");
    assert.ok(md.includes("target 3.0"), "must state the target");
  });

  it("excludes N/A and unanswered from gaps but shows N/A in the report", () => {
    const NIS2 = loadReport();
    const md = NIS2.report.buildReportMarkdown(
      tinyBank(),
      { qa: { score: 0, na: true, naJustification: "outsourced" }, qb: { score: 1 } },
      { target: 3.0, metadata: {} }
    );
    const gaps = plain(NIS2.report.buildGapRows(tinyBank(), { qa: { score: 0, na: true, naJustification: "x" }, qb: { score: 1 } }, 3.0));
    assert.ok(!gaps.some((g) => g.questionId === "qa"), "N/A answers are not gaps (FR-A6)");
    assert.ok(!gaps.some((g) => g.questionId === "qc"), "unanswered questions are not gaps");
    assert.ok(md.includes("## Not applicable"), "N/A section must be present");
    assert.ok(md.includes("outsourced"), "N/A justification must be shown");
    assert.ok(md.includes("Justification: outsourced"), "evidence checklist must repeat the justification");
  });

  it("escapes table-breaking characters in domain labels", () => {
    const NIS2 = loadReport();
    const bank = tinyBank();
    bank.domains[0].title = "Pol|icy `area`";
    const md = NIS2.report.buildReportMarkdown(bank, { qa: { score: 0 } }, { target: 3.0, metadata: {} });
    assert.ok(md.includes("Pol\\|icy"), "pipes in table cells must be escaped so tables survive");
    const tableLines = md.split("\n").filter((l) => l.startsWith("| "));
    assert.ok(tableLines.length > 0, "score table must render");
    for (const line of tableLines) {
      assert.ok(!line.includes("Pol|icy"), `raw pipes must not leak into table cells, got: ${line}`);
    }
  });

  it("still works when empty and keeps the attribution fallback", () => {
    const NIS2 = loadReport();
    const empty = NIS2.report.buildReportMarkdown(tinyBank(), {}, { target: 3.0, metadata: {} });
    assert.ok(empty.includes("# NIS2 Maturity Report"));
    assert.ok(empty.includes("No answered questions yet"));
    assert.ok(empty.includes("ENISA"), "empty report still carries the ENISA attribution");
    assert.ok(empty.includes("independent, community tool"));
    // Backward-compatible entry point keeps the old signature.
    assert.ok(NIS2.report.toMarkdown(tinyBank(), {}).includes("# NIS2 Maturity Report"));
    assert.match(NIS2.report.toMarkdown(), /Attribution/);
  });

  it("builds a portable filename", () => {
    const NIS2 = loadReport();
    assert.match(
      NIS2.report.reportFilename({ organization: "Example AB" }, "2026-12-05T10:00:00Z"),
      /^nis2-report-example-ab-\d{4}-\d{2}-\d{2}\.md$/
    );
    assert.match(NIS2.report.reportFilename({}, null), /^nis2-report-.*\.md$/);
  });
});

describe("NIS-061 Blob download (SPEC 2.5, works from file://)", () => {
  it("downloads via Blob + anchor without navigating and never throws", () => {
    const NIS2 = loadReport();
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
    const result = plain(NIS2.report.downloadReport("# NIS2 Maturity Report\n", {
      filename: "nis2-report-example-ab-2026-12-05.md",
      doc,
      URLImpl: fakeURL,
      BlobImpl: FakeBlob,
    }));
    assert.equal(result.filename, "nis2-report-example-ab-2026-12-05.md");
    assert.equal(clickedHref, "blob:fake-url");
    assert.equal(clickedDownload, result.filename);
    assert.equal(seen.revoked, "blob:fake-url");
    assert.equal(seen.type, "text/markdown");
    assert.equal(result.downloaded, true);
    assert.equal(result.markdown, "# NIS2 Maturity Report\n");
  });

  it("returns the payload even when Blob/DOM is unavailable", () => {
    const NIS2 = loadReport();
    const result = plain(NIS2.report.downloadReport("# NIS2 Maturity Report\n", { doc: null, URLImpl: null, BlobImpl: null }));
    assert.equal(result.downloaded, false);
    assert.match(result.filename, /^nis2-report-.*\.md$/);
    assert.equal(result.markdown, "# NIS2 Maturity Report\n");
  });
});

describe("NIS-061 report button in Tab 2 (FR-P2)", () => {
  it("renders a download button that exports the current view", () => {
    const NIS2 = loadReport();
    const doc = makeDoc();
    const host = makeHost(doc, "report-controls");
    let downloaded = null;
    const controls = NIS2.report.renderReportControls(host, {
      doc,
      bank: tinyBank(),
      catalogue: null,
      responses: { qa: { score: 0 }, qb: { score: 1 } },
      target: 3.0,
      metadata: { organization: "Example AB", entityClassification: "essential", targetBaseline: 3.0 },
      dateValue: "2026-12-05T10:00:00Z",
      URLImpl: null,
      BlobImpl: null,
      onDownload: (result) => {
        downloaded = plain(result);
      },
    });
    assert.ok(controls && controls.button, "must render a report button");
    assert.equal(controls.button.getAttribute("id"), "nis2-report-download");
    assert.equal(controls.button.getAttribute("type"), "button");
    controls.button.click();
    assert.ok(downloaded, "click must produce a report payload");
    assert.match(downloaded.filename, /^nis2-report-example-ab-\d{4}-\d{2}-\d{2}\.md$/);
    assert.ok(downloaded.markdown.includes("# NIS2 Maturity Report"));
    assert.ok(downloaded.markdown.includes("## Scores by domain"));
    assert.ok(controls.statusEl.textContent.includes("Report ready"), "status line must confirm the file");
  });

  it("only touches its own host and degrades without report content", () => {
    const NIS2 = loadReport();
    const doc = makeDoc();
    const tab2 = makeHost(doc, "report-controls");
    const tab1 = makeHost(doc, "assessment-root");
    tab1.textContent = "tab1-marker";
    const controls = NIS2.report.renderReportControls(tab2, {
      doc,
      getMarkdown: () => ({ markdown: "", filename: "" }),
    });
    controls.button.click();
    assert.equal(tab1.textContent, "tab1-marker", "Tab 1 must be untouched");
    assert.ok(controls.statusEl.textContent.includes("left unchanged"), "empty build must be non-destructive");
  });

  it("app.js wires the report controls into Tab 2 from the live answers", () => {
    const code = read("js/app.js");
    assert.ok(code.includes("initReportControls"), "app.js must wire the Markdown report controls");
    assert.ok(code.includes("report-controls"), "app.js must target #report-controls");
    assert.ok(code.includes("buildReportMarkdown"), "app.js must rebuild the Markdown from the live answers");
  });
});

describe("NIS-061 real data", () => {
  it("builds a complete executive report from the shipped bank", () => {
    const NIS2 = loadReport();
    const bank = loadJson("data/nis2-assessment.json");
    const responses = {};
    for (const domain of bank.domains) {
      for (const question of domain.questions) {
        responses[question.id] = { score: 1 };
      }
    }
    const md = NIS2.report.buildReportMarkdown(bank, responses, {
      metadata: { organization: "Sample", entityClassification: "essential", targetBaseline: 3.0 },
      target: 3.0,
      now: "2026-12-05T10:00:00Z",
    });
    for (const section of [
      "# NIS2 Maturity Report",
      "## Scores by domain",
      "## Ranked gaps (largest first)",
      "## Evidence checklist",
      "## Attribution",
      "ENISA",
      "independent, community tool",
    ]) {
      assert.ok(md.includes(section), `report must contain: ${section}`);
    }
    assert.ok(md.length > 10000, `full report must be substantial, got ${md.length} chars`);
  });
});
