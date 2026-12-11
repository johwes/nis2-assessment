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
  // NIS-034 FR-I4: share links append `?s=<payload>` (`#overview?s=...`,
  // `#s=...`). The tab is the part before `?`, `&` or `;` so share links
  // still resolve to a tab (bare `#s=...` resolves to null and the caller
  // falls back to Assessment).
  function normalizeHash(hash) {
    if (hash === null || hash === undefined) {
      return null;
    }
    var text = String(hash).replace(/^\s+|\s+$/g, "");
    if (text.charAt(0) === "#") {
      text = text.slice(1);
    }
    var cut = text.search(/[?&;]/);
    if (cut !== -1) {
      text = text.slice(0, cut);
    }
    if (text.charAt(0) === "/") {
      text = text.slice(1);
    }
    text = text.replace(/^\s+|\s+$/g, "").toLowerCase();
    return isValidTabId(text) ? text : null;
  }

  // NIS-034 FR-I4: read the share payload from a hash without lowercasing
  // it (base64url is case-sensitive). Returns the payload string or null.
  function sharePayloadFromHash(hash) {
    try {
      if (NIS2.state && typeof NIS2.state.parseShareHash === "function") {
        var parsed = NIS2.state.parseShareHash(hash);
        if (parsed && typeof parsed.payload === "string" && parsed.payload) {
          return parsed.payload;
        }
        return null;
      }
    } catch (err) {
      return null;
    }
    if (hash === null || hash === undefined) {
      return null;
    }
    try {
      var text = String(hash).replace(/^\s+|\s+$/g, "");
      if (text.charAt(0) === "#") {
        text = text.slice(1);
      }
      if (text.charAt(0) === "/") {
        text = text.slice(1);
      }
      var match = /(?:^|[?&;])s=([^&#;]*)/.exec(text);
      if (match && match[1]) {
        return match[1];
      }
    } catch (err2) {
      return null;
    }
    return null;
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
      // NIS-034 FR-I4: keep a read-only share payload across tab switches
      // so the copied link stays shareable from any tab.
      var sharePayload = sharePayloadFromHash(loc.hash);
      var nextHash = "#" + panelId;
      if (sharePayload) {
        try {
          if (NIS2.state && typeof NIS2.state.buildShareHash === "function") {
            nextHash = NIS2.state.buildShareHash(sharePayload, panelId);
          } else {
            nextHash = "#" + panelId + "?s=" + sharePayload;
          }
        } catch (errShare) {
          nextHash = "#" + panelId;
        }
      }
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
        var applicability = scope.getElementById("applicability");
        if (applicability && strings.APPLICABILITY_STATEMENT) {
          applicability.textContent = strings.APPLICABILITY_STATEMENT;
        }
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

  // --- NIS-091 Merged vs Single Instance views (prototype spec sections 6-8)
  // Shared view state for Tab 2 / Tab 3: profileView carries the selection
  // (Tab 1 #profile-controls), mergeStrategy carries weakest-link / mean.
  // getActiveView() resolves responses + scope without throwing; when no
  // team instances exist the live flat answers are the Full view (legacy
  // path, so the sample/E2E flows are unchanged).
  function currentViewInstances() {
    try {
      if (NIS2.app.profileView && Array.isArray(NIS2.app.profileView.instances) && NIS2.app.profileView.instances.length > 0) {
        return NIS2.app.profileView.instances;
      }
    } catch (err) {
      // Fall through to app.profileInstances below.
    }
    if (Array.isArray(NIS2.app.profileInstances) && NIS2.app.profileInstances.length > 0) {
      return NIS2.app.profileInstances;
    }
    return [];
  }

  function currentMergeStrategy() {
    return NIS2.app.mergeStrategy === "mean" ? "mean" : "weakest-link";
  }

  function getActiveView(bank) {
    var fallback = NIS2.app.currentResponses || {};
    var instances = currentViewInstances();
    var view = { mode: "full", responses: fallback, unknownIds: [], divergences: {}, inScopeQuestionIds: null, instanceCount: 0, instanceLabel: "Full assessment", strategy: currentMergeStrategy() };
    try {
      if (NIS2.profiles && typeof NIS2.profiles.resolveView === "function") {
        var pv = NIS2.app.profileView || {};
        view = NIS2.profiles.resolveView(bank, {
          instances: instances,
          mergeStrategy: currentMergeStrategy(),
          activeProfileId: pv.activeProfileId || "merged",
          activeInstanceId: pv.activeInstanceId || null,
          activeTags: pv.activeTags || [],
          fallbackResponses: fallback
        });
      }
    } catch (err) {
      // Legacy flat view above stays.
    }
    return view;
  }

  function isScopedView(view) {
    if (!view || typeof view !== "object") {
      return false;
    }
    if (Array.isArray(currentViewInstances()) && currentViewInstances().length > 0) {
      return true;
    }
    if (view.mode && view.mode !== "full") {
      return true;
    }
    return false;
  }

  function viewScopeText(view) {
    try {
      if (NIS2.profiles && typeof NIS2.profiles.scopeBannerText === "function") {
        return NIS2.profiles.scopeBannerText(view, { mergeStrategy: currentMergeStrategy() });
      }
    } catch (err) {
      // Fall through to the local fallback below.
    }
    return "Viewing: Full assessment · Merge strategy: " + currentMergeStrategy();
  }

  // Apply a Tab 2 / Tab 3 view-switcher change to the shared profileView,
  // then re-render Tab 1 filter, Tab 2 and Tab 3 together. Never throws.
  function applyViewChange(change) {
    try {
      if (!NIS2.app.profileView || typeof NIS2.app.profileView !== "object") {
        NIS2.app.profileView = { activeProfileId: "merged", activeInstanceId: null, activeTags: [], instances: [] };
      }
      var view = NIS2.app.profileView;
      if (change && Object.prototype.hasOwnProperty.call(change, "mergeStrategy")) {
        NIS2.app.mergeStrategy = change.mergeStrategy === "mean" ? "mean" : "weakest-link";
        syncMergedFromInstances();
        persistNow(root.NIS2_ASSESSMENT || null, NIS2.app.stateControls || null);
      }
      if (change && Object.prototype.hasOwnProperty.call(change, "activeProfileId")) {
        view.activeProfileId = change.activeProfileId;
        view.activeInstanceId = null;
      }
      if (change && Object.prototype.hasOwnProperty.call(change, "activeInstanceId")) {
        view.activeInstanceId = change.activeInstanceId;
        if (change.activeProfileId === null || change.activeProfileId === undefined) {
          view.activeProfileId = null;
        }
      }
      var doc = typeof document !== "undefined" ? document : null;
      var bank = null;
      try {
        bank = root.NIS2_ASSESSMENT || null;
      } catch (errBank) {
        bank = null;
      }
      if (doc && bank) {
        try {
          if (typeof refreshOverview === "function") {
            refreshOverview(doc);
          }
        } catch (errO) {
          // Ignore.
        }
        try {
          if (typeof refreshRedhatTab === "function") {
            refreshRedhatTab(doc);
          }
        } catch (errR) {
          // Ignore.
        }
        try {
          renderViewControls(doc, bank);
        } catch (errV) {
          // Ignore.
        }
      }
    } catch (err) {
      // View switching is best-effort; Tab 1 answers are never touched.
    }
  }

  // Render the Tab 2 (#view-controls) and Tab 3 (#redhat-view-controls)
  // switchers. Native selects (keyboard-operable, NFR-3); textContent only.
  function renderViewControls(doc, bank) {
    var scope = doc || (typeof document !== "undefined" ? document : null);
    if (!scope || typeof scope.getElementById !== "function") {
      return null;
    }
    var result = {};
    try {
      var profiles = [];
      if (NIS2.profiles && typeof NIS2.profiles.getProfiles === "function") {
        profiles = NIS2.profiles.getProfiles(bank || root.NIS2_ASSESSMENT || null) || [];
      }
      var pv = NIS2.app.profileView || { activeProfileId: "merged", activeInstanceId: null, activeTags: [] };
      var hosts = [
        { id: "view-controls", key: "tab2" },
        { id: "redhat-view-controls", key: "tab3" }
      ];
      for (var h = 0; h < hosts.length; h++) {
        var host = null;
        try {
          host = scope.getElementById(hosts[h].id);
        } catch (errHost) {
          host = null;
        }
        if (!host) {
          continue;
        }
        try {
          if (NIS2.overview && typeof NIS2.overview.renderViewControls === "function") {
            result[hosts[h].key] = NIS2.overview.renderViewControls(host, {
              doc: scope,
              instances: currentViewInstances(),
              profiles: profiles,
              activeProfileId: pv.activeProfileId || "merged",
              activeInstanceId: pv.activeInstanceId || null,
              mergeStrategy: currentMergeStrategy(),
              onChange: applyViewChange
            });
          }
        } catch (errRender) {
          // One host failing must not block the other.
        }
      }
    } catch (err) {
      return null;
    }
    return result;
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
  // NIS-091: Tab 2 follows the active Merged / Single Instance view with its
  // mergeStrategy; profile-scoped views render dynamic in-scope axes (bar
  // fallback for <3 chapters), divergence badges and the follow-up panel
  // plus the mandatory scope banner.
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
    var metadata = opts.metadata || NIS2.app.currentMetadata || null;
    var baselineResponses = Object.prototype.hasOwnProperty.call(opts, "baselineResponses")
      ? opts.baselineResponses
      : getBaselineResponses();
    var view = null;
    var responses = opts.responses || NIS2.app.currentResponses || {};
    var profileQuestionIds = null;
    var scopeText = null;
    var divergences = null;
    var unknownIds = null;
    try {
      view = getActiveView(bank);
      if (isScopedView(view) || currentViewInstances().length > 0) {
        responses = view.responses || responses;
        profileQuestionIds = view.inScopeQuestionIds || null;
        scopeText = viewScopeText(view);
        divergences = view.divergences || null;
        unknownIds = view.unknownIds || [];
      }
    } catch (errView) {
      // Legacy flat path above stays.
    }
    if (Object.prototype.hasOwnProperty.call(opts, "responses")) {
      responses = opts.responses;
    }
    try {
      var record = NIS2.radar.render(host, {
        bank: bank,
        responses: responses,
        target: currentTargetValue(metadata, bank),
        baselineResponses: baselineResponses,
        profileQuestionIds: profileQuestionIds,
        doc: scope
      });
      try {
        if (NIS2.overview && typeof NIS2.overview.render === "function") {
          NIS2.overview.render(host, {
            bank: bank,
            responses: responses,
            target: currentTargetValue(metadata, bank),
            baselineResponses: baselineResponses,
            scopeText: scopeText,
            divergences: divergences,
            unknownIds: unknownIds === null ? undefined : unknownIds,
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
  // NIS-091: refreshes the active Merged / Single Instance view (scope-aware
  // axes, divergence badges, follow-up panel, scope banner).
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
    var metadata = opts.metadata || NIS2.app.currentMetadata || null;
    var baselineResponses = Object.prototype.hasOwnProperty.call(opts, "baselineResponses")
      ? opts.baselineResponses
      : getBaselineResponses();
    var view = null;
    var responses = opts.responses || NIS2.app.currentResponses || {};
    var profileQuestionIds = null;
    var scopeText = null;
    var divergences = null;
    var unknownIds = null;
    try {
      view = getActiveView(bank);
      if (isScopedView(view) || currentViewInstances().length > 0) {
        if (!Object.prototype.hasOwnProperty.call(opts, "responses")) {
          responses = view.responses || responses;
        }
        profileQuestionIds = view.inScopeQuestionIds || null;
        scopeText = viewScopeText(view);
        divergences = view.divergences || null;
        unknownIds = view.unknownIds || [];
      }
    } catch (errView) {
      // Legacy flat path above stays.
    }
    try {
      var model = NIS2.radar.refresh(host, bank, responses, currentTargetValue(metadata, bank), {
        baselineResponses: baselineResponses,
        profileQuestionIds: profileQuestionIds
      });
      try {
        if (NIS2.overview && typeof NIS2.overview.refresh === "function") {
          NIS2.overview.refresh(host, bank, responses, currentTargetValue(metadata, bank), {
            doc: scope,
            baselineResponses: baselineResponses,
            scopeText: scopeText,
            divergences: divergences,
            unknownIds: unknownIds === null ? undefined : unknownIds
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
  // NIS-034 FR-I4: a read-only share link never writes to storage so the
  // viewer's own saved progress survives opening someone else's link.
  function syncMergedFromInstances() {
    var instances = currentViewInstances();
    if (instances.length === 0) {
      return;
    }
    NIS2.app.profileInstances = instances;
    if (!NIS2.profiles || typeof NIS2.profiles.mergeInstances !== "function") {
      return;
    }
    try {
      var res = NIS2.profiles.mergeInstances(instances, currentMergeStrategy());
      var merged = res && res.merged ? res.merged : {};
      var target = NIS2.app.currentResponses;
      if (!target || typeof target !== "object") {
        target = {};
        NIS2.app.currentResponses = target;
      }
      var k;
      for (k in target) {
        if (Object.prototype.hasOwnProperty.call(target, k)) {
          delete target[k];
        }
      }
      for (k in merged) {
        if (Object.prototype.hasOwnProperty.call(merged, k)) {
          target[k] = merged[k];
        }
      }
    } catch (err) {
      // Leave currentResponses untouched if merge fails.
    }
  }

  function persistNow(bank, controls) {
    if (NIS2.app.isReadOnlyShare === true) {
      return;
    }
    try {
      if (NIS2.state && typeof NIS2.state.save === "function") {
        var payload = { metadata: NIS2.app.currentMetadata, responses: NIS2.app.currentResponses };
        var instances = currentViewInstances();
        if (instances.length > 0) {
          payload.profileInstances = instances;
          payload.mergeStrategy = currentMergeStrategy();
        }
        if (NIS2.app.currentTreatment) {
          payload.treatment = NIS2.app.currentTreatment;
        }
        NIS2.state.save(payload, null, bank);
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
    // NIS-043 FR-R1: keep Tab 3 live while it shows the current session.
    // An uploaded standalone report pins the view, so live edits must not
    // clobber it; refresh only when no upload override is active.
    try {
      if (!NIS2.app.redhatUpload && typeof NIS2.app.refreshRedhat === "function") {
        var refreshDoc = typeof document !== "undefined" ? document : null;
        if (refreshDoc) {
          NIS2.app.refreshRedhat(refreshDoc);
        }
      }
    } catch (errRedhat) {
      // Tab 3 refresh is best-effort; Tab 1 persistence already succeeded.
    }
  }

  // NIS-034 FR-I4: disable the Tab 1 editors for a read-only share copy.
  // Only #metadata-root and #assessment-root are locked; the New/Clear,
  // export, import and share controls stay enabled so the viewer can fork
  // or export the shared answers. Works without querySelector for the
  // node --test fake DOM. Returns true when at least one host was found.
  function setReadOnlyDisabled(doc, disabled) {
    var scope = doc || (typeof document !== "undefined" ? document : null);
    if (!scope || typeof scope.getElementById !== "function") {
      return false;
    }
    var found = false;
    var hosts = [];
    try {
      var metaHost = scope.getElementById("metadata-root");
      if (metaHost) {
        hosts.push(metaHost);
      }
      var assessHost = scope.getElementById("assessment-root");
      if (assessHost) {
        hosts.push(assessHost);
      }
    } catch (err) {
      return false;
    }
    if (hosts.length === 0) {
      return false;
    }
    found = true;
    for (var h = 0; h < hosts.length; h++) {
      var stack = [hosts[h]];
      while (stack.length > 0) {
        var node = stack.pop();
        if (!node) {
          continue;
        }
        var tag = "";
        try {
          tag = node.tagName ? String(node.tagName).toUpperCase() : "";
        } catch (errTag) {
          tag = "";
        }
        if (tag === "INPUT" || tag === "TEXTAREA" || tag === "BUTTON" || tag === "SELECT") {
          try {
            node.disabled = disabled ? true : false;
          } catch (errDis) {
            // Fake DOM without a disabled property: attribute carries it.
          }
          try {
            if (disabled) {
              node.setAttribute("disabled", "disabled");
            } else if (typeof node.removeAttribute === "function") {
              node.removeAttribute("disabled");
            }
          } catch (errAttr) {
            // Ignore when unsupported.
          }
        }
        var kids = null;
        try {
          kids = node.children || node.childNodes || [];
        } catch (errKids) {
          kids = [];
        }
        for (var i = 0; i < kids.length; i++) {
          stack.push(kids[i]);
        }
      }
    }
    return found;
  }

  // NIS-034 FR-I4: enter read-only mode after a share link loads. Shows the
  // banner in the share status line and locks the Tab 1 editors.
  function enterReadOnlyShare(doc, shareState, payload) {
    NIS2.app.isReadOnlyShare = true;
    NIS2.app.sharePayload = typeof payload === "string" ? payload : null;
    setReadOnlyDisabled(doc, true);
    try {
      var host = doc && typeof doc.getElementById === "function" ? doc.getElementById("share-controls") : null;
      var status = null;
      if (host && host.children) {
        var stack = [host];
        while (stack.length > 0) {
          var node = stack.pop();
          var id = "";
          try {
            id = node.getAttribute ? (node.getAttribute("id") || "") : "";
          } catch (errId) {
            id = "";
          }
          if (id === "nis2-share-status" && node.textContent !== undefined) {
            status = node;
            break;
          }
          var kids = node.children || [];
          for (var i = 0; i < kids.length; i++) {
            stack.push(kids[i]);
          }
        }
      }
      if (status && NIS2.state && typeof NIS2.state.shareReadOnlyBannerText === "function") {
        status.textContent = NIS2.state.shareReadOnlyBannerText();
      }
    } catch (err) {
      // Banner is best-effort; the flag above still enforces read-only.
    }
    return true;
  }

  function exitReadOnlyShare(doc) {
    var was = NIS2.app.isReadOnlyShare === true;
    NIS2.app.isReadOnlyShare = false;
    NIS2.app.sharePayload = null;
    setReadOnlyDisabled(doc, false);
    try {
      var loc = typeof location !== "undefined" ? location : null;
      if (loc && typeof loc.hash === "string" && sharePayloadFromHash(loc.hash)) {
        var tab = normalizeHash(loc.hash) || (NIS2.app && NIS2.app.currentTabId) || "assessment";
        if (!isValidTabId(tab)) {
          tab = "assessment";
        }
        loc.hash = "#" + tab;
      }
    } catch (err) {
      // URL cleanup is best-effort only.
    }
    return was;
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

  // NIS-090: team profile view filter for Tab 1 (#profile-controls).
  // Renders the profile/instance selector, "+ Add team instance", tag
  // checkboxes and the read-only Merged guard. Filtering is view-only:
  // switching never deletes stored answers. Merged/Full views render
  // read-only with the "Answer as…" prompt. Returns the controls record.
  function initProfileControls(doc, bank) {
    if (!NIS2.profiles || typeof NIS2.profiles.renderProfileControls !== "function") {
      return null;
    }
    var host = null;
    try {
      host = doc.getElementById("profile-controls");
    } catch (err) {
      host = null;
    }
    if (!host) {
      return null;
    }
    if (!NIS2.app.profileView || typeof NIS2.app.profileView !== "object") {
      NIS2.app.profileView = { activeProfileId: "merged", activeInstanceId: null, activeTags: [], instances: [] };
    }
    function currentVisibleIds() {
      var view = NIS2.app.profileView;
      try {
        if (view.activeInstanceId && NIS2.profiles) {
          for (var i = 0; i < (view.instances || []).length; i++) {
            var inst = view.instances[i];
            if (inst && inst.instanceId === view.activeInstanceId && inst.profileId) {
              return NIS2.profiles.questionsForProfile(bank, inst.profileId);
            }
          }
        }
        if (view.activeTags && view.activeTags.length > 0) {
          return NIS2.profiles.questionsForTags(bank, view.activeTags);
        }
        if (view.activeProfileId && view.activeProfileId !== "merged" && view.activeProfileId !== "all") {
          return NIS2.profiles.questionsForProfile(bank, view.activeProfileId);
        }
      } catch (errV) {
        // Fall through to full bank.
      }
      return null;
    }
    function findActiveInstance() {
      var view = NIS2.app.profileView;
      if (!view || !view.activeInstanceId || !Array.isArray(view.instances)) {
        return null;
      }
      for (var i = 0; i < view.instances.length; i++) {
        if (view.instances[i] && view.instances[i].instanceId === view.activeInstanceId) {
          return view.instances[i];
        }
      }
      return null;
    }
    function rerenderQuestions() {
      var view = NIS2.app.profileView;
      var activeInst = findActiveInstance();
      var targetResponses;
      if (activeInst) {
        if (!activeInst.responses || typeof activeInst.responses !== "object") {
          activeInst.responses = {};
        }
        targetResponses = activeInst.responses;
      } else {
        targetResponses = NIS2.app.currentResponses || {};
      }
      var readOnly = !view.activeInstanceId && (view.activeProfileId === "merged" || view.activeProfileId === "all" || !view.activeProfileId);
      try {
        NIS2.assessmentUI.render(doc.getElementById("assessment-root"), {
          bank: bank,
          responses: targetResponses,
          doc: doc,
          visibleQuestionIds: currentVisibleIds(),
          readOnly: readOnly,
          onAnswer: function () {
            if (activeInst) {
              syncMergedFromInstances();
            }
            persistNow(bank, NIS2.app.stateControls || null);
            refreshOverview(doc);
          }
        });
      } catch (errR) {
        // Leave questions as-is; controls already reflect the selection.
      }
    }
    function onProfileChange(change) {
      var view = NIS2.app.profileView;
      if (change && Object.prototype.hasOwnProperty.call(change, "activeProfileId")) {
        view.activeProfileId = change.activeProfileId;
        view.activeInstanceId = null;
      }
      if (change && Object.prototype.hasOwnProperty.call(change, "activeInstanceId")) {
        view.activeInstanceId = change.activeInstanceId;
      }
      if (change && change.tagToggled) {
        var tag = change.tagToggled.tag;
        var on = change.tagToggled.checked === true;
        var idx = view.activeTags.indexOf(tag);
        if (on && idx === -1) {
          view.activeTags.push(tag);
        } else if (!on && idx !== -1) {
          view.activeTags.splice(idx, 1);
        }
      }
      if (change && change.addInstance) {
        var profileId = change.addInstance.profileId || "app-devsecops";
        var rawName = (change.addInstance.name || "").replace(/^\s+|\s+$/g, "");
        var teamName = rawName || profileId;
        var slug = String(teamName).toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 40) || "team";
        var instanceId = profileId + "-" + slug;
        var suffix = 2;
        var ids = {};
        for (var i = 0; i < view.instances.length; i++) {
          ids[view.instances[i].instanceId] = true;
        }
        while (ids[instanceId]) {
          instanceId = profileId + "-" + slug + "-" + (suffix++);
        }
        view.instances.push({ instanceId: instanceId, profileId: profileId, name: teamName, responses: {} });
        view.activeInstanceId = instanceId;
        view.activeProfileId = null;
        NIS2.app.profileInstances = view.instances;
        persistNow(bank, NIS2.app.stateControls || null);
      }
      try {
        var fresh = NIS2.profiles.renderProfileControls(host, {
          doc: doc,
          bank: bank,
          instances: view.instances,
          activeProfileId: view.activeProfileId,
          activeInstanceId: view.activeInstanceId,
          activeTags: view.activeTags,
          onChange: onProfileChange
        });
        NIS2.app.profileControls = fresh;
      } catch (errRe) {
        // Keep the previous controls; view state already updated.
      }
      rerenderQuestions();
      // NIS-091: a Tab 1 profile/instance change re-scopes Tab 2 + Tab 3.
      try {
        refreshOverview(doc);
      } catch (errO) {
        // Ignore.
      }
      try {
        refreshRedhatTab(doc);
      } catch (errR) {
        // Ignore.
      }
      try {
        renderViewControls(doc, bank);
      } catch (errV) {
        // Ignore.
      }
    }
    try {
      return NIS2.profiles.renderProfileControls(host, {
        doc: doc,
        bank: bank,
        instances: NIS2.app.profileView.instances,
        activeProfileId: NIS2.app.profileView.activeProfileId,
        activeInstanceId: NIS2.app.profileView.activeInstanceId,
        activeTags: NIS2.app.profileView.activeTags,
        onChange: onProfileChange
      });
    } catch (err3) {
      return null;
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

  // NIS-070 FR-C1: render the "Load Sample Assessment" button.
  // Loads data/samples/sample-assessment.json (via the generated classic
  // script) into the live answers. Asks for confirmation when data would
  // be overwritten (state.js handles the confirm). Reuses
  // applyImportedState so Tab 1 + Tab 2 re-render and the sample persists.
  // Only touches #sample-controls; returns the controls record (or null).
  function initSampleControls(doc, bank) {
    if (!NIS2.state || typeof NIS2.state.renderSampleControls !== "function") {
      return null;
    }
    var host = null;
    try {
      host = doc.getElementById("sample-controls");
    } catch (err) {
      host = null;
    }
    if (!host) {
      try {
        var fallback = doc.getElementById("state-controls") || doc.getElementById("assessment-root");
        host = doc.createElement("div");
        host.setAttribute("id", "sample-controls");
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
      return NIS2.state.renderSampleControls(host, {
        doc: doc,
        getBank: function () {
          return bank || root.NIS2_ASSESSMENT || null;
        },
        getState: function () {
          return { metadata: NIS2.app.currentMetadata, responses: NIS2.app.currentResponses };
        },
        getSample: function () {
          return root.NIS2_SAMPLE_ASSESSMENT || null;
        },
        getSamples: function () {
          var list = [];
          if (root.NIS2_SAMPLE_ASSESSMENT) {
            list.push({
              id: "manufacturing",
              label: "Example Manufacturing AB (Mid-maturity)",
              getDocument: function () {
                return root.NIS2_SAMPLE_ASSESSMENT || null;
              }
            });
          }
          if (root.NIS2_SAMPLE_ACME_TELCO) {
            list.push({
              id: "acme-telco",
              label: "Acme Telco (Telecom / Community OSS)",
              getDocument: function () {
                return root.NIS2_SAMPLE_ACME_TELCO || null;
              }
            });
          }
          return list;
        },
        onSample: function (importedState) {
          applyImportedState(doc, bank, importedState);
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
          var out = { metadata: NIS2.app.currentMetadata, responses: NIS2.app.currentResponses };
          // NIS-090: include team buckets when an import brought them in, so
          // Export JSON produces the full bundle (all instances + merged).
          if (NIS2.app.profileInstances) {
            out.profileInstances = NIS2.app.profileInstances;
          }
          if (NIS2.app.mergeStrategy) {
            out.mergeStrategy = NIS2.app.mergeStrategy;
          }
          if (NIS2.app.profileView && Array.isArray(NIS2.app.profileView.instances) && NIS2.app.profileView.instances.length > 0) {
            out.profileInstances = NIS2.app.profileView.instances;
          }
          if (NIS2.app.currentTreatment) {
            out.treatment = NIS2.app.currentTreatment;
          }
          return out;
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
  // NIS-034 FR-I4: importing takes ownership, so a read-only share view is
  // exited (editors re-enabled) before persisting.
  function applyImportedState(doc, bank, importedState) {
    if (!importedState || typeof importedState !== "object") {
      return false;
    }
    exitReadOnlyShare(doc);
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
        var built = {
          score: entry.score !== undefined ? entry.score : null,
          notes: typeof entry.notes === "string" ? entry.notes : "",
          na: entry.na === true,
          naJustification: typeof entry.naJustification === "string" ? entry.naJustification : ""
        };
        if (entry.unknown === true) {
          built.unknown = true;
        }
        responses[id] = built;
      }
    }
    // NIS-090: keep imported team buckets for re-export; the flat responses
    // above already carry the merged view for Tab 1/2.
    NIS2.app.currentTreatment = importedState.treatment || null;
    if (importedState.profileInstances) {
      NIS2.app.profileInstances = importedState.profileInstances;
      NIS2.app.mergeStrategy = importedState.mergeStrategy || "weakest-link";
      // NIS-091: mirror imported buckets into the Tab 1/2/3 view switchers.
      try {
        if (!NIS2.app.profileView || typeof NIS2.app.profileView !== "object") {
          NIS2.app.profileView = { activeProfileId: "merged", activeInstanceId: null, activeTags: [], instances: [] };
        }
        NIS2.app.profileView.instances = Array.isArray(importedState.profileInstances)
          ? JSON.parse(JSON.stringify(importedState.profileInstances))
          : [];
        // Keep NIS2.app.profileInstances pointing to the live view array so
        // edits inside an imported team instance flow straight to export/save.
        NIS2.app.profileInstances = NIS2.app.profileView.instances;
        if (NIS2.app.profileView.instances.length === 1) {
          NIS2.app.profileView.activeInstanceId = NIS2.app.profileView.instances[0].instanceId;
          NIS2.app.profileView.activeProfileId = null;
        } else {
          NIS2.app.profileView.activeInstanceId = null;
          NIS2.app.profileView.activeProfileId = "merged";
        }
      } catch (errView) {
        // Buckets above still drive export; switchers fall back to merged.
      }
      try {
        NIS2.app.profileControls = initProfileControls(doc, bank);
      } catch (errPC) {
        // Ignore.
      }
      try {
        renderViewControls(doc, bank);
      } catch (errVC) {
        // Ignore.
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
    var activeImportedInst = null;
    if (NIS2.app.profileView && NIS2.app.profileView.activeInstanceId && Array.isArray(NIS2.app.profileView.instances)) {
      for (var ai = 0; ai < NIS2.app.profileView.instances.length; ai++) {
        if (NIS2.app.profileView.instances[ai] && NIS2.app.profileView.instances[ai].instanceId === NIS2.app.profileView.activeInstanceId) {
          activeImportedInst = NIS2.app.profileView.instances[ai];
          break;
        }
      }
    }
    if (activeImportedInst && NIS2.assessmentUI && typeof NIS2.assessmentUI.render === "function") {
      if (!activeImportedInst.responses || typeof activeImportedInst.responses !== "object") {
        activeImportedInst.responses = {};
      }
      var visibleIds = null;
      try {
        if (NIS2.profiles && typeof NIS2.profiles.questionsForProfile === "function" && activeImportedInst.profileId) {
          visibleIds = NIS2.profiles.questionsForProfile(bank, activeImportedInst.profileId);
        }
      } catch (errVis) {
        visibleIds = null;
      }
      try {
        NIS2.assessmentUI.render(doc.getElementById("assessment-root"), {
          bank: bank,
          responses: activeImportedInst.responses,
          doc: doc,
          visibleQuestionIds: visibleIds,
          readOnly: false,
          onAnswer: function () {
            syncMergedFromInstances();
            persistNow(bank, NIS2.app.stateControls || null);
            refreshOverview(doc);
          }
        });
      } catch (errAI) {
        renderQuestionsInto(doc, bank, responses, function () {
          persistNow(bank, NIS2.app.stateControls || null);
          refreshOverview(doc);
        });
      }
    } else {
      renderQuestionsInto(doc, bank, responses, function () {
        persistNow(bank, NIS2.app.stateControls || null);
        refreshOverview(doc);
      });
    }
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
    // NIS-034 FR-I4: New/Clear forks a read-only share copy into an
    // editable survey (editors re-enabled, share payload dropped).
    exitReadOnlyShare(doc);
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
    NIS2.app.profileInstances = null;
    NIS2.app.currentTreatment = null;
    NIS2.app.mergeStrategy = "weakest-link";
    NIS2.app.profileView = { activeProfileId: "merged", activeInstanceId: null, activeTags: [], instances: [] };
    try {
      NIS2.state.clear(null);
    } catch (err2) {
      // Storage already cleared by the button handler; ignore.
    }
    try {
      NIS2.app.profileControls = initProfileControls(doc, bank);
    } catch (errP) {
      // Ignore.
    }
    try {
      renderViewControls(doc, bank);
    } catch (errV) {
      // Ignore.
    }
    renderMetadataInto(doc, bank, NIS2.app.currentMetadata, function (next) {
      NIS2.app.currentMetadata = next;
      persistNow(bank, NIS2.app.stateControls || null);
      refreshOverview(doc);
    });
    var activeImportedInst = null;
    if (NIS2.app.profileView && NIS2.app.profileView.activeInstanceId && Array.isArray(NIS2.app.profileView.instances)) {
      for (var ai = 0; ai < NIS2.app.profileView.instances.length; ai++) {
        if (NIS2.app.profileView.instances[ai] && NIS2.app.profileView.instances[ai].instanceId === NIS2.app.profileView.activeInstanceId) {
          activeImportedInst = NIS2.app.profileView.instances[ai];
          break;
        }
      }
    }
    if (activeImportedInst && NIS2.assessmentUI && typeof NIS2.assessmentUI.render === "function") {
      if (!activeImportedInst.responses || typeof activeImportedInst.responses !== "object") {
        activeImportedInst.responses = {};
      }
      var visibleIds = null;
      try {
        if (NIS2.profiles && typeof NIS2.profiles.questionsForProfile === "function" && activeImportedInst.profileId) {
          visibleIds = NIS2.profiles.questionsForProfile(bank, activeImportedInst.profileId);
        }
      } catch (errVis) {
        visibleIds = null;
      }
      try {
        NIS2.assessmentUI.render(doc.getElementById("assessment-root"), {
          bank: bank,
          responses: activeImportedInst.responses,
          doc: doc,
          visibleQuestionIds: visibleIds,
          readOnly: false,
          onAnswer: function () {
            syncMergedFromInstances();
            persistNow(bank, NIS2.app.stateControls || null);
            refreshOverview(doc);
          }
        });
      } catch (errAI) {
        renderQuestionsInto(doc, bank, responses, function () {
          persistNow(bank, NIS2.app.stateControls || null);
          refreshOverview(doc);
        });
      }
    } else {
      renderQuestionsInto(doc, bank, responses, function () {
        persistNow(bank, NIS2.app.stateControls || null);
        refreshOverview(doc);
      });
    }
    refreshOverview(doc);
    try {
      if (NIS2.app.stateControls && typeof NIS2.app.stateControls.refresh === "function") {
        NIS2.app.stateControls.refresh();
      }
    } catch (err3) {
      // Ignore.
    }
  }

  // NIS-034 FR-I4: render the "Copy share link" controls in Tab 1.
  // Builds a compact read-only URL-hash link from the live answers
  // (no network, works from file://). The button updates the readonly
  // input and the status line (with a size warning for large states).
  // Returns the controls record (or null).
  function initShareControls(doc, bank) {
    if (!NIS2.state || typeof NIS2.state.renderShareControls !== "function") {
      return null;
    }
    var host = null;
    try {
      host = doc.getElementById("share-controls");
    } catch (err) {
      host = null;
    }
    if (!host) {
      try {
        var fallback = doc.getElementById("import-controls") || doc.getElementById("export-controls");
        host = doc.createElement("div");
        host.setAttribute("id", "share-controls");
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
      return NIS2.state.renderShareControls(host, {
        doc: doc,
        getBank: function () {
          return bank || root.NIS2_ASSESSMENT || null;
        },
        getState: function () {
          // NIS-091: share links encode the merged view + active profile ID
          // only (never per-instance buckets); JSON export/import stays the
          // multi-team handoff path.
          try {
            var liveBank = bank || root.NIS2_ASSESSMENT || null;
            var view = getActiveView(liveBank);
            if (isScopedView(view) || currentViewInstances().length > 0) {
              var activeProfileId = "merged";
              try {
                var pv = NIS2.app.profileView || {};
                if (typeof pv.activeInstanceId === "string" && pv.activeInstanceId) {
                  var found = null;
                  var list = currentViewInstances();
                  for (var i = 0; i < list.length; i++) {
                    if (list[i] && list[i].instanceId === pv.activeInstanceId) {
                      found = list[i];
                      break;
                    }
                  }
                  activeProfileId = (found && found.profileId) || pv.activeProfileId || "merged";
                } else if (typeof pv.activeProfileId === "string" && pv.activeProfileId) {
                  activeProfileId = pv.activeProfileId;
                }
              } catch (errPid) {
                activeProfileId = "merged";
              }
              return { metadata: NIS2.app.currentMetadata, responses: view.responses || {}, activeProfileId: activeProfileId };
            }
          } catch (errView) {
            // Fall through to the flat live state below.
          }
          return { metadata: NIS2.app.currentMetadata, responses: NIS2.app.currentResponses };
        },
        getTabId: function () {
          try {
            return getActiveTabId(doc) || "assessment";
          } catch (errTab) {
            return "assessment";
          }
        },
        getBaseUrl: function () {
          try {
            if (typeof location !== "undefined" && location.href) {
              return String(location.href).split("#")[0];
            }
          } catch (errBase) {
            // Fall through to empty below.
          }
          return "";
        }
      });
    } catch (err3) {
      return null;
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

  // NIS-061 FR-P2: Markdown executive report in Tab 2. Mirrors the printed
  // report (FR-P1): score table, ranked gaps, evidence checklist, N/A and
  // attribution. Downloads via the Blob API (works from file://). Only
  // touches #report-controls; the Markdown is rebuilt on click so the file
  // always matches the live answers. Returns the controls record (or null).
  function initReportControls(doc, bank) {
    if (!NIS2.report || typeof NIS2.report.renderReportControls !== "function") {
      return null;
    }
    var host = null;
    try {
      host = doc.getElementById("report-controls");
    } catch (err) {
      host = null;
    }
    if (!host) {
      try {
        var overviewHost = doc.getElementById("overview-root");
        host = doc.createElement("div");
        host.setAttribute("id", "report-controls");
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
      return NIS2.report.renderReportControls(host, {
        doc: doc,
        getMarkdown: function () {
          var liveBank = bank || root.NIS2_ASSESSMENT || null;
          var liveResponses = NIS2.app.currentResponses || {};
          var liveMetadata = NIS2.app.currentMetadata || null;
          var target = currentTargetValue(liveMetadata, liveBank);
          // NIS-091: the Markdown report mirrors the active Tab 2 view with
          // the mandatory scope + mergeStrategy banner and follow-up list.
          var scopeText = null;
          var unknownIds = null;
          try {
            var view = getActiveView(liveBank);
            if (isScopedView(view) || currentViewInstances().length > 0) {
              liveResponses = view.responses || liveResponses;
              scopeText = viewScopeText(view);
              unknownIds = view.unknownIds || [];
            }
          } catch (errView) {
            // Legacy flat path above stays.
          }
          var markdown = "";
          try {
            markdown = NIS2.report.buildReportMarkdown(liveBank, liveResponses, {
              metadata: liveMetadata || {},
              target: target,
              scopeText: scopeText,
              mergeStrategy: currentMergeStrategy(),
              unknownIds: unknownIds === null ? undefined : unknownIds,
              treatment: NIS2.app.currentTreatment || undefined,
              state: {
                metadata: liveMetadata || {},
                responses: liveResponses || {},
                profileInstances: currentViewInstances(),
                treatment: NIS2.app.currentTreatment || null
              }
            });
          } catch (errBuild) {
            markdown = "";
          }
          var filename = "";
          try {
            filename = NIS2.report.reportFilename(liveMetadata || {}, new Date().toISOString());
          } catch (errName) {
            filename = "nis2-report-assessment-unknown-date.md";
          }
          return { markdown: markdown, filename: filename };
        }
      });
    } catch (err3) {
      return null;
    }
  }

  // NIS-043 Tab 3 (FR-R1, FR-R3, FR-R4): input source, ranked stack,
  // per-gap cards. Works standalone through upload and only ever touches
  // #redhat-root (FR-R8: never leaks into Tabs 1-2). The live session is
  // used unless an uploaded report pins the view via redhatUpload.
  function getRedhatBank(explicitBank) {
    if (explicitBank && typeof explicitBank === "object" && Array.isArray(explicitBank.domains)) {
      return explicitBank;
    }
    return root.NIS2_ASSESSMENT || null;
  }

  function getRedhatCatalogue(explicitCatalogue) {
    if (explicitCatalogue && typeof explicitCatalogue === "object") {
      return explicitCatalogue;
    }
    return root.NIS2_SOLUTIONS || null;
  }

  function getRedhatEffective() {
    var upload = NIS2.app.redhatUpload;
    if (upload && typeof upload === "object" && upload.responses && typeof upload.responses === "object") {
      var uploadedTarget = 3.0;
      try {
        uploadedTarget = currentTargetValue(upload.metadata, getRedhatBank(null));
      } catch (errTarget) {
        uploadedTarget = 3.0;
      }
      return {
        responses: upload.responses,
        metadata: upload.metadata || null,
        target: uploadedTarget,
        sourceName: upload.sourceName || "uploaded report",
        exportedAt: upload.exportedAt || null,
        isUpload: true,
        scopeText: null,
        mergeStrategy: currentMergeStrategy()
      };
    }
    // NIS-091: Tab 3 follows the active Merged / Single Instance view unless
    // an upload pins it (FR-R1 standalone). The ranked stack, gap cards and
    // playbook scope to the same responses as Tab 2.
    var view = null;
    var viewResponses = NIS2.app.currentResponses || {};
    var scopeText = null;
    try {
      view = getActiveView(getRedhatBank(null));
      if (isScopedView(view) || currentViewInstances().length > 0) {
        viewResponses = view.responses || viewResponses;
        scopeText = viewScopeText(view);
      }
    } catch (errView) {
      // Legacy flat path above stays.
    }
    return {
      responses: viewResponses,
      metadata: NIS2.app.currentMetadata || null,
      target: currentTargetValue(NIS2.app.currentMetadata, getRedhatBank(null)),
      sourceName: "current session",
      exportedAt: null,
      isUpload: false,
      scopeText: scopeText,
      mergeStrategy: currentMergeStrategy()
    };
  }

  function setRedhatUpload(uploadedState) {
    if (!uploadedState || typeof uploadedState !== "object" ||
        !uploadedState.responses || typeof uploadedState.responses !== "object") {
      return false;
    }
    NIS2.app.redhatUpload = {
      metadata: uploadedState.metadata || null,
      responses: uploadedState.responses,
      exportedAt: uploadedState.exportedAt || null,
      sourceName: uploadedState.sourceName || "uploaded report"
    };
    return true;
  }

  function clearRedhatUpload() {
    NIS2.app.redhatUpload = null;
    return true;
  }

  // NIS-046: verified-only filter state for Tab 3. Stored on the app so live
  // Tab 1 edits keep the reviewer's choice. The mapper re-renders itself on
  // checkbox change; onFilterChange below only persists the flag.
  function getRedhatHideUnverified() {
    return NIS2.app.redhatHideUnverified === true;
  }

  function setRedhatHideUnverified(value) {
    NIS2.app.redhatHideUnverified = value === true;
    return NIS2.app.redhatHideUnverified;
  }

  function initRedhatTab(doc, bank, catalogue) {
    var scope = doc || (typeof document !== "undefined" ? document : null);
    if (!scope || typeof scope.getElementById !== "function") {
      return null;
    }
    if (!NIS2.redhatMapper || typeof NIS2.redhatMapper.render !== "function") {
      return null;
    }
    var host = null;
    try {
      host = scope.getElementById("redhat-root");
    } catch (err) {
      host = null;
    }
    if (!host) {
      return null;
    }
    var realBank = bank || getRedhatBank(null);
    var realCatalogue = catalogue || getRedhatCatalogue(null);
    if (!realBank || !realCatalogue) {
      return null;
    }
    var effective = getRedhatEffective();
    try {
      return NIS2.redhatMapper.render(host, {
        bank: realBank,
        catalogue: realCatalogue,
        responses: effective.responses,
        target: effective.target,
        metadata: effective.metadata,
        exportedAt: effective.exportedAt,
        sourceName: effective.sourceName,
        scopeText: effective.scopeText,
        mergeStrategy: effective.mergeStrategy,
        doc: scope,
        hideUnverified: getRedhatHideUnverified(),
        onFilterChange: function (checked) {
          setRedhatHideUnverified(checked);
        },
        onUpload: function (uploadedState) {
          setRedhatUpload(uploadedState);
          refreshRedhatTab(scope);
        },
        onUseLive: function () {
          clearRedhatUpload();
          refreshRedhatTab(scope);
        }
      });
    } catch (errRender) {
      return null;
    }
  }

  function refreshRedhatTab(doc, options) {
    var scope = doc || (typeof document !== "undefined" ? document : null);
    if (!scope || typeof scope.getElementById !== "function") {
      return null;
    }
    if (!NIS2.redhatMapper || typeof NIS2.redhatMapper.render !== "function") {
      return null;
    }
    var host = null;
    try {
      host = scope.getElementById("redhat-root");
    } catch (err) {
      host = null;
    }
    if (!host) {
      return null;
    }
    var opts = options || {};
    var realBank = opts.bank || getRedhatBank(null);
    var realCatalogue = opts.catalogue || getRedhatCatalogue(null);
    if (!realBank || !realCatalogue) {
      return null;
    }
    var effective = getRedhatEffective();
    if (Object.prototype.hasOwnProperty.call(opts, "responses") ||
        Object.prototype.hasOwnProperty.call(opts, "metadata") ||
        Object.prototype.hasOwnProperty.call(opts, "sourceName")) {
      effective = {
        responses: Object.prototype.hasOwnProperty.call(opts, "responses") ? opts.responses : effective.responses,
        metadata: Object.prototype.hasOwnProperty.call(opts, "metadata") ? opts.metadata : effective.metadata,
        target: Object.prototype.hasOwnProperty.call(opts, "target") ? opts.target : effective.target,
        sourceName: Object.prototype.hasOwnProperty.call(opts, "sourceName") ? opts.sourceName : effective.sourceName,
        exportedAt: Object.prototype.hasOwnProperty.call(opts, "exportedAt") ? opts.exportedAt : effective.exportedAt,
        scopeText: Object.prototype.hasOwnProperty.call(opts, "scopeText") ? opts.scopeText : effective.scopeText,
        mergeStrategy: Object.prototype.hasOwnProperty.call(opts, "mergeStrategy") ? opts.mergeStrategy : effective.mergeStrategy
      };
    }
    try {
      return NIS2.redhatMapper.render(host, {
        bank: realBank,
        catalogue: realCatalogue,
        responses: effective.responses,
        target: effective.target,
        metadata: effective.metadata,
        exportedAt: effective.exportedAt,
        sourceName: effective.sourceName,
        scopeText: effective.scopeText,
        mergeStrategy: effective.mergeStrategy,
        doc: scope,
        hideUnverified: Object.prototype.hasOwnProperty.call(opts, "hideUnverified")
          ? opts.hideUnverified === true
          : getRedhatHideUnverified(),
        onFilterChange: function (checked) {
          setRedhatHideUnverified(checked);
          if (Object.prototype.hasOwnProperty.call(opts, "hideUnverified")) {
            opts.hideUnverified = checked === true;
          }
        },
        onUpload: function (uploadedState) {
          setRedhatUpload(uploadedState);
          refreshRedhatTab(scope);
        },
        onUseLive: function () {
          clearRedhatUpload();
          refreshRedhatTab(scope);
        }
      });
    } catch (errRender) {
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
      if (Array.isArray(restored.profileInstances) && restored.profileInstances.length > 0) {
        NIS2.app.profileInstances = restored.profileInstances;
        NIS2.app.mergeStrategy = restored.mergeStrategy === "mean" ? "mean" : "weakest-link";
        if (!NIS2.app.profileView || typeof NIS2.app.profileView !== "object") {
          NIS2.app.profileView = { activeProfileId: "merged", activeInstanceId: null, activeTags: [], instances: [] };
        }
        NIS2.app.profileView.instances = restored.profileInstances;
      }
      if (restored.treatment && typeof restored.treatment === "object") {
        NIS2.app.currentTreatment = restored.treatment;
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
    // NIS-034 FR-I4: a `#s=` payload loads a read-only copy. It overrides
    // the autosaved state in memory only (never writes to storage) and
    // locks the Tab 1 editors. An invalid payload is ignored
    // non-destructively: the saved progress stays and the share status
    // explains the failure after the controls render.
    var sharePayload = null;
    var shareDecoded = null;
    var shareError = null;
    try {
      var locForShare = typeof location !== "undefined" ? location : null;
      var rawHash = locForShare && typeof locForShare.hash === "string" ? locForShare.hash : "";
      sharePayload = sharePayloadFromHash(rawHash);
    } catch (errShareHash) {
      sharePayload = null;
    }
    if (sharePayload) {
      try {
        if (NIS2.state && typeof NIS2.state.decodeSharePayload === "function") {
          var shareResult = NIS2.state.decodeSharePayload(sharePayload, bank);
          if (shareResult && shareResult.ok === true && shareResult.state) {
            shareDecoded = shareResult.state;
          } else {
            shareError = true;
          }
        }
      } catch (errShareDec) {
        shareError = true;
      }
    }
    if (shareDecoded) {
      for (var skey in responses) {
        if (Object.prototype.hasOwnProperty.call(responses, skey)) {
          delete responses[skey];
        }
      }
      var shareIncoming = shareDecoded.responses && typeof shareDecoded.responses === "object"
        ? shareDecoded.responses
        : {};
      for (var sid in shareIncoming) {
        if (Object.prototype.hasOwnProperty.call(shareIncoming, sid)) {
          var sentry = shareIncoming[sid] || {};
          responses[sid] = {
            score: sentry.score !== undefined ? sentry.score : null,
            notes: typeof sentry.notes === "string" ? sentry.notes : "",
            na: sentry.na === true,
            naJustification: typeof sentry.naJustification === "string" ? sentry.naJustification : ""
          };
        }
      }
      initial = shareDecoded.metadata;
      // NIS-091: share links carry the merged view + active profile ID.
      if (shareDecoded.activeProfileId && !NIS2.app.profileView) {
        NIS2.app.profileView = { activeProfileId: shareDecoded.activeProfileId, activeInstanceId: null, activeTags: [], instances: [] };
      } else if (shareDecoded.activeProfileId && NIS2.app.profileView && !NIS2.app.profileView.activeInstanceId) {
        NIS2.app.profileView.activeProfileId = shareDecoded.activeProfileId;
      }
    }
    // NIS-091 defaults: weakest-link merge for the Merged organisation view.
    if (typeof NIS2.app.mergeStrategy !== "string") {
      NIS2.app.mergeStrategy = "weakest-link";
    }
    var metadata = renderMetadataInto(document, bank, initial, function (next) {
      NIS2.app.currentMetadata = next;
      persistNow(bank, NIS2.app.stateControls || null);
      refreshOverview(document);
      try {
        refreshRedhatTab(document);
      } catch (errRedhatMeta) {
        // Tab 3 refresh is best-effort only.
      }
    });
    if (metadata) {
      NIS2.app.currentMetadata = metadata;
    }
    // Tab content renderers (NIS-013+) enhance these roots when present.
    renderQuestionsInto(document, bank, responses, function () {
      persistNow(bank, NIS2.app.stateControls || null);
      refreshOverview(document);
      try {
        refreshRedhatTab(document);
      } catch (errRedhatQ) {
        // Tab 3 refresh is best-effort only.
      }
    });
    // NIS-030 FR-A4: autosave status + "New / Clear" (asks for confirmation).
    NIS2.app.stateControls = initStateControls(document, bank);
    // NIS-090: team profile filter for Tab 1 (view-only, merged read-only).
    try {
      NIS2.app.profileControls = initProfileControls(document, bank);
    } catch (errProfile) {
      NIS2.app.profileControls = null;
    }
    // NIS-070 FR-C1: realistic mid-maturity sample with overwrite confirm.
    NIS2.app.sampleControls = initSampleControls(document, bank);
    // NIS-031 FR-I1: Export JSON per SPEC 3.2.
    NIS2.app.exportControls = initExportControls(document, bank);
    // NIS-032 FR-I2: Import JSON with validation (non-destructive).
    NIS2.app.importControls = initImportControls(document, bank);
    // NIS-034 FR-I4: Copy share link (read-only URL-hash link + size warning).
    NIS2.app.shareControls = initShareControls(document, bank);
    // NIS-033 FR-I3: baseline import + overlay in Tab 2.
    NIS2.app.baselineControls = initBaselineControls(document, bank);
    // NIS-061 FR-P2: Markdown executive report download in Tab 2.
    NIS2.app.reportControls = initReportControls(document, bank);
    // NIS-091: Merged vs Single Instance switchers for Tab 2 + Tab 3.
    try {
      NIS2.app.viewControls = renderViewControls(document, bank);
    } catch (errView) {
      NIS2.app.viewControls = null;
    }
    if (shareDecoded) {
      enterReadOnlyShare(document, shareDecoded, sharePayload);
    } else if (shareError && NIS2.app.shareControls && NIS2.app.shareControls.statusEl) {
      try {
        NIS2.app.shareControls.statusEl.textContent = NIS2.state.shareInvalidStatusText();
      } catch (errShareStatus) {
        // Static default text stays; never throw.
      }
    }
    // NIS-021 FR-S3: 13-axis radar (current vs target) in Tab 2.
    initOverview(document, { bank: bank, responses: responses, metadata: NIS2.app.currentMetadata });
    // NIS-043 FR-R1/R3/R4: ranked stack + per-gap cards in Tab 3.
    // Standalone via upload; only touches #redhat-root (FR-R8).
    try {
      NIS2.app.redhatTab = initRedhatTab(document, bank, null);
    } catch (errRedhatInit) {
      NIS2.app.redhatTab = null;
    }
  }

  function hostSafe(node) {
    return node;
  }

  NIS2.app = {
    TAB_IDS: TAB_IDS,
    isValidTabId: isValidTabId,
    normalizeHash: normalizeHash,
    sharePayloadFromHash: sharePayloadFromHash,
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
    setReadOnlyDisabled: setReadOnlyDisabled,
    enterReadOnlyShare: enterReadOnlyShare,
    exitReadOnlyShare: exitReadOnlyShare,
    initStateControls: initStateControls,
    initSampleControls: initSampleControls,
    initExportControls: initExportControls,
    initImportControls: initImportControls,
    initShareControls: initShareControls,
    initBaselineControls: initBaselineControls,
    initReportControls: initReportControls,
    getBaselineResponses: getBaselineResponses,
    setBaseline: setBaseline,
    clearBaseline: clearBaseline,
    currentViewInstances: currentViewInstances,
    currentMergeStrategy: currentMergeStrategy,
    getActiveView: getActiveView,
    viewScopeText: viewScopeText,
    applyViewChange: applyViewChange,
    renderViewControls: renderViewControls,
    applyImportedState: applyImportedState,
    resetAssessment: resetAssessment,
    getRedhatBank: getRedhatBank,
    getRedhatCatalogue: getRedhatCatalogue,
    getRedhatEffective: getRedhatEffective,
    setRedhatUpload: setRedhatUpload,
    clearRedhatUpload: clearRedhatUpload,
    getRedhatHideUnverified: getRedhatHideUnverified,
    setRedhatHideUnverified: setRedhatHideUnverified,
    initRedhatTab: initRedhatTab,
    refreshRedhat: refreshRedhatTab,
    refreshRedhatTab: refreshRedhatTab,
    currentMetadata: null,
    currentResponses: null,
    currentBaseline: null,
    mergeStrategy: "weakest-link",
    viewControls: null,
    redhatUpload: null,
    redhatHideUnverified: false,
    redhatTab: null,
    isReadOnlyShare: false,
    sharePayload: null,
    stateControls: null,
    sampleControls: null,
    exportControls: null,
    importControls: null,
    shareControls: null,
    baselineControls: null,
    reportControls: null,
    init: init
  };

  if (typeof document !== "undefined") {
    document.addEventListener("DOMContentLoaded", init);
  }
})(typeof window !== "undefined" ? window : globalThis);

if (typeof module !== "undefined") {
  module.exports = typeof window !== "undefined" ? window.NIS2 : globalThis.NIS2;
}
