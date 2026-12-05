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

  // NIS-033 FR-I3: baseline overlay. The baseline is a second maturity
  // report kept in memory only (never autosaved); it overlays the previous
  // polygon on the radar and adds per-domain deltas (current minus
  // baseline). Returns the baseline responses object or null.
  function getBaselineResponses() {
    try {
      if (NIS2.app.currentBaseline && NIS2.app.currentBaseline.responses &&
          typeof NIS2.app.currentBaseline.responses === "object") {
        return NIS2.app.currentBaseline.responses;
      }
    } catch (err) {
      return null;
    }
    return null;
  }

  function setBaseline(baselineState) {
    if (!baselineState || typeof baselineState !== "object" ||
        !baselineState.responses || typeof baselineState.responses !== "object") {
      return false;
    }
    NIS2.app.currentBaseline = {
      metadata: baselineState.metadata || null,
      responses: baselineState.responses,
      exportedAt: baselineState.exportedAt || null,
      sourceName: baselineState.sourceName || "report"
    };
    return true;
  }

  function clearBaseline() {
    NIS2.app.currentBaseline = null;
    return true;
  }

  // NIS-021: render the 13-axis radar chart (FR-S3) into #overview-root.
  // Uses the shared responses + metadata so Tab 2 stays live as Tab 1
  // changes. Safe to call repeatedly; re-renders from scratch. Returns the
  // radar record, or null when the host, bank or renderer is missing.
  // NIS-022: also appends the score table + ranked gap list (FR-S2) after
  // the radar via NIS2.overview (no-op when the module is missing).
  // NIS-033: overlays the in-memory baseline polygon + per-domain deltas
  // (FR-I3) when a baseline was imported; pass options.baselineResponses
  // to override the stored baseline for one render.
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
    var baselineResponses = Object.prototype.hasOwnProperty.call(opts, "baselineResponses")
      ? opts.baselineResponses
      : getBaselineResponses();
    try {
      var record = NIS2.radar.render(host, {
        bank: bank,
        responses: responses,
        target: currentTargetValue(metadata, bank),
        baselineResponses: baselineResponses,
        doc: scope
      });
      try {
        if (NIS2.overview && typeof NIS2.overview.render === "function") {
          NIS2.overview.render(host, {
            bank: bank,
            responses: responses,
            target: currentTargetValue(metadata, bank),
            baselineResponses: baselineResponses,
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
  // canvas element is preserved). NIS-033: also refreshes the baseline
  // overlay + deltas; pass options.baselineResponses to override the stored
  // baseline for one refresh (undefined falls back to the stored baseline).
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
    var baselineResponses = Object.prototype.hasOwnProperty.call(opts, "baselineResponses")
      ? opts.baselineResponses
      : getBaselineResponses();
    try {
      var model = NIS2.radar.refresh(host, bank, responses, currentTargetValue(metadata, bank), {
        baselineResponses: baselineResponses
      });
      try {
        if (NIS2.overview && typeof NIS2.overview.refresh === "function") {
          NIS2.overview.refresh(host, bank, responses, currentTargetValue(metadata, bank), {
            doc: scope,
            baselineResponses: baselineResponses
          });
        }
      } catch (errOverview) {
        // Ignore overview errors; radar model below still reflects the state.
      }
      return model;
    } catch (err) {
      return null;
    }
  }

  // NIS-030 FR-A4: persist the live answers + metadata to localStorage.
  // Never throws; a missing or full store simply means no persistence.
  function persistNow(bank, controls) {
    try {
      if (NIS2.state && typeof NIS2.state.save === "function") {
        NIS2.state.save(
          { metadata: NIS2.app.currentMetadata, responses: NIS2.app.currentResponses },
          null,
          bank
        );
      }
    } catch (err) {
      // Ignore: the survey stays usable without persistence.
    }
    try {
      if (controls && typeof controls.refresh === "function") {
        controls.refresh();
      }
    } catch (err2) {
      // Status line is best-effort only.
    }
  }

  function renderMetadataInto(doc, bank, metadata, onChange) {
    var metadataHost = doc.getElementById("metadata-root");
    if (!metadataHost || !NIS2.metadata || typeof NIS2.metadata.render !== "function") {
      return initMetadata(doc);
    }
    try {
      NIS2.metadata.render(hostSafe(metadataHost), {
        bank: bank,
        metadata: metadata,
        onChange: onChange
      });
      return metadata;
    } catch (err) {
      return initMetadata(doc);
    }
  }

  function renderQuestionsInto(doc, bank, responses, onAnswer) {
    if (!NIS2.assessmentUI || typeof NIS2.assessmentUI.render !== "function") {
      return;
    }
    var host = doc.getElementById("assessment-root");
    if (!host) {
      return;
    }
    try {
      NIS2.assessmentUI.render(host, {
        bank: bank,
        responses: responses,
        doc: doc,
        onAnswer: onAnswer
      });
    } catch (err) {
      try {
        NIS2.assessmentUI.render(host);
      } catch (err2) {
        // Leave the host as-is; questions are not critical to boot.
      }
    }
  }

  // NIS-030 FR-A4: render the autosave status + "New / Clear" button.
  // Returns the controls record (or null) so persistNow() can refresh it.
  function initStateControls(doc, bank) {
    if (!NIS2.state || typeof NIS2.state.renderStateControls !== "function") {
      return null;
    }
    var host = null;
    try {
      host = doc.getElementById("state-controls");
    } catch (err) {
      host = null;
    }
    if (!host) {
      // Older markup without the dedicated host: insert one above the
      // metadata form so the controls are still reachable.
      try {
        var fallback = doc.getElementById("metadata-root");
        host = doc.createElement("div");
        host.setAttribute("id", "state-controls");
        if (fallback && fallback.parentNode && typeof fallback.parentNode.insertBefore === "function") {
          fallback.parentNode.insertBefore(host, fallback);
        } else if (doc.getElementById("assessment")) {
          doc.getElementById("assessment").appendChild(host);
        } else {
          return null;
        }
      } catch (err2) {
        return null;
      }
    }
    try {
      return NIS2.state.renderStateControls(host, {
        doc: doc,
        bank: bank,
        onClear: function () {
          resetAssessment(doc, bank);
        }
      });
    } catch (err3) {
      return null;
    }
  }

  // NIS-031 FR-I1: render the "Export JSON" button (SPEC 3.2).
  // Builds the interchange document from the live answers and downloads
  // nis2-assessment-<org>-<date>.json via the Blob API (works from file://).
  // Returns the controls record (or null) so tests can assert the wiring.
  function initExportControls(doc, bank) {
    if (!NIS2.state || typeof NIS2.state.renderExportControls !== "function") {
      return null;
    }
    var host = null;
    try {
      host = doc.getElementById("export-controls");
    } catch (err) {
      host = null;
    }
    if (!host) {
      // Older markup without the dedicated host: insert one after the
      // New/Clear controls so export stays reachable in Tab 1.
      try {
        var fallback = doc.getElementById("state-controls") || doc.getElementById("metadata-root");
        host = doc.createElement("div");
        host.setAttribute("id", "export-controls");
        if (fallback && fallback.parentNode && typeof fallback.parentNode.insertBefore === "function") {
          if (typeof fallback.nextSibling !== "undefined") {
            fallback.parentNode.insertBefore(host, fallback.nextSibling);
          } else {
            fallback.parentNode.appendChild(host);
          }
        } else if (doc.getElementById("assessment")) {
          doc.getElementById("assessment").appendChild(host);
        } else {
          return null;
        }
      } catch (err2) {
        return null;
      }
    }
    try {
      return NIS2.state.renderExportControls(host, {
        doc: doc,
        getBank: function () {
          return bank || root.NIS2_ASSESSMENT || null;
        },
        getState: function () {
          return { metadata: NIS2.app.currentMetadata, responses: NIS2.app.currentResponses };
        }
      });
    } catch (err3) {
      return null;
    }
  }

  // NIS-030 "New / Clear": empty the in-memory answers + metadata, drop the
  // stored payload, and re-render Tab 1 + Tab 2 from the fresh defaults.
  // NIS-032 FR-I2: render the "Import JSON" controls (SPEC 3.2).
  // Non-destructive: the live answers change only when a valid file is
  // applied via applyImportedState. Returns the controls record (or null).
  function initImportControls(doc, bank) {
    if (!NIS2.state || typeof NIS2.state.renderImportControls !== "function") {
      return null;
    }
    var host = null;
    try {
      host = doc.getElementById("import-controls");
    } catch (err) {
      host = null;
    }
    if (!host) {
      // Older markup without the dedicated host: insert one after the
      // export controls so import stays reachable in Tab 1.
      try {
        var fallback = doc.getElementById("export-controls") || doc.getElementById("state-controls");
        host = doc.createElement("div");
        host.setAttribute("id", "import-controls");
        if (fallback && fallback.parentNode && typeof fallback.parentNode.insertBefore === "function") {
          if (typeof fallback.nextSibling !== "undefined") {
            fallback.parentNode.insertBefore(host, fallback.nextSibling);
          } else {
            fallback.parentNode.appendChild(host);
          }
        } else if (doc.getElementById("assessment")) {
          doc.getElementById("assessment").appendChild(host);
        } else {
          return null;
        }
      } catch (err2) {
        return null;
      }
    }
    try {
      return NIS2.state.renderImportControls(host, {
        doc: doc,
        getBank: function () {
          return bank || root.NIS2_ASSESSMENT || null;
        },
        onImport: function (importedState) {
          applyImportedState(doc, bank, importedState);
        }
      });
    } catch (err3) {
      return null;
    }
  }

  // NIS-032 FR-I2: replace the live answers + metadata with an already
  // validated import. Called only for valid files, so the current state is
  // untouched on any error. Re-renders Tab 1 + Tab 2 and persists.
  function applyImportedState(doc, bank, importedState) {
    if (!importedState || typeof importedState !== "object") {
      return false;
    }
    var responses = NIS2.app.currentResponses;
    if (!responses || typeof responses !== "object") {
      NIS2.app.currentResponses = {};
      responses = NIS2.app.currentResponses;
    }
    for (var key in responses) {
      if (Object.prototype.hasOwnProperty.call(responses, key)) {
        delete responses[key];
      }
    }
    var incoming = importedState.responses && typeof importedState.responses === "object"
      ? importedState.responses
      : {};
    for (var id in incoming) {
      if (Object.prototype.hasOwnProperty.call(incoming, id)) {
        var entry = incoming[id] || {};
        responses[id] = {
          score: entry.score !== undefined ? entry.score : null,
          notes: typeof entry.notes === "string" ? entry.notes : "",
          na: entry.na === true,
          naJustification: typeof entry.naJustification === "string" ? entry.naJustification : ""
        };
      }
    }
    var meta = importedState.metadata;
    if (!NIS2.app.currentMetadata || typeof NIS2.app.currentMetadata !== "object") {
      NIS2.app.currentMetadata = { organization: "", entityClassification: "essential", targetBaseline: 3.0 };
    }
    if (meta && typeof meta === "object") {
      NIS2.app.currentMetadata.organization = typeof meta.organization === "string" ? meta.organization : "";
      NIS2.app.currentMetadata.entityClassification = meta.entityClassification;
      NIS2.app.currentMetadata.targetBaseline = meta.targetBaseline;
    }
    persistNow(bank, NIS2.app.stateControls || null);
    renderMetadataInto(doc, bank, NIS2.app.currentMetadata, function (next) {
      NIS2.app.currentMetadata = next;
      persistNow(bank, NIS2.app.stateControls || null);
      refreshOverview(doc);
    });
    renderQuestionsInto(doc, bank, responses, function () {
      persistNow(bank, NIS2.app.stateControls || null);
      refreshOverview(doc);
    });
    refreshOverview(doc);
    try {
      if (NIS2.app.stateControls && typeof NIS2.app.stateControls.refresh === "function") {
        NIS2.app.stateControls.refresh();
      }
    } catch (err) {
      // Ignore.
    }
    return true;
  }

  function resetAssessment(doc, bank) {
    var responses = NIS2.app.currentResponses;
    if (responses && typeof responses === "object") {
      for (var key in responses) {
        if (Object.prototype.hasOwnProperty.call(responses, key)) {
          delete responses[key];
        }
      }
    } else {
      NIS2.app.currentResponses = {};
      responses = NIS2.app.currentResponses;
    }
    var fresh = null;
    try {
      fresh = NIS2.state.defaultState(bank);
    } catch (err) {
      fresh = null;
    }
    if (!fresh) {
      fresh = {
        metadata: { organization: "", entityClassification: "essential", targetBaseline: 3.0 },
        responses: {}
      };
    }
    if (!NIS2.app.currentMetadata || typeof NIS2.app.currentMetadata !== "object") {
      NIS2.app.currentMetadata = fresh.metadata;
    } else {
      NIS2.app.currentMetadata.organization = fresh.metadata.organization;
      NIS2.app.currentMetadata.entityClassification = fresh.metadata.entityClassification;
      NIS2.app.currentMetadata.targetBaseline = fresh.metadata.targetBaseline;
    }
    try {
      NIS2.state.clear(null);
    } catch (err2) {
      // Storage already cleared by the button handler; ignore.
    }
    renderMetadataInto(doc, bank, NIS2.app.currentMetadata, function (next) {
      NIS2.app.currentMetadata = next;
      persistNow(bank, NIS2.app.stateControls || null);
      refreshOverview(doc);
    });
    renderQuestionsInto(doc, bank, responses, function () {
      persistNow(bank, NIS2.app.stateControls || null);
      refreshOverview(doc);
    });
    refreshOverview(doc);
    try {
      if (NIS2.app.stateControls && typeof NIS2.app.stateControls.refresh === "function") {
        NIS2.app.stateControls.refresh();
      }
    } catch (err3) {
      // Ignore.
    }
  }

  // NIS-033 FR-I3: render the "Import baseline" controls in Tab 2.
  // The baseline overlays the previous polygon on the radar and adds
  // per-domain deltas (current minus baseline). The live answers are never
  // touched: a valid baseline is stored in memory via setBaseline() and the
  // overview is refreshed; clearing drops it. Returns the controls record.
  function initBaselineControls(doc, bank) {
    if (!NIS2.state || typeof NIS2.state.renderBaselineControls !== "function") {
      return null;
    }
    var host = null;
    try {
      host = doc.getElementById("baseline-controls");
    } catch (err) {
      host = null;
    }
    if (!host) {
      try {
        var overviewHost = doc.getElementById("overview-root");
        host = doc.createElement("div");
        host.setAttribute("id", "baseline-controls");
        if (overviewHost && overviewHost.parentNode && typeof overviewHost.parentNode.insertBefore === "function") {
          overviewHost.parentNode.insertBefore(host, overviewHost);
        } else if (doc.getElementById("overview")) {
          doc.getElementById("overview").appendChild(host);
        } else {
          return null;
        }
      } catch (err2) {
        return null;
      }
    }
    try {
      return NIS2.state.renderBaselineControls(host, {
        doc: doc,
        getBank: function () {
          return bank || root.NIS2_ASSESSMENT || null;
        },
        onBaseline: function (baselineState) {
          setBaseline(baselineState);
          refreshOverview(doc);
        },
        onClear: function () {
          clearBaseline();
          refreshOverview(doc);
        }
      });
    } catch (err3) {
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
    // NIS-030 FR-A4: restore the autosaved state so a reload keeps answers.
    var restored = null;
    try {
      if (NIS2.state && typeof NIS2.state.load === "function") {
        restored = NIS2.state.load(null, bank);
      }
    } catch (err) {
      restored = null;
    }
    if (restored && typeof restored === "object") {
      if (restored.responses && typeof restored.responses === "object") {
        for (var key in restored.responses) {
          if (Object.prototype.hasOwnProperty.call(restored.responses, key)) {
            responses[key] = restored.responses[key];
          }
        }
      }
    }
    // NIS-014: organisation metadata + entity classification/targets (FR-A3).
    // Rendered above the questions; classification changes update the target.
    var initial = null;
    if (restored && restored.metadata && typeof restored.metadata === "object") {
      initial = restored.metadata;
    } else if (NIS2.metadata && typeof NIS2.metadata.defaultMetadata === "function") {
      try {
        initial = NIS2.metadata.defaultMetadata(bank);
      } catch (err2) {
        initial = null;
      }
    }
    if (!initial) {
      initial = { organization: "", entityClassification: "essential", targetBaseline: 3.0 };
    }
    var metadata = renderMetadataInto(document, bank, initial, function (next) {
      NIS2.app.currentMetadata = next;
      persistNow(bank, NIS2.app.stateControls || null);
      refreshOverview(document);
    });
    if (metadata) {
      NIS2.app.currentMetadata = metadata;
    }
    // Tab content renderers (NIS-013+) enhance these roots when present.
    renderQuestionsInto(document, bank, responses, function () {
      persistNow(bank, NIS2.app.stateControls || null);
      refreshOverview(document);
    });
    // NIS-030 FR-A4: autosave status + "New / Clear" (asks for confirmation).
    NIS2.app.stateControls = initStateControls(document, bank);
    // NIS-031 FR-I1: Export JSON per SPEC 3.2.
    NIS2.app.exportControls = initExportControls(document, bank);
    // NIS-032 FR-I2: Import JSON with validation (non-destructive).
    NIS2.app.importControls = initImportControls(document, bank);
    // NIS-033 FR-I3: baseline import + overlay in Tab 2.
    NIS2.app.baselineControls = initBaselineControls(document, bank);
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
    persistNow: persistNow,
    initStateControls: initStateControls,
    initExportControls: initExportControls,
    initImportControls: initImportControls,
    initBaselineControls: initBaselineControls,
    getBaselineResponses: getBaselineResponses,
    setBaseline: setBaseline,
    clearBaseline: clearBaseline,
    applyImportedState: applyImportedState,
    resetAssessment: resetAssessment,
    currentMetadata: null,
    currentResponses: null,
    currentBaseline: null,
    stateControls: null,
    exportControls: null,
    importControls: null,
    baselineControls: null,
    init: init
  };

  if (typeof document !== "undefined") {
    document.addEventListener("DOMContentLoaded", init);
  }
})(typeof window !== "undefined" ? window : globalThis);

if (typeof module !== "undefined") {
  module.exports = typeof window !== "undefined" ? window.NIS2 : globalThis.NIS2;
}
