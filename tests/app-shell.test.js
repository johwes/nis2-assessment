"use strict";

// NIS-012: app shell — tabs, CSS tokens, responsive layout.
// Acceptance: 3 tabs, keyboard navigable. Tab 3 is a placeholder.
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

// --- Minimal fake DOM for exercising js/app.js tab controller ---

function makeFakeElement(id, opts) {
  const o = opts || {};
  const el = {
    id,
    tagName: o.tagName || "div",
    tabIndex: o.tabIndex !== undefined ? o.tabIndex : 0,
    parentNode: null,
    _attrs: Object.assign({}, o.attrs || {}),
    _listeners: {},
    _focused: false,
    getAttribute(name) {
      return Object.prototype.hasOwnProperty.call(this._attrs, name) ? this._attrs[name] : null;
    },
    setAttribute(name, value) {
      this._attrs[name] = String(value);
    },
    removeAttribute(name) {
      delete this._attrs[name];
    },
    hasAttribute(name) {
      return Object.prototype.hasOwnProperty.call(this._attrs, name);
    },
    addEventListener(type, fn) {
      if (!this._listeners[type]) {
        this._listeners[type] = [];
      }
      this._listeners[type].push(fn);
    },
    focus() {
      this._focused = true;
    },
    hasChildNodes() {
      return false;
    },
  };
  return el;
}

function makeFakeShell() {
  const tabs = {
    "tab-assessment": makeFakeElement("tab-assessment", {
      tagName: "BUTTON",
      tabIndex: 0,
      attrs: { role: "tab", "aria-controls": "assessment", "aria-selected": "true" },
    }),
    "tab-overview": makeFakeElement("tab-overview", {
      tagName: "BUTTON",
      tabIndex: -1,
      attrs: { role: "tab", "aria-controls": "overview", "aria-selected": "false" },
    }),
    "tab-redhat": makeFakeElement("tab-redhat", {
      tagName: "BUTTON",
      tabIndex: -1,
      attrs: { role: "tab", "aria-controls": "redhat", "aria-selected": "false" },
    }),
    "tab-refarch": makeFakeElement("tab-refarch", {
      tagName: "BUTTON",
      tabIndex: -1,
      attrs: { role: "tab", "aria-controls": "refarch", "aria-selected": "false" },
    }),
  };
  const panels = {
    assessment: makeFakeElement("assessment", { tagName: "SECTION", attrs: {} }),
    overview: makeFakeElement("overview", { tagName: "SECTION", attrs: { hidden: "" } }),
    redhat: makeFakeElement("redhat", { tagName: "SECTION", attrs: { hidden: "" } }),
    refarch: makeFakeElement("refarch", { tagName: "SECTION", attrs: { hidden: "" } }),
  };
  // Footer nodes for populateFooter().
  const footer = {
    disclaimer: makeFakeElement("disclaimer", { tagName: "P" }),
    attribution: makeFakeElement("attribution", { tagName: "P" }),
    "independence-notice": makeFakeElement("independence-notice", { tagName: "P" }),
  };
  const byId = Object.assign({}, tabs, panels, footer);
  const docListeners = {};
  const doc = {
    _byId: byId,
    getElementById(id) {
      return byId[id] || null;
    },
    addEventListener(type, fn) {
      docListeners[type] = docListeners[type] || [];
      docListeners[type].push(fn);
    },
  };
  const winListeners = {};
  const locationObj = { hash: "" };
  const historyObj = {
    replaceStateCalls: 0,
    replaceState(_a, _b, url) {
      this.replaceStateCalls += 1;
      locationObj.hash = String(url);
    },
  };
  return { tabs, panels, footer, byId, doc, docListeners, winListeners, locationObj, historyObj };
}

function loadAppWithShell(shell) {
  const sandbox = { console };
  sandbox.window = sandbox;
  sandbox.globalThis = sandbox;
  sandbox.self = sandbox;
  sandbox.document = shell.doc;
  sandbox.location = shell.locationObj;
  sandbox.history = shell.historyObj;
  sandbox.addEventListener = function (type, fn) {
    shell.winListeners[type] = shell.winListeners[type] || [];
    shell.winListeners[type].push(fn);
  };
  // Minimal strings module surface for populateFooter().
  sandbox.NIS2 = {
    strings: {
      DISCLAIMER: "Indicative self-assessment only. National law and authority take precedence.",
      ENISA_ATTRIBUTION: "Requirement, guidance and evidence text is adapted from ENISA (test).",
      INDEPENDENCE_NOTICE: "This is an independent, community tool (test).",
    },
  };
  vm.createContext(sandbox);
  vm.runInContext(read("js/app.js"), sandbox, { filename: "js/app.js" });
  assert.ok(sandbox.NIS2 && sandbox.NIS2.app, "js/app.js must define window.NIS2.app");
  return sandbox.NIS2.app;
}

