"use strict";

// NIS-051: Playbook print stylesheet (FR-R7 printable PDF via browser print).
// Acceptance: clean PDF through browser print.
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

FakeElement.prototype.appendChild = function (child) {
  child.parentNode = this;
  this.children.push(child);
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
  return {
    createElement(tag) {
      return new FakeElement(tag, this);
    },
  };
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

describe("NIS-051 print stylesheet wiring (SPEC 2.5)", () => {
  it("index.html loads print.css for print media only", () => {
    const html = read("index.html");
    assert.ok(
      html.includes('href="css/print.css"') && html.includes('media="print"'),
      "index.html must load css/print.css with media=\"print\""
    );
    assert.doesNotMatch(html, /type\s*=\s*["']module["']/);
  });

  it("print.css stays dependency-free (no fetch, CDN, ES modules)", () => {
    const css = read("css/print.css");
    assert.doesNotMatch(css, /fetch\s*\(/);
    assert.doesNotMatch(css, /cdn\.jsdelivr\.net|unpkg\.com|fonts\.googleapis\.com/);
    assert.doesNotMatch(css, /(src|href)\s*=\s*["']https?:\/\//);
    assert.doesNotMatch(css, /@import\s+["']https?:\/\//);
  });

  it("redhat-mapper.js stays a classic script with textContent only", () => {
    const code = read("js/redhat-mapper.js");
    assert.doesNotMatch(code, /^\s*import\s+/m);
    assert.doesNotMatch(code, /^\s*export\s+(default|const|let|var|function|class|\{)/m);
    assert.doesNotMatch(code, /fetch\s*\(/);
    assert.doesNotMatch(code, /innerHTML/);
    assert.ok(code.includes("textContent"));
  });
});

describe("NIS-051 print.css rules (clean PDF)", () => {
  it("defines a page size and print scope", () => {
    const css = read("css/print.css");
    assert.ok(css.includes("@page"), "print.css must define @page for PDF margins/size");
    assert.ok(css.includes("@media print"), "print.css must scope rules to @media print");
  });

  it("hides tab chrome and interactive controls", () => {
    const css = read("css/print.css");
    assert.ok(css.includes(".tabs"), "tabs must be hidden on paper");
    assert.ok(
      css.includes(".nis2-redhat-upload") || css.includes("upload-host"),
      "Tab 3 upload controls must be hidden on paper"
    );
    assert.ok(css.includes(".nis2-redhat-filter"), "verification filter must be hidden on paper");
    assert.ok(
      css.includes(".nis2-playbook-controls"),
      "playbook download/print controls must be hidden on paper"
    );
    assert.ok(css.includes("button"), "buttons must be hidden on paper");
  });

  it("keeps cards together and avoids orphan headings", () => {
    const css = read("css/print.css");
    assert.ok(
      css.includes("break-inside: avoid"),
      "cards must use break-inside: avoid so a gap never splits across pages"
    );
    assert.ok(css.includes(".nis2-redhat-gap-item"), "per-gap cards must be kept together");
    assert.ok(css.includes(".nis2-redhat-stack-item"), "ranked-stack rows must be kept together");
    assert.ok(
      css.includes(".nis2-redhat-eco-item") && css.includes(".nis2-redhat-oos-item"),
      "ecosystem and governance panels must be kept together"
    );
  });

  it("prints badges and colours in a greyscale-safe way", () => {
    const css = read("css/print.css");
    assert.ok(css.includes(".nis2-badge"), "verification/lifecycle badges must have print rules");
    assert.ok(
      css.includes("print-color-adjust"),
      "print.css must set print-color-adjust for faithful colour/greyscale PDF"
    );
  });

  it("keeps footer attribution visible and constrains media", () => {
    const css = read("css/print.css");
    assert.ok(css.includes(".site-footer"), "footer (attribution/disclaimer) must be styled for print");
    assert.ok(css.includes("canvas") || css.includes("max-width"), "media must be constrained to the page");
  });

  it("screen layout styles the new print button", () => {
    const css = read("css/layout.css");
    assert.ok(css.includes("#nis2-playbook-print"), "layout.css must style the print button");
    assert.ok(css.includes(".nis2-playbook-controls"), "layout.css must style the playbook controls block");
  });
});

describe("NIS-051 print button in Tab 3 (FR-R7, FR-R8)", () => {
  it("renders a print button alongside the download button", () => {
    const mapper = loadMapper();
    const doc = makeDoc();
    const host = makeHost(doc, "playbook-host");
    const controls = mapper.renderPlaybookControls(host, {
      doc,
      getMarkdown: () => ({ markdown: "# Playbook\n", filename: "nis2-playbook-test-2026-12-05.md" }),
      printImpl: () => {},
    });
    assert.ok(controls && controls.button, "must keep the Markdown download button");
    assert.ok(controls.printButton, "must render a print button (NIS-051)");
    assert.equal(controls.printButton.getAttribute("id"), "nis2-playbook-print");
    assert.equal(controls.printButton.getAttribute("type"), "button");
    assert.ok(
      controls.printButton.textContent.toLowerCase().includes("print"),
      "print button label must mention Print"
    );
    assert.ok(
      controls.element.textContent.includes("Download playbook") &&
        controls.element.textContent.includes("Print"),
      "both actions must live in the same controls block"
    );
  });

  it("print button calls the print hook and never throws", () => {
    const mapper = loadMapper();
    const doc = makeDoc();
    const host = makeHost(doc, "playbook-host");
    let calls = 0;
    const controls = mapper.renderPlaybookControls(host, {
      doc,
      getMarkdown: () => ({ markdown: "# Playbook\n", filename: "x.md" }),
      printImpl: () => {
        calls += 1;
      },
    });
    controls.printButton.click();
    assert.equal(calls, 1, "click must invoke the print hook once");
    // No hook: falls back gracefully without throwing.
    const host2 = makeHost(doc, "playbook-host-2");
    const controls2 = mapper.renderPlaybookControls(host2, { doc });
    assert.doesNotThrow(() => controls2.printButton.click(), "print without a hook must not throw");
  });

  it("only touches its own host (FR-R8) and degrades without a hook", () => {
    const mapper = loadMapper();
    const doc = makeDoc();
    const tab3 = makeHost(doc, "redhat-root");
    const tab1 = makeHost(doc, "assessment-root");
    tab1.textContent = "tab1-marker";
    const controls = mapper.renderPlaybookControls(tab3, { doc });
    controls.printButton.click();
    assert.equal(tab1.textContent, "tab1-marker", "Tab 1 must be untouched (FR-R8)");
    assert.ok(
      tab3.textContent.includes("Print"),
      "Tab 3 host must hold the print button"
    );
  });

  it("Tab 3 render includes the print action end-to-end", () => {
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
    const bank = {
      schemaVersion: "1.2.0",
      domains: [
        {
          id: "d1",
          chapter: 1,
          title: "Policy",
          questions: [{ id: "qa", prompt: "Prompt A", enisaRef: "Annex 1.1" }],
        },
      ],
    };
    const catalogue = {
      catalogVersion: "1.2.0",
      compatibleAssessmentSchema: "1.x",
      solutions: {
        "p-a": {
          name: "Product A",
          layer: "Platform",
          tagline: "Tag",
          capabilities: ["cap"],
          evidenceGenerated: ["ev"],
          ecosystemIntegrations: [],
          lifecycle: "ga",
          status: "proposed",
        },
      },
      questionMappings: [
        {
          questionId: "qa",
          coverage: "redhat_core",
          solutionIds: ["p-a"],
          howItHelps: "Helps",
          confidence: "high",
          status: "proposed",
        },
      ],
    };
    const model = NIS2.redhatMapper.render(host, {
      bank,
      catalogue,
      responses: { qa: { score: 0 } },
      target: 3.0,
      metadata: {},
      sourceName: "current session",
      doc,
    });
    assert.ok(model, "render must return a model");
    assert.ok(host.textContent.includes("Print playbook view"), "Tab 3 must offer the print action");
    assert.ok(host.textContent.includes("Download playbook"), "Tab 3 must keep the Markdown action");
  });
});
