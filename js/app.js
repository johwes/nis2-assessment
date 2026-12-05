/* app.js: bootstrap and tab routing (NIS-012 app shell). */
/* Classic script (SPEC 2.5): exposes window.NIS2.app, no fetch, no ES modules. */
(function (root) {
  "use strict";

  var NIS2 = root.NIS2 || (root.NIS2 = {});

  var TAB_IDS = ["assessment", "overview", "redhat"];

  function isValidTabId(id) {
    return TAB_IDS.indexOf(id) !== -1;
  }

  function tabElementId(panelId) {
    return "tab-" + panelId;
  }

  // Normalise a location hash ("#overview", "overview", "#/overview") to a
  // tab panel id, or null when it does not name a tab.
  function normalizeHash(hash) {
    if (hash === null || hash === undefined) {
      return null;
    }
    var text = String(hash).replace(/^\s+|\s+$/g, "");
    if (text.charAt(0) === "#") {
      text = text.slice(1);
    }
    if (text.charAt(0) === "/") {
      text = text.slice(1);
    }
    text = text.toLowerCase();
    return isValidTabId(text) ? text : null;
  }

  // Wrap-around neighbour for arrow-key navigation (direction: +1 / -1).
  function nextTabId(currentId, direction) {
    var index = TAB_IDS.indexOf(currentId);
    if (index === -1) {
      return TAB_IDS[0];
    }
    var step = direction >= 0 ? 1 : -1;
    var next = (index + step + TAB_IDS.length) % TAB_IDS.length;
    return TAB_IDS[next];
  }

  function getTabElements(doc) {
    var scope = doc || (typeof document !== "undefined" ? document : null);
    if (!scope || typeof scope.getElementById !== "function") {
      return [];
    }
    var out = [];
    for (var i = 0; i < TAB_IDS.length; i++) {
      var el = scope.getElementById(tabElementId(TAB_IDS[i]));
      if (el) {
        out.push(el);
      }
    }
    return out;
  }

  function getActiveTabId(doc) {
    var scope = doc || (typeof document !== "undefined" ? document : null);
    if (!scope || typeof scope.getElementById !== "function") {
      return null;
    }
    for (var i = 0; i < TAB_IDS.length; i++) {
      var tab = scope.getElementById(tabElementId(TAB_IDS[i]));
      if (tab && tab.getAttribute && tab.getAttribute("aria-selected") === "true") {
        return TAB_IDS[i];
      }
    }
    return null;
  }

  // Activate one tab/panel pair. Updates aria-selected, roving tabindex and
  // the hidden state of panels, optionally moves focus and syncs the hash.
  // Returns true when a known tab was activated, false otherwise.
  function activateTab(panelId, options) {
    var opts = options || {};
    var doc = opts.doc || (typeof document !== "undefined" ? document : null);
    if (!isValidTabId(panelId) || !doc) {
      return false;
    }
    var loc = opts.location || (typeof location !== "undefined" ? location : null);
    var hist = opts.history || (typeof history !== "undefined" ? history : null);
    for (var i = 0; i < TAB_IDS.length; i++) {
      var id = TAB_IDS[i];
      var active = id === panelId;
      var tab = typeof doc.getElementById === "function" ? doc.getElementById(tabElementId(id)) : null;
      var panel = typeof doc.getElementById === "function" ? doc.getElementById(id) : null;
      if (tab) {
        tab.setAttribute("aria-selected", active ? "true" : "false");
        tab.tabIndex = active ? 0 : -1;
        if (active && opts.focus && typeof tab.focus === "function") {
          tab.focus();
        }
      }
      if (panel) {
        if (active) {
          panel.removeAttribute("hidden");
        } else {
          panel.setAttribute("hidden", "");
        }
      }
    }
    if (opts.updateHash !== false && loc) {
      var nextHash = "#" + panelId;
      if (loc.hash !== nextHash) {
        if (hist && typeof hist.replaceState === "function") {
          try {
            hist.replaceState(null, "", nextHash);
          } catch (err) {
            loc.hash = nextHash;
          }
        } else {
          loc.hash = nextHash;
        }
      }
    }
    return true;
  }

  function tabIdFromEventTarget(target, doc) {
    var scope = doc || (typeof document !== "undefined" ? document : null);
    if (!target || !scope) {
      return null;
    }
    var node = target;
    while (node && node !== scope) {
      if (node.getAttribute && node.getAttribute("role") === "tab") {
        var controls = node.getAttribute("aria-controls");
        if (isValidTabId(controls)) {
          return controls;
        }
        var id = typeof node.id === "string" ? node.id : "";
        if (id.indexOf("tab-") === 0 && isValidTabId(id.slice(4))) {
          return id.slice(4);
        }
        return null;
      }
      node = node.parentNode || null;
    }
    return null;
  }

  function onTabKeyDown(event, doc) {
    var key = event ? event.key : null;
    if (key !== "ArrowLeft" && key !== "ArrowRight" && key !== "Home" && key !== "End") {
      return false;
    }
    var current = tabIdFromEventTarget(event.target, doc) || getActiveTabId(doc);
    if (!current) {
      return false;
    }
    var next = current;
    if (key === "ArrowLeft") {
      next = nextTabId(current, -1);
    } else if (key === "ArrowRight") {
      next = nextTabId(current, 1);
    } else if (key === "Home") {
      next = TAB_IDS[0];
    } else if (key === "End") {
      next = TAB_IDS[TAB_IDS.length - 1];
    }
    if (typeof event.preventDefault === "function") {
      event.preventDefault();
    }
    activateTab(next, { focus: true, doc: doc });
    return true;
  }

  function wireTabs(doc) {
    var scope = doc || (typeof document !== "undefined" ? document : null);
    if (!scope || typeof scope.getElementById !== "function") {
      return false;
    }
    var tabs = getTabElements(scope);
    for (var i = 0; i < tabs.length; i++) {
      (function (tab) {
        if (typeof tab.addEventListener !== "function") {
          return;
        }
        tab.addEventListener("click", function () {
          var id = tabIdFromEventTarget(tab, scope);
          if (id) {
            activateTab(id, { doc: scope });
          }
        });
        tab.addEventListener("keydown", function (event) {
          onTabKeyDown(event, scope);
        });
      })(tabs[i]);
    }
    return tabs.length === TAB_IDS.length;
  }

  function initTabs(doc, loc) {
    var scope = doc || (typeof document !== "undefined" ? document : null);
    if (!scope) {
      return null;
    }
    var locationObj = loc || (typeof location !== "undefined" ? location : { hash: "" });
    var initial = normalizeHash(locationObj.hash) || "assessment";
    wireTabs(scope);
    activateTab(initial, { doc: scope, updateHash: false });
    // Deep-link support: back/forward buttons and pasted hashes.
    var win = typeof window !== "undefined" ? window : root;
    if (win && typeof win.addEventListener === "function") {
      win.addEventListener("hashchange", function () {
        var id = normalizeHash(locationObj.hash);
        if (id && id !== getActiveTabId(scope)) {
          activateTab(id, { doc: scope, updateHash: false });
        }
      });
    }
    return initial;
  }

  function populateFooter(doc) {
    var scope = doc || (typeof document !== "undefined" ? document : null);
    if (!scope || typeof scope.getElementById !== "function") {
      return;
    }
    // NIS-009 + NIS-001b: footer text comes from the shared strings module so
    // the static fallback in index.html and the runtime text never drift.
    // Render with textContent only (NFR-6).
    try {
      var strings = NIS2.strings;
      if (strings) {
        var disclaimer = scope.getElementById("disclaimer");
        if (disclaimer && strings.DISCLAIMER) {
          disclaimer.textContent = strings.DISCLAIMER;
        }
        var attribution = scope.getElementById("attribution");
        if (attribution && strings.ENISA_ATTRIBUTION) {
          attribution.textContent = strings.ENISA_ATTRIBUTION;
        }
        var independence = scope.getElementById("independence-notice");
        if (independence && strings.INDEPENDENCE_NOTICE) {
          independence.textContent = strings.INDEPENDENCE_NOTICE;
        }
      }
    } catch (err) {
      // Static fallback text in index.html stays visible; never throw.
    }
  }

  function initMetadata(doc) {
    var scope = doc || (typeof document !== "undefined" ? document : null);
    if (!scope || typeof scope.getElementById !== "function") {
      return null;
    }
    if (!NIS2.metadata || typeof NIS2.metadata.render !== "function") {
      return null;
    }
    var host = scope.getElementById("metadata-root");
    if (!host) {
      return null;
    }
    var bank = root.NIS2_ASSESSMENT || null;
    var metadata =
      typeof NIS2.metadata.defaultMetadata === "function"
        ? NIS2.metadata.defaultMetadata(bank)
        : { organization: "", entityClassification: "essential", targetBaseline: 3.0 };
    try {
      NIS2.metadata.render(host, { bank: bank, metadata: metadata });
    } catch (err) {
      return null;
    }
    return metadata;
  }

  function currentTargetValue(metadata, bank) {
    if (metadata && typeof metadata.targetBaseline === "number" && isFinite(metadata.targetBaseline)) {
      return metadata.targetBaseline;
    }
    if (NIS2.metadata && typeof NIS2.metadata.effectiveTarget === "function") {
      try {
        return NIS2.metadata.effectiveTarget(metadata, bank);
      } catch (err) {
        return 3.0;
      }
    }
    return 3.0;
  }

  // NIS-021: render the 13-axis radar chart (FR-S3) into #overview-root.
  // Uses the shared responses + metadata so Tab 2 stays live as Tab 1
  // changes. Safe to call repeatedly; re-renders from scratch. Returns the
  // radar record, or null when the host, bank or renderer is missing.
  // NIS-022: also appends the score table + ranked gap list (FR-S2) after
  // the radar via NIS2.overview (no-op when the module is missing).
  function initOverview(doc, options) {
    var opts = options || {};
    var scope = doc || (typeof document !== "undefined" ? document : null);
    if (!scope || typeof scope.getElementById !== "function") {
      return null;
    }
    if (!NIS2.radar || typeof NIS2.radar.render !== "function") {
      return null;
    }
    var host = scope.getElementById("overview-root");
    if (!host) {
      return null;
    }
    var bank = opts.bank || root.NIS2_ASSESSMENT || null;
    var responses = opts.responses || NIS2.app.currentResponses || {};
    var metadata = opts.metadata || NIS2.app.currentMetadata || null;
    try {
      var record = NIS2.radar.render(host, {
        bank: bank,
        responses: responses,
        target: currentTargetValue(metadata, bank),
        doc: scope
      });
      try {
        if (NIS2.overview && typeof NIS2.overview.render === "function") {
          NIS2.overview.render(host, {
            bank: bank,
            responses: responses,
            target: currentTargetValue(metadata, bank),
            doc: scope
          });
        }
      } catch (errOverview) {
        // Radar is the critical path; overview must never break it.
      }
      return record;
    } catch (err) {
      return null;
    }
  }

  // NIS-021 live update: push the shared responses/target into the existing
  // chart without rebuilding the canvas (focus and tab state preserved).
  // Returns the new model, or null when the overview was never rendered.
  // NIS-022: also refreshes the score table + gap list in place (the radar
  // canvas element is preserved).
  function refreshOverview(doc, options) {
    var opts = options || {};
    var scope = doc || (typeof document !== "undefined" ? document : null);
    if (!scope || typeof scope.getElementById !== "function") {
      return null;
    }
    if (!NIS2.radar || typeof NIS2.radar.refresh !== "function") {
      return null;
    }
    var host = scope.getElementById("overview-root");
    if (!host) {
      return null;
    }
    var bank = opts.bank || root.NIS2_ASSESSMENT || null;
    var responses = opts.responses || NIS2.app.currentResponses || {};
    var metadata = opts.metadata || NIS2.app.currentMetadata || null;
    try {
      var model = NIS2.radar.refresh(host, bank, responses, currentTargetValue(metadata, bank));
      try {
        if (NIS2.overview && typeof NIS2.overview.refresh === "function") {
          NIS2.overview.refresh(host, bank, responses, currentTargetValue(metadata, bank), { doc: scope });
        }
      } catch (errOverview) {
        // Ignore overview errors; radar model below still reflects the state.
      }
      return model;
    } catch (err) {
      return null;
    }
  }

  function init() {
    if (typeof document === "undefined") {
      return;
    }
    populateFooter(document);
    initTabs(document, typeof location !== "undefined" ? location : { hash: "" });
    var bank = root.NIS2_ASSESSMENT || null;
    // Shared in-memory answers for Tabs 1-2 (persisted to localStorage from
    // NIS-030 onwards). One object reference keeps the radar live.
    if (!NIS2.app.currentResponses || typeof NIS2.app.currentResponses !== "object") {
      NIS2.app.currentResponses = {};
    }
    var responses = NIS2.app.currentResponses;
    // NIS-014: organisation metadata + entity classification/targets (FR-A3).
    // Rendered above the questions; classification changes update the target.
    var metadataHost = document.getElementById("metadata-root");
    var metadata = null;
    if (metadataHost && NIS2.metadata && typeof NIS2.metadata.render === "function") {
      var initial =
        typeof NIS2.metadata.defaultMetadata === "function"
          ? NIS2.metadata.defaultMetadata(bank)
          : { organization: "", entityClassification: "essential", targetBaseline: 3.0 };
      try {
        NIS2.metadata.render(hostSafe(metadataHost), {
          bank: bank,
          metadata: initial,
          onChange: function (next) {
            NIS2.app.currentMetadata = next;
            refreshOverview(document);
          }
        });
        metadata = initial;
      } catch (err) {
        metadata = initMetadata(document);
      }
    } else {
      metadata = initMetadata(document);
    }
    if (metadata) {
      NIS2.app.currentMetadata = metadata;
    }
    // Tab content renderers (NIS-013+) enhance these roots when present.
    if (NIS2.assessmentUI && typeof NIS2.assessmentUI.render === "function") {
      var host = document.getElementById("assessment-root");
      if (host && !host.hasChildNodes()) {
        try {
          NIS2.assessmentUI.render(host, {
            bank: bank,
            responses: responses,
            doc: document,
            onAnswer: function () {
              refreshOverview(document);
            }
          });
        } catch (err2) {
          NIS2.assessmentUI.render(host);
        }
      }
    }
    // NIS-021 FR-S3: 13-axis radar (current vs target) in Tab 2.
    initOverview(document, { bank: bank, responses: responses, metadata: NIS2.app.currentMetadata });
  }

  function hostSafe(node) {
    return node;
  }

  NIS2.app = {
    TAB_IDS: TAB_IDS,
    isValidTabId: isValidTabId,
    normalizeHash: normalizeHash,
    nextTabId: nextTabId,
    getActiveTabId: getActiveTabId,
    getTabElements: getTabElements,
    activateTab: activateTab,
    onTabKeyDown: onTabKeyDown,
    tabIdFromEventTarget: tabIdFromEventTarget,
    wireTabs: wireTabs,
    initTabs: initTabs,
    populateFooter: populateFooter,
    initMetadata: initMetadata,
    currentTargetValue: currentTargetValue,
    initOverview: initOverview,
    refreshOverview: refreshOverview,
    currentMetadata: null,
    currentResponses: null,
    init: init
  };

  if (typeof document !== "undefined") {
    document.addEventListener("DOMContentLoaded", init);
  }
})(typeof window !== "undefined" ? window : globalThis);

if (typeof module !== "undefined") {
  module.exports = typeof window !== "undefined" ? window.NIS2 : globalThis.NIS2;
}
