/* state.js: localStorage autosave + New/Clear (NIS-030, FR-A4). */
/* Classic script (SPEC 2.5): exposes window.NIS2.state, no fetch, no ES modules. */
/* All user-visible text is rendered with textContent only (NFR-6). */
(function (root) {
  "use strict";

  var NIS2 = root.NIS2 || (root.NIS2 = {});

  var STORAGE_KEY = "nis2-maturity-state-v1";
  var STATE_VERSION = 1;
  var AUTOSAVE_DELAY_MS = 150;

  var _timer = null;

  function currentStorage(explicit) {
    if (explicit && typeof explicit.getItem === "function" && typeof explicit.setItem === "function") {
      return explicit;
    }
    try {
      var ls = root.localStorage || (typeof localStorage !== "undefined" ? localStorage : null);
      if (ls && typeof ls.getItem === "function" && typeof ls.setItem === "function") {
        return ls;
      }
    } catch (err) {
      // Storage unavailable (private mode, file:// restrictions): caller gets null.
    }
    return null;
  }

  function isPlainObject(value) {
    return value !== null && typeof value === "object" && !Array.isArray(value);
  }

  // Lightweight response normaliser (mirrors assessment-ui/scoring so this
  // module stays dependency-free). N/A entries keep their score so unchecking
  // restores it; scoring ignores the score while na is true.
  function normalizeEntry(entry) {
    if (typeof entry === "number" && entry >= 0 && entry <= 4 && Math.floor(entry) === entry) {
      return { score: entry, notes: "", na: false, naJustification: "" };
    }
    if (!isPlainObject(entry)) {
      return { score: null, notes: "", na: false, naJustification: "" };
    }
    var score = entry.score;
    if (typeof score !== "number" || score < 0 || score > 4 || Math.floor(score) !== score) {
      score = null;
    }
    return {
      score: score,
      notes: typeof entry.notes === "string" ? entry.notes : "",
      na: entry.na === true,
      naJustification: typeof entry.naJustification === "string" ? entry.naJustification : ""
    };
  }

  function normalizeResponses(raw) {
    var out = {};
    if (!isPlainObject(raw)) {
      return out;
    }
    for (var key in raw) {
      if (Object.prototype.hasOwnProperty.call(raw, key)) {
        out[String(key)] = normalizeEntry(raw[key]);
      }
    }
    return out;
  }

  function normalizeMetadata(raw, bank) {
    if (NIS2.metadata && typeof NIS2.metadata.normalizeMetadata === "function") {
      try {
        return NIS2.metadata.normalizeMetadata(raw, bank);
      } catch (err) {
        // Fall through to the local fallback below.
      }
    }
    var src = isPlainObject(raw) ? raw : {};
    var classification = "essential";
    if (src.entityClassification === "essential" || src.entityClassification === "important") {
      classification = src.entityClassification;
    }
    var fallbackTarget = classification === "important" ? 2.5 : 3.0;
    var target = Number(src.targetBaseline);
    if (!(typeof target === "number" && isFinite(target) && target >= 0 && target <= 4)) {
      target = fallbackTarget;
    }
    return {
      organization: typeof src.organization === "string" ? src.organization : "",
      entityClassification: classification,
      targetBaseline: target
    };
  }

  function defaultState(bank) {
    var metadata = null;
    if (NIS2.metadata && typeof NIS2.metadata.defaultMetadata === "function") {
      try {
        metadata = NIS2.metadata.defaultMetadata(bank || null);
      } catch (err) {
        metadata = null;
      }
    }
    if (!isPlainObject(metadata)) {
      metadata = normalizeMetadata(null, bank || null);
    }
    return { metadata: metadata, responses: {} };
  }

  function toStorable(state, bank) {
    var src = isPlainObject(state) ? state : {};
    return {
      version: STATE_VERSION,
      savedAt: new Date().toISOString(),
      metadata: normalizeMetadata(src.metadata, bank || null),
      responses: normalizeResponses(src.responses)
    };
  }

  // Load persisted state. Returns { metadata, responses, savedAt } or null
  // when nothing is stored, storage is unavailable, or the payload is
  // corrupt. Never throws; corrupt payloads are ignored so a bad write can
  // never break the survey.
  function load(storage, bank) {
    var store = currentStorage(storage);
    if (!store) {
      return null;
    }
    var raw = null;
    try {
      raw = store.getItem(STORAGE_KEY);
    } catch (err) {
      return null;
    }
    if (raw === null || raw === undefined || raw === "") {
      return null;
    }
    var parsed = null;
    try {
      parsed = JSON.parse(String(raw));
    } catch (err) {
      return null;
    }
    if (!isPlainObject(parsed)) {
      return null;
    }
    if (!isPlainObject(parsed.metadata) && !isPlainObject(parsed.responses)) {
      return null;
    }
    return {
      metadata: normalizeMetadata(parsed.metadata, bank || null),
      responses: normalizeResponses(parsed.responses),
      savedAt: typeof parsed.savedAt === "string" ? parsed.savedAt : null
    };
  }

  // Persist state synchronously. Returns true on success, false when storage
  // is unavailable, the payload cannot be serialised, or the quota is
  // exceeded. Never throws.
  function save(state, storage, bank) {
    var store = currentStorage(storage);
    if (!store) {
      return false;
    }
    var payload = null;
    try {
      payload = JSON.stringify(toStorable(state, bank));
    } catch (err) {
      return false;
    }
    try {
      store.setItem(STORAGE_KEY, payload);
      return true;
    } catch (err) {
      return false;
    }
  }

  // Remove persisted state. Returns true when the key is gone afterwards.
  // Never throws.
  function clear(storage) {
    var store = currentStorage(storage);
    if (!store) {
      return false;
    }
    try {
      if (typeof store.removeItem === "function") {
        store.removeItem(STORAGE_KEY);
      } else {
        store.setItem(STORAGE_KEY, "");
      }
      return true;
    } catch (err) {
      return false;
    }
  }

  function has(storage) {
    var store = currentStorage(storage);
    if (!store) {
      return false;
    }
    try {
      var raw = store.getItem(STORAGE_KEY);
      return !(raw === null || raw === undefined || raw === "");
    } catch (err) {
      return false;
    }
  }

  // Debounced autosave: coalesces rapid answer/metadata edits into one
  // write. Returns true when a write was scheduled. Use flush() in tests to
  // force the pending write synchronously.
  function queueAutosave(state, options) {
    var opts = isPlainObject(options) ? options : {};
    var delay = typeof opts.delay === "number" && isFinite(opts.delay) && opts.delay >= 0
      ? opts.delay
      : AUTOSAVE_DELAY_MS;
    cancelAutosave();
    var snapshot = toStorable(state, opts.bank || null);
    var storage = opts.storage || null;
    var onSaved = typeof opts.onSaved === "function" ? opts.onSaved : null;
    _timer = {
      run: function () {
        _timer = null;
        var ok = save(snapshot, storage, opts.bank || null);
        if (onSaved) {
          try {
            onSaved(ok);
          } catch (err) {
            // Status callbacks must never break autosave.
          }
        }
        return ok;
      },
      snapshot: snapshot
    };
    // setTimeout may be missing in very small sandboxes; fall back to sync save.
    var scheduleFn = opts.setTimeoutFn || (typeof setTimeout !== "undefined" ? setTimeout : null);
    if (!scheduleFn) {
      var direct = _timer.run();
      return direct;
    }
    try {
      _timer.id = scheduleFn(function () {
        if (_timer && typeof _timer.run === "function") {
          _timer.run();
        }
      }, delay);
    } catch (err) {
      _timer.run();
    }
    return true;
  }

  function cancelAutosave(options) {
    var opts = isPlainObject(options) ? options : {};
    var clearFn = opts.clearTimeoutFn || (typeof clearTimeout !== "undefined" ? clearTimeout : null);
    if (_timer && _timer.id !== undefined && clearFn) {
      try {
        clearFn(_timer.id);
      } catch (err) {
        // Ignore; the timer slot is dropped regardless.
      }
    }
    _timer = null;
  }

  function flushAutosave() {
    if (!_timer) {
      return null;
    }
    var pending = _timer;
    _timer = null;
    if (pending.id !== undefined) {
      var clearFn = typeof clearTimeout !== "undefined" ? clearTimeout : null;
      if (clearFn) {
        try {
          clearFn(pending.id);
        } catch (err) {
          // Ignore.
        }
      }
    }
    return pending.run();
  }

  function pendingAutosave() {
    return _timer ? _timer.snapshot : null;
  }

  function setText(el, text) {
    el.textContent = text == null ? "" : String(text);
  }

  function makeEl(doc, tag, className) {
    var el = doc.createElement(tag);
    if (className) {
      el.setAttribute("class", className);
    }
    return el;
  }

  function defaultConfirm(message) {
    try {
      if (typeof root.confirm === "function") {
        return root.confirm(message) === true;
      }
    } catch (err) {
      return false;
    }
    return false;
  }

  var CLEAR_MESSAGE =
    "Start a new assessment? This clears all answers and organisation " +
    "details stored in this browser.";

  function statusText(hasStored) {
    if (hasStored) {
      return "Progress is saved automatically in this browser.";
    }
    return "No saved progress yet. Your answers will be saved automatically in this browser.";
  }

  // Render the "New / Clear" controls (FR-A4). Options:
  // { getState, onClear, doc, storage, bank, confirmFn, statusId }.
  // The button asks for confirmation before clearing; on cancel nothing is
  // touched. Returns { element, statusEl, button, refresh } or null.
  function renderStateControls(host, options) {
    if (!host) {
      return null;
    }
    var opts = isPlainObject(options) ? options : {};
    var doc = opts.doc || host.ownerDocument || (typeof document !== "undefined" ? document : null);
    if (!doc || typeof doc.createElement !== "function") {
      return null;
    }
    var storage = opts.storage || null;
    var confirmFn = typeof opts.confirmFn === "function" ? opts.confirmFn : defaultConfirm;

    while (host.firstChild) {
      host.removeChild(host.firstChild);
    }

    var wrap = makeEl(doc, "div", "nis2-state-controls");
    var status = makeEl(doc, "p", "nis2-state-status");
    status.setAttribute("aria-live", "polite");
    status.setAttribute("id", opts.statusId || "nis2-state-status");
    setText(status, statusText(has(storage)));
    wrap.appendChild(status);

    var button = doc.createElement("button");
    button.setAttribute("type", "button");
    button.setAttribute("id", "nis2-clear");
    setText(button, "New / Clear");
    if (typeof button.addEventListener === "function") {
      button.addEventListener("click", function () {
        var confirmed = false;
        try {
          confirmed = confirmFn(CLEAR_MESSAGE) === true;
        } catch (err) {
          confirmed = false;
        }
        if (confirmed !== true) {
          return;
        }
        cancelAutosave();
        clear(storage);
        if (typeof opts.onClear === "function") {
          try {
            opts.onClear();
          } catch (err2) {
            // Host reset must not leave a stale status line.
          }
        }
        setText(status, statusText(has(storage)));
      });
    }
    wrap.appendChild(button);
    host.appendChild(wrap);

    function refresh() {
      setText(status, statusText(has(storage)));
    }

    return { element: wrap, statusEl: status, button: button, refresh: refresh };
  }

  // --- NIS-031 export JSON per SPEC 3.2 (FR-I1) ---------------------------

  var EXPORT_VERSION = "1.2.0";
  var EXPORT_PREFIX = "nis2-assessment";
  var EXPORT_ORG_FALLBACK = "Unnamed organisation";

  function slugifyOrganization(name) {
    var text = name == null ? "" : String(name).toLowerCase();
    // ASCII-fold common Latin diacritics so filenames stay portable.
    try {
      text = text.normalize("NFKD").replace(/[\u0300-\u036f]/g, "");
    } catch (err) {
      // String.normalize may be missing in tiny sandboxes; use raw text.
    }
    var slug = text.replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");
    slug = slug.replace(/-{2,}/g, "-");
    if (!slug) {
      return "assessment";
    }
    // Keep filenames portable: cap the org slug.
    if (slug.length > 50) {
      slug = slug.slice(0, 50).replace(/-+$/g, "");
    }
    if (!slug) {
      return "assessment";
    }
    return slug;
  }

  function datePartFromExportedAt(exportedAt) {
    if (typeof exportedAt === "string") {
      var m = /^(\d{4})-(\d{2})-(\d{2})/.exec(exportedAt);
      if (m) {
        return m[1] + "-" + m[2] + "-" + m[3];
      }
    }
    try {
      var iso = new Date(exportedAt).toISOString();
      return iso.slice(0, 10);
    } catch (err) {
      return new Date().toISOString().slice(0, 10);
    }
  }

  // Filename contract (FR-I1): nis2-assessment-<org>-<date>.json.
  function exportFilename(metadata, exportedAt) {
    var org = "";
    if (metadata && typeof metadata.organization === "string") {
      org = metadata.organization;
    }
    if (!org.replace(/^\s+|\s+$/g, "")) {
      org = EXPORT_ORG_FALLBACK;
    }
    return EXPORT_PREFIX + "-" + slugifyOrganization(org) + "-" + datePartFromExportedAt(exportedAt) + ".json";
  }

  function exportedAtIso(options) {
    var opts = isPlainObject(options) ? options : {};
    var candidates = [opts.exportedAt, opts.now];
    for (var i = 0; i < candidates.length; i++) {
      var c = candidates[i];
      if (c === null || c === undefined || c === "") {
        continue;
      }
      try {
        var d = c instanceof Date ? c : new Date(c);
        var iso = d.toISOString();
        if (typeof iso === "string" && iso.length >= 10) {
          return iso;
        }
      } catch (err) {
        // Try the next candidate.
      }
    }
    return new Date().toISOString();
  }

  // Local mean fallback so computed scores never depend on load order.
  function localMean(values) {
    if (!values || values.length === 0) {
      return null;
    }
    var sum = 0;
    for (var i = 0; i < values.length; i++) {
      sum += values[i];
    }
    return sum / values.length;
  }

  function localDomainScores(bank, responses) {
    var out = {};
    var domains = bank && Array.isArray(bank.domains) ? bank.domains : [];
    var resp = isPlainObject(responses) ? responses : {};
    for (var d = 0; d < domains.length; d++) {
      var domain = domains[d] || {};
      if (!domain.id) {
        continue;
      }
      var scores = [];
      var questions = Array.isArray(domain.questions) ? domain.questions : [];
      for (var i = 0; i < questions.length; i++) {
        var q = questions[i] || {};
        if (!q.id) {
          continue;
        }
        var entry = normalizeEntry(resp[q.id]);
        if (entry.na === true) {
          continue;
        }
        if (typeof entry.score === "number") {
          scores.push(entry.score);
        }
      }
      out[domain.id] = localMean(scores);
    }
    return out;
  }

  function localOverall(domainScores, bank) {
    var domains = bank && Array.isArray(bank.domains) ? bank.domains : [];
    if (domains.length === 0) {
      var vals = [];
      for (var key in domainScores) {
        if (Object.prototype.hasOwnProperty.call(domainScores, key)) {
          var v = domainScores[key];
          if (typeof v === "number" && isFinite(v)) {
            vals.push(v);
          }
        }
      }
      return localMean(vals);
    }
    var weightedSum = 0;
    var weightSum = 0;
    for (var i = 0; i < domains.length; i++) {
      var domain = domains[i] || {};
      if (!domain.id) {
        continue;
      }
      var s = domainScores[domain.id];
      if (typeof s !== "number" || !isFinite(s)) {
        continue;
      }
      var w = domain && typeof domain.weight === "number" && isFinite(domain.weight) && domain.weight > 0
        ? domain.weight
        : 1.0;
      weightedSum += w * s;
      weightSum += w;
    }
    if (weightSum === 0) {
      return null;
    }
    return weightedSum / weightSum;
  }

  function computeExportScores(bank, responses) {
    // Prefer the canonical scorer when it is loaded (script order in
    // index.html loads scoring.js first); fall back to the local mean so
    // export never depends on load order.
    try {
      if (NIS2.scoring && typeof NIS2.scoring.computeDomainScores === "function") {
        var ds = NIS2.scoring.computeDomainScores(bank, responses);
        var overall = typeof NIS2.scoring.computeOverall === "function"
          ? NIS2.scoring.computeOverall(bank, responses)
          : overallFromFallback(ds, bank);
        return { domainScores: ds, overall: overall };
      }
    } catch (err) {
      // Fall through to the local computation below.
    }
    var fallbackScores = localDomainScores(bank, responses);
    return { domainScores: fallbackScores, overall: localOverall(fallbackScores, bank) };
  }

  function overallFromFallback(domainScores, bank) {
    return localOverall(domainScores, bank);
  }

  function toExportResponseEntry(entry) {
    var norm = normalizeEntry(entry);
    var hasData = norm.score !== null ||
      norm.notes !== "" ||
      norm.na === true ||
      norm.naJustification !== "";
    if (!hasData) {
      return null;
    }
    var out = { score: norm.score };
    if (norm.notes !== "") {
      out.notes = norm.notes;
    }
    if (norm.na === true) {
      out.na = true;
    }
    if (norm.naJustification !== "") {
      out.naJustification = norm.naJustification;
    }
    return out;
  }

  // Build the interchange document from SPEC 3.2. `stateInput` is
  // { metadata, responses }. `computed` is always recomputed from
  // `responses` (callers' stored diffs are ignored per SPEC 3.2).
  // Never throws on malformed input; unknown keys are preserved so a
  // round-trip never loses data.
  function buildExportDocument(bank, stateInput, options) {
    var src = isPlainObject(stateInput) ? stateInput : {};
    var metadata = normalizeMetadata(src.metadata, bank || null);
    if (!metadata.organization.replace(/^\s+|\s+$/g, "")) {
      metadata.organization = EXPORT_ORG_FALLBACK;
    }
    var assessmentSchemaVersion = EXPORT_VERSION;
    if (bank && typeof bank.schemaVersion === "string" && /^[0-9]+\.[0-9]+\.[0-9]+$/.test(bank.schemaVersion)) {
      assessmentSchemaVersion = bank.schemaVersion;
    }
    var exportedAt = exportedAtIso(options);
    var normalized = normalizeResponses(src.responses);
    var responses = {};
    for (var key in normalized) {
      if (Object.prototype.hasOwnProperty.call(normalized, key)) {
        var entry = toExportResponseEntry(normalized[key]);
        if (entry !== null) {
          responses[String(key)] = entry;
        }
      }
    }
    var scores = computeExportScores(bank || null, normalized);
    return {
      exportVersion: EXPORT_VERSION,
      assessmentSchemaVersion: assessmentSchemaVersion,
      exportedAt: exportedAt,
      metadata: {
        organization: metadata.organization,
        entityClassification: metadata.entityClassification,
        targetBaseline: metadata.targetBaseline
      },
      responses: responses,
      computed: {
        domainScores: scores.domainScores,
        overall: scores.overall
      }
    };
  }

  function exportJsonString(exportDoc) {
    return JSON.stringify(exportDoc, null, 2) + "\n";
  }

  // Blob download (SPEC 2.5: File API + Blob work from file://).
  // Returns { filename, json, downloaded }. Never throws: when Blob/URL
  // or the DOM is unavailable the payload is still returned so callers
  // can fall back to copy/paste.
  function downloadExport(exportDoc, options) {
    var opts = isPlainObject(options) ? options : {};
    var filename = typeof opts.filename === "string" && opts.filename
      ? opts.filename
      : exportFilename(exportDoc && exportDoc.metadata, exportDoc && exportDoc.exportedAt);
    var json = exportJsonString(exportDoc);
    var downloaded = false;
    try {
      var BlobImpl = opts.BlobImpl || root.Blob || (typeof Blob !== "undefined" ? Blob : null);
      var URLImpl = opts.URLImpl || root.URL || (typeof URL !== "undefined" ? URL : null);
      var doc = opts.doc || (typeof document !== "undefined" ? document : null);
      if (BlobImpl && URLImpl && doc && typeof doc.createElement === "function") {
        var blob = new BlobImpl([json], { type: "application/json" });
        var url = URLImpl.createObjectURL(blob);
        var anchor = doc.createElement("a");
        anchor.setAttribute("href", url);
        anchor.setAttribute("download", filename);
        if (typeof anchor.click === "function") {
          anchor.click();
          downloaded = true;
        }
        if (typeof URLImpl.revokeObjectURL === "function") {
          try {
            URLImpl.revokeObjectURL(url);
          } catch (revokeErr) {
            // Best effort only.
          }
        }
      }
    } catch (err) {
      downloaded = false;
    }
    return { filename: filename, json: json, downloaded: downloaded };
  }

  function exportStatusText(filename) {
    if (filename) {
      return "Exported " + filename + ". Keep this file to re-import your answers or compare progress.";
    }
    return "Export your answers as a JSON maturity report (SPEC 3.2).";
  }

  // Render the Export JSON controls (FR-I1). Options:
  // { getBank, getState, doc, storage/bank unused (kept for symmetry),
  //   filenameFor, onExport, URLImpl, BlobImpl }.
  // The button builds the export from the live state and downloads
  // `nis2-assessment-<org>-<date>.json`. Returns { element, button,
  // statusEl } or null.
  function renderExportControls(host, options) {
    if (!host) {
      return null;
    }
    var opts = isPlainObject(options) ? options : {};
    var doc = opts.doc || host.ownerDocument || (typeof document !== "undefined" ? document : null);
    if (!doc || typeof doc.createElement !== "function") {
      return null;
    }
    while (host.firstChild) {
      host.removeChild(host.firstChild);
    }
    var wrap = makeEl(doc, "div", "nis2-export-controls");
    var status = makeEl(doc, "p", "nis2-export-status");
    status.setAttribute("aria-live", "polite");
    status.setAttribute("id", "nis2-export-status");
    setText(status, exportStatusText(null));
    wrap.appendChild(status);

    var button = doc.createElement("button");
    button.setAttribute("type", "button");
    button.setAttribute("id", "nis2-export");
    setText(button, "Export JSON");
    if (typeof button.addEventListener === "function") {
      button.addEventListener("click", function () {
        var bank = null;
        try {
          bank = typeof opts.getBank === "function" ? opts.getBank() : (root.NIS2_ASSESSMENT || null);
        } catch (errBank) {
          bank = root.NIS2_ASSESSMENT || null;
        }
        var live = null;
        try {
          live = typeof opts.getState === "function" ? opts.getState() : null;
        } catch (errState) {
          live = null;
        }
        var exportDoc = buildExportDocument(bank, live || { metadata: {}, responses: {} }, {});
        var filename = typeof opts.filenameFor === "function"
          ? opts.filenameFor(exportDoc)
          : exportFilename(exportDoc.metadata, exportDoc.exportedAt);
        var result = downloadExport(exportDoc, {
          filename: filename,
          doc: doc,
          URLImpl: opts.URLImpl,
          BlobImpl: opts.BlobImpl
        });
        setText(status, exportStatusText(result.filename));
        if (typeof opts.onExport === "function") {
          try {
            opts.onExport(result, exportDoc);
          } catch (errCb) {
            // Status line already reflects the export; never throw.
          }
        }
      });
    }
    wrap.appendChild(button);
    host.appendChild(wrap);
    return { element: wrap, button: button, statusEl: status };
  }

  NIS2.state = {
    STORAGE_KEY: STORAGE_KEY,
    STATE_VERSION: STATE_VERSION,
    AUTOSAVE_DELAY_MS: AUTOSAVE_DELAY_MS,
    CLEAR_MESSAGE: CLEAR_MESSAGE,
    EXPORT_VERSION: EXPORT_VERSION,
    EXPORT_PREFIX: EXPORT_PREFIX,
    EXPORT_ORG_FALLBACK: EXPORT_ORG_FALLBACK,
    currentStorage: currentStorage,
    defaultState: defaultState,
    normalizeResponses: normalizeResponses,
    normalizeMetadata: normalizeMetadata,
    toStorable: toStorable,
    load: load,
    save: save,
    clear: clear,
    has: has,
    queueAutosave: queueAutosave,
    cancelAutosave: cancelAutosave,
    flushAutosave: flushAutosave,
    pendingAutosave: pendingAutosave,
    statusText: statusText,
    renderStateControls: renderStateControls,
    slugifyOrganization: slugifyOrganization,
    datePartFromExportedAt: datePartFromExportedAt,
    exportFilename: exportFilename,
    buildExportDocument: buildExportDocument,
    exportJsonString: exportJsonString,
    downloadExport: downloadExport,
    exportStatusText: exportStatusText,
    renderExportControls: renderExportControls
  };
})(typeof window !== "undefined" ? window : globalThis);

if (typeof module !== "undefined") {
  module.exports = (typeof window !== "undefined" ? window : globalThis).NIS2;
}
