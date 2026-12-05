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

  // --- NIS-032 import with validation (FR-I2, SPEC 3.2) ----------------------

  var MAX_IMPORT_BYTES = 2 * 1024 * 1024;
  var SEMVER_RE = /^[0-9]+\.[0-9]+\.[0-9]+$/;
  var RESPONSE_ID_RE = /^[A-Za-z0-9][A-Za-z0-9_-]*$/;
  var IMPORT_RESPONSE_FIELDS = ["score", "notes", "na", "naJustification"];

  function byteLengthOf(text) {
    try {
      if (typeof TextEncoder !== "undefined") {
        return new TextEncoder().encode(text).length;
      }
    } catch (err) {
      // Fall through to Buffer/length below.
    }
    try {
      if (typeof Buffer !== "undefined" && typeof Buffer.byteLength === "function") {
        return Buffer.byteLength(text, "utf8");
      }
    } catch (err2) {
      // Fall through.
    }
    return String(text).length;
  }

  function parseSemver(version) {
    if (typeof version !== "string") {
      return null;
    }
    var text = version.replace(/^\s+|\s+$/g, "");
    var m = /^(\d+)\.(\d+)\.(\d+)$/.exec(text);
    if (!m) {
      return null;
    }
    return { major: Number(m[1]), minor: Number(m[2]), patch: Number(m[3]) };
  }

  // SPEC 3.2 version rule: same major accepted, minor drift warns, major
  // drift is rejected. Patch-only drift is accepted silently.
  function checkExportVersion(docVersion, currentVersion) {
    var current = typeof currentVersion === "string" && currentVersion ? currentVersion : EXPORT_VERSION;
    var docParts = parseSemver(docVersion);
    var curParts = parseSemver(current);
    if (!docParts) {
      return {
        ok: false,
        error: "Unsupported exportVersion \"" + String(docVersion) + "\" (expected semver such as \"" + current + "\").",
        warnings: []
      };
    }
    if (!curParts) {
      return { ok: true, error: null, warnings: [] };
    }
    if (docParts.major !== curParts.major) {
      return {
        ok: false,
        error: "Unsupported report version " + String(docVersion) + " (expected major version " +
          String(curParts.major) + "). Please export a new report from a compatible survey version.",
        warnings: []
      };
    }
    if (docParts.minor !== curParts.minor) {
      return {
        ok: true,
        error: null,
        warnings: [
          "Report version " + String(docVersion) + " differs from supported version " + current +
          "; imported with a warning. Scores were recomputed from the report's answers."
        ]
      };
    }
    return { ok: true, error: null, warnings: [] };
  }

  function isValidDateTimeString(value) {
    if (typeof value !== "string" || value.length === 0) {
      return false;
    }
    var ms = Date.parse(value);
    return typeof ms === "number" && isFinite(ms);
  }

  // Parse raw file text: size cap (2 MB) + JSON shape. Never throws.
  function parseImportJson(text) {
    if (typeof text !== "string") {
      return { ok: false, doc: null, error: "File is empty or could not be read. Current answers were left unchanged." };
    }
    if (text.replace(/^\s+|\s+$/g, "").length === 0) {
      return { ok: false, doc: null, error: "File is empty. Current answers were left unchanged." };
    }
    var bytes = 0;
    try {
      bytes = byteLengthOf(text);
    } catch (err) {
      bytes = text.length;
    }
    if (bytes > MAX_IMPORT_BYTES) {
      return {
        ok: false,
        doc: null,
        error: "File is larger than 2 MB (" + String(bytes) + " bytes); import rejected. Current answers were left unchanged."
      };
    }
    var parsed = null;
    try {
      parsed = JSON.parse(text);
    } catch (err) {
      var detail = err && err.message ? String(err.message) : "invalid JSON";
      return { ok: false, doc: null, error: "File is not valid JSON (" + detail + "). Current answers were left unchanged." };
    }
    if (!isPlainObject(parsed)) {
      return { ok: false, doc: null, error: "Report must be a JSON object per SPEC 3.2. Current answers were left unchanged." };
    }
    return { ok: true, doc: parsed, error: null };
  }

  function collectKnownQuestionIds(bank) {
    var known = {};
    if (!bank || !Array.isArray(bank.domains)) {
      return null;
    }
    for (var d = 0; d < bank.domains.length; d++) {
      var domain = bank.domains[d] || {};
      var questions = Array.isArray(domain.questions) ? domain.questions : [];
      for (var i = 0; i < questions.length; i++) {
        if (questions[i] && typeof questions[i].id === "string" && questions[i].id) {
          known[questions[i].id] = true;
        }
      }
    }
    return known;
  }

  // Structural validation per SPEC 3.2 + export.schema.json (runtime subset
  // that works from file:// with no schema fetch). Unknown question IDs are
  // warnings, `computed` is ignored, major version drift is an error.
  // Never throws; never mutates its inputs.
  function validateImportDocument(doc, bank, currentVersion) {
    var errors = [];
    var warnings = [];
    var unknownIds = [];
    if (!isPlainObject(doc)) {
      return { ok: false, errors: ["Report must be a JSON object per SPEC 3.2."], warnings: warnings, unknownIds: unknownIds };
    }
    if (typeof doc.exportVersion !== "string" || !SEMVER_RE.test(doc.exportVersion)) {
      errors.push("Missing or invalid \"exportVersion\" (expected semver such as \"" + EXPORT_VERSION + "\").");
    } else {
      var versionCheck = checkExportVersion(doc.exportVersion, currentVersion);
      if (!versionCheck.ok) {
        errors.push(versionCheck.error);
      } else {
        for (var wi = 0; wi < versionCheck.warnings.length; wi++) {
          warnings.push(versionCheck.warnings[wi]);
        }
      }
    }
    if (typeof doc.assessmentSchemaVersion !== "string" || !SEMVER_RE.test(doc.assessmentSchemaVersion)) {
      errors.push("Missing or invalid \"assessmentSchemaVersion\" (expected semver such as \"" + EXPORT_VERSION + "\").");
    }
    if (!isValidDateTimeString(doc.exportedAt)) {
      errors.push("Missing or invalid \"exportedAt\" (expected an ISO date-time string).");
    }
    if (!isPlainObject(doc.metadata)) {
      errors.push("Missing \"metadata\" object with organization, entityClassification and targetBaseline.");
    } else {
      if (typeof doc.metadata.organization !== "string" || doc.metadata.organization.length < 1) {
        errors.push("\"metadata.organization\" must be a non-empty string.");
      }
      if (doc.metadata.entityClassification !== "essential" && doc.metadata.entityClassification !== "important") {
        errors.push("\"metadata.entityClassification\" must be \"essential\" or \"important\".");
      }
      if (typeof doc.metadata.targetBaseline !== "number" || !isFinite(doc.metadata.targetBaseline) ||
          doc.metadata.targetBaseline < 0 || doc.metadata.targetBaseline > 4) {
        errors.push("\"metadata.targetBaseline\" must be a number between 0 and 4.");
      }
    }
    if (!isPlainObject(doc.responses)) {
      errors.push("Missing \"responses\" object mapping question IDs to answers.");
    } else {
      var known = collectKnownQuestionIds(bank);
      for (var key in doc.responses) {
        if (!Object.prototype.hasOwnProperty.call(doc.responses, key)) {
          continue;
        }
        if (!RESPONSE_ID_RE.test(key)) {
          errors.push("Invalid question ID \"" + key + "\" (expected letters, digits, \"-\" or \"_\").");
          continue;
        }
        if (known && !Object.prototype.hasOwnProperty.call(known, key)) {
          unknownIds.push(key);
          warnings.push("Unknown question \"" + key + "\" was ignored (not in this survey version).");
          continue;
        }
        var entry = doc.responses[key];
        if (!isPlainObject(entry)) {
          errors.push("Response for \"" + key + "\" must be an object with an optional score, notes, na and naJustification.");
          continue;
        }
        for (var fk in entry) {
          if (!Object.prototype.hasOwnProperty.call(entry, fk)) {
            continue;
          }
          if (IMPORT_RESPONSE_FIELDS.indexOf(fk) === -1) {
            errors.push("Response for \"" + key + "\" has unknown field \"" + fk + "\".");
          }
        }
        if (Object.prototype.hasOwnProperty.call(entry, "score") && entry.score !== null && entry.score !== undefined) {
          if (typeof entry.score !== "number" || !isFinite(entry.score) ||
              Math.floor(entry.score) !== entry.score || entry.score < 0 || entry.score > 4) {
            errors.push("Response for \"" + key + "\" has invalid score (expected an integer 0-4 or null).");
          }
        }
        if (Object.prototype.hasOwnProperty.call(entry, "notes") && typeof entry.notes !== "string") {
          errors.push("Response for \"" + key + "\" has invalid notes (expected a string).");
        }
        if (Object.prototype.hasOwnProperty.call(entry, "na") && typeof entry.na !== "boolean") {
          errors.push("Response for \"" + key + "\" has invalid na flag (expected a boolean).");
        }
        if (Object.prototype.hasOwnProperty.call(entry, "naJustification") && typeof entry.naJustification !== "string") {
          errors.push("Response for \"" + key + "\" has invalid naJustification (expected a string).");
        }
      }
    }
    // `computed` is informational per SPEC 3.2 and is always ignored here.
    return { ok: errors.length === 0, errors: errors, warnings: warnings, unknownIds: unknownIds };
  }

  // Convert a validated document into applyable { metadata, responses }.
  // Unknown IDs are dropped; `computed` is ignored and scores are left for
  // the caller to recompute via NIS2.scoring. Never throws.
  function buildImportState(doc, bank) {
    var src = isPlainObject(doc) ? doc : {};
    var known = collectKnownQuestionIds(bank);
    var metadata = normalizeMetadata(src.metadata, bank || null);
    var responses = {};
    var rawResponses = isPlainObject(src.responses) ? src.responses : {};
    for (var key in rawResponses) {
      if (!Object.prototype.hasOwnProperty.call(rawResponses, key)) {
        continue;
      }
      if (known && !Object.prototype.hasOwnProperty.call(known, key)) {
        continue;
      }
      if (!RESPONSE_ID_RE.test(key)) {
        continue;
      }
      var entry = normalizeEntry(rawResponses[key]);
      var original = rawResponses[key];
      var hasData = false;
      if (isPlainObject(original)) {
        hasData = Object.prototype.hasOwnProperty.call(original, "score") ||
          Object.prototype.hasOwnProperty.call(original, "notes") ||
          Object.prototype.hasOwnProperty.call(original, "na") ||
          Object.prototype.hasOwnProperty.call(original, "naJustification");
      }
      if (!hasData) {
        hasData = entry.score !== null || entry.notes !== "" || entry.na === true || entry.naJustification !== "";
      }
      if (hasData) {
        responses[String(key)] = entry;
      }
    }
    return { metadata: metadata, responses: responses };
  }

  // Top-level import entry point: parse, validate, convert. Pure and
  // non-destructive: it never touches localStorage, the DOM or the caller's
  // live state; the caller applies `result.state` only when `result.ok`.
  function importFromText(text, bank, options) {
    var opts = isPlainObject(options) ? options : {};
    var parsed = parseImportJson(text);
    if (!parsed.ok) {
      return { ok: false, doc: null, state: null, errors: [parsed.error], warnings: [], unknownIds: [] };
    }
    var checked = validateImportDocument(parsed.doc, bank || null, opts.currentVersion);
    if (!checked.ok) {
      return { ok: false, doc: parsed.doc, state: null, errors: checked.errors, warnings: checked.warnings, unknownIds: checked.unknownIds };
    }
    var state = null;
    try {
      state = buildImportState(parsed.doc, bank || null);
    } catch (err) {
      return { ok: false, doc: parsed.doc, state: null, errors: ["Could not read the report's answers. Current answers were left unchanged."], warnings: checked.warnings, unknownIds: checked.unknownIds };
    }
    return { ok: true, doc: parsed.doc, state: state, errors: [], warnings: checked.warnings, unknownIds: checked.unknownIds };
  }

  function importStatusText() {
    return "Import a previously exported JSON maturity report. Your current answers stay untouched until a valid file is applied.";
  }

  // Render the Import JSON controls (FR-I2). Options:
  // { getBank, doc, onImport, readFile, FileReaderImpl, currentVersion }.
  // Uses the File API + FileReader (works from file://). `readFile` is an
  // injectable (file, callback) override used by tests. Returns
  // { element, input, statusEl } or null. Never throws and never mutates the
  // live answers itself: `onImport(state, result)` runs only for valid files.
  function renderImportControls(host, options) {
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
    var wrap = makeEl(doc, "div", "nis2-import-controls");

    var label = doc.createElement("label");
    label.setAttribute("for", "nis2-import-file");
    setText(label, "Import JSON report");
    wrap.appendChild(label);

    var input = doc.createElement("input");
    input.setAttribute("type", "file");
    input.setAttribute("id", "nis2-import-file");
    input.setAttribute("name", "nis2-import-file");
    input.setAttribute("accept", ".json,application/json");
    wrap.appendChild(input);

    var status = makeEl(doc, "p", "nis2-import-status");
    status.setAttribute("aria-live", "polite");
    status.setAttribute("id", "nis2-import-status");
    setText(status, importStatusText());
    wrap.appendChild(status);

    function show(message) {
      setText(status, message);
    }

    function currentBank() {
      try {
        if (typeof opts.getBank === "function") {
          return opts.getBank();
        }
      } catch (errBank) {
        // Fall through to the global bank below.
      }
      return root.NIS2_ASSESSMENT || null;
    }

    function handleText(text, fileName) {
      var result = null;
      try {
        result = importFromText(text, currentBank(), { currentVersion: opts.currentVersion });
      } catch (err) {
        show("Import failed: could not read the report. Current answers were left unchanged.");
        return;
      }
      if (!result || result.ok !== true) {
        var failures = (result && result.errors) || ["could not read the report"];
        var first = String(failures[0] || "could not read the report");
        var extra = failures.length > 1 ? " (+" + String(failures.length - 1) + " more)" : "";
        show("Import failed: " + first + extra + " Current answers were left unchanged.");
        return;
      }
      var count = 0;
      try {
        count = Object.keys(result.state.responses).length;
      } catch (errCount) {
        count = 0;
      }
      var labelName = fileName ? String(fileName) : "report";
      var warnSuffix = result.warnings.length > 0 ? " Warnings: " + result.warnings.join(" ") : "";
      show("Imported " + labelName + ": " + String(count) + " answers applied." + warnSuffix);
      if (typeof opts.onImport === "function") {
        try {
          opts.onImport(result.state, result);
        } catch (errCb) {
          // Status line already reflects the import; never throw.
        }
      }
      try {
        input.value = "";
      } catch (errReset) {
        // Ignore when unsupported.
      }
      try {
        if (typeof input.setAttribute === "function") {
          input.setAttribute("value", "");
        }
      } catch (errAttr) {
        // Ignore when unsupported.
      }
    }

    function handleFile(file) {
      if (!file) {
        return;
      }
      var size = (file && typeof file.size === "number") ? file.size : null;
      if (size !== null && size > MAX_IMPORT_BYTES) {
        show("Import failed: file is larger than 2 MB (" + String(size) + " bytes); import rejected. Current answers were left unchanged.");
        return;
      }
      var name = (file && typeof file.name === "string" && file.name) ? file.name : "report";
      if (typeof opts.readFile === "function") {
        try {
          opts.readFile(file, function (err, text) {
            if (err) {
              show("Import failed: could not read the file. Current answers were left unchanged.");
              return;
            }
            handleText(text, name);
          });
        } catch (errRead) {
          show("Import failed: could not read the file. Current answers were left unchanged.");
        }
        return;
      }
      var ReaderImpl = opts.FileReaderImpl || root.FileReader || (typeof FileReader !== "undefined" ? FileReader : null);
      if (!ReaderImpl) {
        show("Import failed: file reading is not supported in this browser. Current answers were left unchanged.");
        return;
      }
      try {
        var reader = new ReaderImpl();
        reader.onload = function (event) {
          var text = null;
          try {
            text = event && event.target ? event.target.result : null;
          } catch (errEvent) {
            text = null;
          }
          if (typeof text !== "string") {
            try {
              text = reader.result;
            } catch (errResult) {
              text = null;
            }
          }
          if (typeof text !== "string") {
            show("Import failed: could not read the file. Current answers were left unchanged.");
            return;
          }
          handleText(text, name);
        };
        reader.onerror = function () {
          show("Import failed: could not read the file. Current answers were left unchanged.");
        };
        reader.readAsText(file);
      } catch (errNew) {
        show("Import failed: could not read the file. Current answers were left unchanged.");
      }
    }

    if (typeof input.addEventListener === "function") {
      input.addEventListener("change", function () {
        var file = null;
        try {
          if (input.files && input.files.length > 0) {
            file = input.files[0];
          }
        } catch (errFiles) {
          file = null;
        }
        // Test doubles inject the file directly when .files is unavailable.
        if (!file && opts.testFile) {
          file = opts.testFile;
        }
        handleFile(file);
      });
    }
    host.appendChild(wrap);
    return { element: wrap, input: input, statusEl: status };
  }

  function baselineDefaultStatusText() {
    return "Import a previous report as a baseline to overlay it on the chart. Your current answers stay untouched.";
  }

  function baselineSetStatusText(sourceName, baselineState, result) {
    var labelName = sourceName ? String(sourceName) : "report";
    var org = "";
    try {
      org = baselineState && baselineState.metadata && typeof baselineState.metadata.organization === "string"
        ? baselineState.metadata.organization
        : "";
    } catch (err) {
      org = "";
    }
    var datePart = "";
    try {
      datePart = datePartFromExportedAt(baselineState && baselineState.exportedAt);
    } catch (err2) {
      datePart = "";
    }
    var count = 0;
    try {
      count = baselineState && baselineState.responses ? Object.keys(baselineState.responses).length : 0;
    } catch (err3) {
      count = 0;
    }
    var head = "Baseline set: " + labelName;
    var detail = [];
    if (org) {
      detail.push(org);
    }
    if (datePart) {
      detail.push(datePart);
    }
    detail.push(String(count) + " answers");
    head += " (" + detail.join(", ") + "). Change shows current minus baseline.";
    var warnings = (result && Array.isArray(result.warnings)) ? result.warnings : [];
    if (warnings.length > 0) {
      head += " Warnings: " + warnings.join(" ");
    }
    return head;
  }

  // Render the Baseline import controls (FR-I3, NIS-033). Options:
  // { getBank, doc, onBaseline, onClear, readFile, FileReaderImpl,
  //   currentVersion, testFile }. Works like the main import but never
  // touches the live answers: `onBaseline(baselineState, result)` runs only
  // for valid files, where baselineState is { metadata, responses,
  // exportedAt, sourceName }. `onClear()` runs when the baseline is
  // cleared. Returns { element, input, clearButton, statusEl } or null.
  function renderBaselineControls(host, options) {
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
    var wrap = makeEl(doc, "div", "nis2-baseline-controls");

    var label = doc.createElement("label");
    label.setAttribute("for", "nis2-baseline-file");
    setText(label, "Import baseline report");
    wrap.appendChild(label);

    var input = doc.createElement("input");
    input.setAttribute("type", "file");
    input.setAttribute("id", "nis2-baseline-file");
    input.setAttribute("name", "nis2-baseline-file");
    input.setAttribute("accept", ".json,application/json");
    wrap.appendChild(input);

    var clearButton = doc.createElement("button");
    clearButton.setAttribute("type", "button");
    clearButton.setAttribute("id", "nis2-baseline-clear");
    setText(clearButton, "Clear baseline");
    wrap.appendChild(clearButton);

    var status = makeEl(doc, "p", "nis2-baseline-status");
    status.setAttribute("aria-live", "polite");
    status.setAttribute("id", "nis2-baseline-status");
    setText(status, baselineDefaultStatusText());
    wrap.appendChild(status);

    function show(message) {
      setText(status, message);
    }

    function currentBank() {
      try {
        if (typeof opts.getBank === "function") {
          return opts.getBank();
        }
      } catch (errBank) {
        // Fall through to the global bank below.
      }
      return root.NIS2_ASSESSMENT || null;
    }

    function handleText(text, fileName) {
      var result = null;
      try {
        result = importFromText(text, currentBank(), { currentVersion: opts.currentVersion });
      } catch (err) {
        show("Baseline import failed: could not read the report. Current answers and baseline were left unchanged.");
        return;
      }
      if (!result || result.ok !== true) {
        var failures = (result && result.errors) || ["could not read the report"];
        var first = String(failures[0] || "could not read the report");
        var extra = failures.length > 1 ? " (+" + String(failures.length - 1) + " more)" : "";
        show("Baseline import failed: " + first + extra + " Current answers and baseline were left unchanged.");
        return;
      }
      var baselineState = {
        metadata: result.state.metadata,
        responses: result.state.responses,
        exportedAt: result.doc ? result.doc.exportedAt : null,
        sourceName: fileName ? String(fileName) : "report"
      };
      show(baselineSetStatusText(fileName, baselineState, result));
      if (typeof opts.onBaseline === "function") {
        try {
          opts.onBaseline(baselineState, result);
        } catch (errCb) {
          // Status line already reflects the baseline; never throw.
        }
      }
      try {
        input.value = "";
      } catch (errReset) {
        // Ignore when unsupported.
      }
      try {
        if (typeof input.setAttribute === "function") {
          input.setAttribute("value", "");
        }
      } catch (errAttr) {
        // Ignore when unsupported.
      }
    }

    function handleFile(file) {
      if (!file) {
        return;
      }
      var size = (file && typeof file.size === "number") ? file.size : null;
      if (size !== null && size > MAX_IMPORT_BYTES) {
        show("Baseline import failed: file is larger than 2 MB (" + String(size) + " bytes); import rejected. Current answers and baseline were left unchanged.");
        return;
      }
      var name = (file && typeof file.name === "string" && file.name) ? file.name : "report";
      if (typeof opts.readFile === "function") {
        try {
          opts.readFile(file, function (err, text) {
            if (err) {
              show("Baseline import failed: could not read the file. Current answers and baseline were left unchanged.");
              return;
            }
            handleText(text, name);
          });
        } catch (errRead) {
          show("Baseline import failed: could not read the file. Current answers and baseline were left unchanged.");
        }
        return;
      }
      var ReaderImpl = opts.FileReaderImpl || root.FileReader || (typeof FileReader !== "undefined" ? FileReader : null);
      if (!ReaderImpl) {
        show("Baseline import failed: file reading is not supported in this browser. Current answers and baseline were left unchanged.");
        return;
      }
      try {
        var reader = new ReaderImpl();
        reader.onload = function (event) {
          var text = null;
          try {
            text = event && event.target ? event.target.result : null;
          } catch (errEvent) {
            text = null;
          }
          if (typeof text !== "string") {
            try {
              text = reader.result;
            } catch (errResult) {
              text = null;
            }
          }
          if (typeof text !== "string") {
            show("Baseline import failed: could not read the file. Current answers and baseline were left unchanged.");
            return;
          }
          handleText(text, name);
        };
        reader.onerror = function () {
          show("Baseline import failed: could not read the file. Current answers and baseline were left unchanged.");
        };
        reader.readAsText(file);
      } catch (errNew) {
        show("Baseline import failed: could not read the file. Current answers and baseline were left unchanged.");
      }
    }

    if (typeof input.addEventListener === "function") {
      input.addEventListener("change", function () {
        var file = null;
        try {
          if (input.files && input.files.length > 0) {
            file = input.files[0];
          }
        } catch (errFiles) {
          file = null;
        }
        if (!file && opts.testFile) {
          file = opts.testFile;
        }
        handleFile(file);
      });
    }
    if (typeof clearButton.addEventListener === "function") {
      clearButton.addEventListener("click", function () {
        try {
          input.value = "";
        } catch (errClear) {
          // Ignore when unsupported.
        }
        try {
          if (typeof input.setAttribute === "function") {
            input.setAttribute("value", "");
          }
        } catch (errAttr2) {
          // Ignore when unsupported.
        }
        show(baselineDefaultStatusText());
        if (typeof opts.onClear === "function") {
          try {
            opts.onClear();
          } catch (errCb2) {
            // Status line already reset; never throw.
          }
        }
      });
    }
    host.appendChild(wrap);
    return { element: wrap, input: input, clearButton: clearButton, statusEl: status };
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
    renderExportControls: renderExportControls,
    MAX_IMPORT_BYTES: MAX_IMPORT_BYTES,
    parseSemver: parseSemver,
    checkExportVersion: checkExportVersion,
    parseImportJson: parseImportJson,
    validateImportDocument: validateImportDocument,
    buildImportState: buildImportState,
    importFromText: importFromText,
    importStatusText: importStatusText,
    renderImportControls: renderImportControls,
    baselineDefaultStatusText: baselineDefaultStatusText,
    baselineSetStatusText: baselineSetStatusText,
    renderBaselineControls: renderBaselineControls
  };
})(typeof window !== "undefined" ? window : globalThis);

if (typeof module !== "undefined") {
  module.exports = (typeof window !== "undefined" ? window : globalThis).NIS2;
}