function fire(el, type, event) {
  const handlers = el._listeners[type] || [];
  for (const fn of handlers) {
    fn(event || {});
  }
}

describe("NIS-012 tab structure (index.html)", () => {
  it("has a tablist with exactly 4 tabs", () => {
    const html = read("index.html");
    assert.ok(html.includes('role="tablist"'), "needs a tablist container");
    const tabCount = (html.match(/role="tab"/g) || []).length;
    assert.equal(tabCount, 4, `expected 4 tabs, found ${tabCount}`);
    for (const id of ["tab-assessment", "tab-overview", "tab-redhat", "tab-refarch"]) {
      assert.ok(html.includes(`id="${id}"`), `missing tab: ${id}`);
    }
  });

  it("wires tabs to panels with aria-controls / aria-labelledby", () => {
    const html = read("index.html");
    for (const [tab, panel] of [
      ["tab-assessment", "assessment"],
      ["tab-overview", "overview"],
      ["tab-redhat", "redhat"],
      ["tab-refarch", "refarch"],
    ]) {
      assert.ok(html.includes(`aria-controls="${panel}"`), `${tab} must control ${panel}`);
      assert.ok(html.includes(`id="${panel}"`), `missing panel: ${panel}`);
      assert.ok(html.includes(`aria-labelledby="${tab}"`), `${panel} must be labelled by ${tab}`);
    }
    assert.ok(html.includes('role="tabpanel"'), "panels need role=tabpanel");
  });

  it("uses roving tabindex and hides inactive panels", () => {
    const html = read("index.html");
    assert.ok(html.includes('aria-selected="true"'), "active tab must be marked");
    assert.ok(html.includes('aria-selected="false"'), "inactive tabs must be marked");
    assert.ok(html.includes('tabindex="-1"'), "inactive tabs use roving tabindex (-1)");
    const hiddenCount = (html.match(/\bhidden\b/g) || []).length;
    assert.ok(hiddenCount >= 2, `expected 2 hidden panels, found ${hiddenCount}`);
  });

  it("keeps Tab 3 as a placeholder panel", () => {
    const html = read("index.html");
    assert.ok(html.includes('id="redhat-root"'), "Tab 3 needs #redhat-root");
    const panel = html.slice(html.indexOf('id="redhat"'));
    assert.ok(/placeholder/i.test(panel), "Tab 3 panel must carry placeholder text");
  });

  it("has a skip link and labelled tablist for keyboard users", () => {
    const html = read("index.html");
    assert.ok(html.includes('class="skip-link"'), "needs a skip link");
    assert.ok(html.includes('href="#main"'), "skip link must target #main");
    assert.ok(html.includes('id="main"'), "needs #main target");
    assert.match(html, /aria-label="[^"]+"/, "tablist must have an accessible label");
  });

  it("stays a classic-script, file://-friendly shell", () => {
    const html = read("index.html");
    assert.doesNotMatch(html, /type\s*=\s*["']module["']/);
    assert.doesNotMatch(html, /fetch\s*\(/);
    assert.doesNotMatch(html, /(src|href)\s*=\s*["']https?:\/\//);
    assert.ok(html.includes("Content-Security-Policy"), "CSP meta tag required");
    assert.ok(html.includes('src="js/app.js"'), "must load js/app.js as a classic script");
  });
});

describe("NIS-012 design tokens (css/tokens.css)", () => {
  it("defines the neutral token set", () => {
    const css = read("css/tokens.css");
    for (const token of [
      "--nis2-bg",
      "--nis2-surface",
      "--nis2-fg",
      "--nis2-muted",
      "--nis2-accent",
      "--nis2-border",
      "--nis2-focus",
      "--nis2-gap",
      "--nis2-radius",
      "--nis2-max-width",
    ]) {
      assert.ok(css.includes(token), `tokens.css must define ${token}`);
    }
    assert.ok(css.includes(":root"), "tokens must live in :root");
  });

  it("avoids vendor brand colours", () => {
    const css = read("css/tokens.css").toLowerCase();
    // Red Hat brand red must never become a theme token.
    assert.ok(!css.includes("#ee0000"), "tokens.css must not use Red Hat brand red");
  });
});

describe("NIS-012 responsive tab layout (css/layout.css)", () => {
  it("styles the tab bar, selected tab and panels", () => {
    const css = read("css/layout.css");
    assert.ok(css.includes(".tabs"), "layout.css must style .tabs");
    assert.ok(css.includes('[role="tab"]'), "layout.css must style [role=tab]");
    assert.ok(css.includes('[aria-selected="true"]'), "layout.css must highlight the selected tab");
    assert.ok(css.includes('[role="tabpanel"]'), "layout.css must style panels");
  });

  it("supports keyboard focus and hidden panels", () => {
    const css = read("css/layout.css");
    assert.ok(css.includes(":focus-visible"), "layout.css must show a visible focus ring");
    assert.ok(css.includes("--nis2-focus"), "focus ring must use the focus token");
    assert.ok(css.includes("[hidden]"), "layout.css must hide [hidden] panels");
  });

  it("collapses responsively at two breakpoints", () => {
    const css = read("css/layout.css");
    assert.ok(css.includes("@media"), "layout.css needs responsive breakpoints");
    assert.ok(css.includes("900px"), "layout.css must keep the ~900px breakpoint");
    assert.ok(css.includes("640px"), "layout.css must keep the ~640px breakpoint");
  });
});

describe("NIS-012 tab controller (js/app.js)", () => {
  it("stays a classic script with no fetch/innerHTML", () => {
    const code = read("js/app.js");
    assert.doesNotMatch(code, /^\s*import\s+/m, "no ES import syntax (SPEC 2.5)");
    assert.doesNotMatch(code, /^\s*export\s+(default|const|let|var|function|class|\{)/m, "no ES export syntax");
    assert.doesNotMatch(code, /fetch\s*\(/, "no fetch() for data");
    assert.doesNotMatch(code, /innerHTML/, "no innerHTML (NFR-6)");
    assert.ok(code.includes("textContent"), "footer wiring must use textContent");
    assert.ok(code.includes("addEventListener"), "tabs must be wired with listeners");
  });

  it("exposes the tab helpers on NIS2.app", () => {
    const shell = makeFakeShell();
    const app = loadAppWithShell(shell);
    for (const name of [
      "TAB_IDS",
      "activateTab",
      "normalizeHash",
      "nextTabId",
      "getActiveTabId",
      "onTabKeyDown",
      "initTabs",
    ]) {
      assert.ok(app[name] !== undefined, `NIS2.app must expose ${name}`);
    }
    assert.deepEqual(Array.from(app.TAB_IDS), ["assessment", "overview", "redhat", "refarch"]);
  });

  it("normalises hashes and rejects unknown ones", () => {
    const app = loadAppWithShell(makeFakeShell());
    assert.equal(app.normalizeHash("#overview"), "overview");
    assert.equal(app.normalizeHash("redhat"), "redhat");
    assert.equal(app.normalizeHash("#refarch"), "refarch");
    assert.equal(app.normalizeHash("#/assessment"), "assessment");
    assert.equal(app.normalizeHash("#Overview"), "overview");
    assert.equal(app.normalizeHash("#nope"), null);
    assert.equal(app.normalizeHash(""), null);
    assert.equal(app.normalizeHash(null), null);
  });

  it("wraps arrow-key neighbours", () => {
    const app = loadAppWithShell(makeFakeShell());
    assert.equal(app.nextTabId("assessment", 1), "overview");
    assert.equal(app.nextTabId("overview", 1), "redhat");
    assert.equal(app.nextTabId("redhat", 1), "refarch");
    assert.equal(app.nextTabId("refarch", 1), "assessment");
    assert.equal(app.nextTabId("assessment", -1), "refarch");
    assert.equal(app.nextTabId("unknown", 1), "assessment");
  });

  it("activateTab toggles selected, tabindex and hidden state", () => {
    const shell = makeFakeShell();
    const app = loadAppWithShell(shell);
    assert.equal(app.activateTab("overview", { doc: shell.doc, location: shell.locationObj, history: shell.historyObj }), true);
    assert.equal(shell.tabs["tab-overview"].getAttribute("aria-selected"), "true");
    assert.equal(shell.tabs["tab-overview"].tabIndex, 0);
    assert.equal(shell.tabs["tab-assessment"].getAttribute("aria-selected"), "false");
    assert.equal(shell.tabs["tab-assessment"].tabIndex, -1);
    assert.ok(!shell.panels.overview.hasAttribute("hidden"), "active panel must not be hidden");
    assert.ok(shell.panels.assessment.hasAttribute("hidden"), "inactive panel must be hidden");
    assert.equal(app.activateTab("nope", { doc: shell.doc }), false);
  });

  it("arrow keys, Home and End move focus between tabs", () => {
    const shell = makeFakeShell();
    const app = loadAppWithShell(shell);
    app.activateTab("assessment", { doc: shell.doc, updateHash: false });
    const press = (key, tabId) => ({
      key,
      target: shell.tabs[tabId],
      preventDefault() {},
    });
    assert.equal(app.onTabKeyDown(press("ArrowRight", "tab-assessment"), shell.doc), true);
    assert.equal(app.getActiveTabId(shell.doc), "overview");
    assert.equal(app.onTabKeyDown(press("ArrowRight", "tab-overview"), shell.doc), true);
    assert.equal(app.getActiveTabId(shell.doc), "redhat");
    assert.equal(app.onTabKeyDown(press("ArrowLeft", "tab-redhat"), shell.doc), true);
    assert.equal(app.getActiveTabId(shell.doc), "overview");
    assert.equal(app.onTabKeyDown(press("ArrowLeft", "tab-overview"), shell.doc), true);
    assert.equal(app.getActiveTabId(shell.doc), "assessment");
    // Wrap-around: left from the first tab lands on the last.
    assert.equal(app.onTabKeyDown(press("ArrowLeft", "tab-assessment"), shell.doc), true);
    assert.equal(app.getActiveTabId(shell.doc), "refarch");
    // Home/End jump to the ends.
    assert.equal(app.onTabKeyDown(press("Home", "tab-refarch"), shell.doc), true);
    assert.equal(app.getActiveTabId(shell.doc), "assessment");
    assert.equal(app.onTabKeyDown(press("End", "tab-assessment"), shell.doc), true);
    assert.equal(app.getActiveTabId(shell.doc), "refarch");
    // Focus follows the newly active tab (automatic activation).
    assert.equal(shell.tabs["tab-refarch"]._focused, true);
    assert.equal(app.onTabKeyDown(press("Enter", "tab-refarch"), shell.doc), false);
  });

  it("clicking a tab activates it", () => {
    const shell = makeFakeShell();
    loadAppWithShell(shell);
    // loadAppWithShell does not auto-wire (no init call); wire explicitly.
    const sandbox = { console };
    sandbox.window = sandbox;
    sandbox.globalThis = sandbox;
    sandbox.self = sandbox;
    sandbox.document = shell.doc;
    sandbox.location = shell.locationObj;
    sandbox.history = shell.historyObj;
    sandbox.addEventListener = function (type, fn) {
      shell.winListeners[type] = shell.winListeners[type] || [];
      shell.winListeners[type].push(fn);
    };
    sandbox.NIS2 = { strings: {} };
    vm.createContext(sandbox);
    vm.runInContext(read("js/app.js"), sandbox, { filename: "js/app.js" });
    const app = sandbox.NIS2.app;
    app.wireTabs(shell.doc);
    fire(shell.tabs["tab-redhat"], "click", {});
    assert.equal(app.getActiveTabId(shell.doc), "redhat");
  });

  it("initTabs honours the hash and hashchange updates the active tab", () => {
    const shell = makeFakeShell();
    const app = loadAppWithShell(shell);
    shell.locationObj.hash = "#overview";
    assert.equal(app.initTabs(shell.doc, shell.locationObj), "overview");
    assert.equal(app.getActiveTabId(shell.doc), "overview");
    // Simulate a back-button hash change.
    shell.locationObj.hash = "#redhat";
    for (const fn of shell.winListeners.hashchange || []) {
      fn();
    }
    assert.equal(app.getActiveTabId(shell.doc), "redhat");
  });
});
