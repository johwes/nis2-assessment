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

  // NIS-082: block prototype-pollution keys in imported answer maps.
  // "__proto__" matches RESPONSE_ID_RE, so an explicit guard is required.
  // All answer-map writers and readers must go through this check; the
  // objects stay plain {} so JSON round-trips and deepEqual tests are
  // unaffected. Never throws. (String comparison on purpose: an object
  // literal cannot hold an own "__proto__" key, so a lookup table would miss.)
  function isSafeResponseKey(key) {
    if (typeof key !== "string") {
      return false;
    }
    if (key === "__proto__" || key === "constructor" || key === "prototype") {
      return false;
    }
    return true;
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
        if (!isSafeResponseKey(key)) {
          continue;
        }
        out[String(key)] = normalizeEntry(raw[key]);
      }
    }
    return out;
  }

  // --- NIS-090 multi-instance profiles (export 1.3.0) ------------------------
  // Per-instance buckets may carry unknown:true (Don't know / Needs
  // follow-up). Top-level merged responses never carry unknown (1.2.0
  // safety). Merge delegates to NIS2.profiles when loaded, else a local
  // weakest-link/mean fallback so state.js stays dependency-free in tests.

  var MERGE_STRATEGIES = ["weakest-link", "mean"];
  var DEFAULT_MERGE_STRATEGY = "weakest-link";
  var NOTE_PER_INSTANCE_MAX = 280;
  var INSTANCE_ID_RE = /^[A-Za-z0-9][A-Za-z0-9_-]*$/;

  var MAX_IMPORT_BYTES = 2 * 1024 * 1024;
  var SEMVER_RE = /^[0-9]+\.[0-9]+\.[0-9]+$/;
  var RESPONSE_ID_RE = /^[A-Za-z0-9][A-Za-z0-9_-]*$/;
  var IMPORT_RESPONSE_FIELDS = ["score", "notes", "na", "naJustification"];
  // NIS-090: instance buckets may additionally carry unknown:true
  // (Don't know / Needs follow-up). Top-level responses must never carry
  // unknown (1.2.0 compatibility): two $defs in export.schema.json.
  var IMPORT_INSTANCE_RESPONSE_FIELDS = ["score", "notes", "na", "naJustification", "unknown"];

  function normalizeMergeStrategy(value) {
    return value === "mean" ? "mean" : "weakest-link";
  }

  function normalizeInstanceEntry(entry) {
    if (typeof NIS2.profiles !== "undefined" && NIS2.profiles && typeof NIS2.profiles.normalizeInstanceEntry === "function") {
      try {
        return NIS2.profiles.normalizeInstanceEntry(entry);
      } catch (err) {
        // Fall through to the local normaliser below.
      }
    }
    if (typeof entry === "number" && entry >= 0 && entry <= 4 && Math.floor(entry) === entry) {
      return { score: entry, notes: "", na: false, naJustification: "", unknown: false };
    }
    if (!isPlainObject(entry)) {
      return { score: null, notes: "", na: false, naJustification: "", unknown: false };
    }
    var score = entry.score;
    if (typeof score !== "number" || score < 0 || score > 4 || Math.floor(score) !== score) {
      score = null;
    }
    return {
      score: score,
      notes: typeof entry.notes === "string" ? entry.notes : "",
      na: entry.na === true,
      naJustification: typeof entry.naJustification === "string" ? entry.naJustification : "",
      unknown: entry.unknown === true
    };
  }

  function truncateNoteLocal(text) {
    var s = typeof text === "string" ? text : "";
    if (s.length <= NOTE_PER_INSTANCE_MAX) {
      return s;
    }
    var cut = s.slice(0, NOTE_PER_INSTANCE_MAX);
    var lastSpace = cut.lastIndexOf(" ");
    if (lastSpace > NOTE_PER_INSTANCE_MAX * 0.6) {
      cut = cut.slice(0, lastSpace);
    }
    return cut.replace(/[\s.,;:]+$/, "") + "… (truncated)";
  }

  function localMergeInstances(instances, strategy) {
    var mode = normalizeMergeStrategy(strategy);
    var list = Array.isArray(instances) ? instances : [];
    var byQuestion = {};
    for (var k = 0; k < list.length; k++) {
      var inst = list[k] || {};
      var responses = isPlainObject(inst.responses) ? inst.responses : {};
      var label = typeof inst.name === "string" && inst.name ? inst.name : (inst.instanceId || ("instance-" + k));
      for (var qid in responses) {
        if (!Object.prototype.hasOwnProperty.call(responses, qid)) {
          continue;
        }
        var raw = responses[qid];
        var hasData = isPlainObject(raw)
          ? (Object.prototype.hasOwnProperty.call(raw, "score") ||
            Object.prototype.hasOwnProperty.call(raw, "notes") ||
            Object.prototype.hasOwnProperty.call(raw, "na") ||
            Object.prototype.hasOwnProperty.call(raw, "naJustification") ||
            Object.prototype.hasOwnProperty.call(raw, "unknown"))
          : (typeof raw === "number");
        if (!hasData) {
          continue;
        }
        if (!byQuestion[qid]) {
          byQuestion[qid] = [];
        }
        byQuestion[qid].push({ instanceId: inst.instanceId || "", name: label, entry: normalizeInstanceEntry(raw) });
      }
    }
    var merged = {};
    var unknownIds = [];
    var divergences = {};
    for (var q in byQuestion) {
      if (!Object.prototype.hasOwnProperty.call(byQuestion, q)) {
        continue;
      }
      var answers = byQuestion[q];
      var numerics = [];
      var naCount = 0;
      for (var a = 0; a < answers.length; a++) {
        var e = answers[a].entry;
        if (e.unknown === true && e.na !== true && e.score === null) {
          continue;
        } else if (e.na === true) {
          naCount++;
        } else if (typeof e.score === "number") {
          numerics.push({ score: e.score, name: answers[a].name, instanceId: answers[a].instanceId });
        }
      }
      var unknownOnly = (numerics.length === 0 && naCount !== answers.length);
      if (numerics.length > 0) {
        var scores = numerics.map(function (n) { return n.score; });
        var value = mode === "mean"
          ? Math.round(scores.reduce(function (s, v) { return s + v; }, 0) / scores.length)
          : Math.min.apply(null, scores);
        if (value < 0) { value = 0; }
        if (value > 4) { value = 4; }
        var parts = [];
        for (var p = 0; p < answers.length; p++) {
          var note = typeof answers[p].entry.notes === "string" ? answers[p].entry.notes.replace(/^\s+|\s+$/g, "") : "";
          if (note) {
            parts.push("[" + answers[p].name + "] " + truncateNoteLocal(note));
          }
        }
        var out = { score: value };
        if (parts.length > 0) {
          out.notes = parts.join(" ");
        }
        merged[q] = out;
        var min = Math.min.apply(null, scores);
        var max = Math.max.apply(null, scores);
        if (min !== max) {
          divergences[q] = { min: min, max: max, count: numerics.length, perInstance: numerics };
        }
        continue;
      }
      if (naCount > 0 && naCount === answers.length) {
        var just = "";
        for (var j = 0; j < answers.length; j++) {
          if (answers[j].entry.naJustification) {
            just = answers[j].entry.naJustification;
            break;
          }
        }
        var naOut = { score: null, na: true };
        if (just) {
          naOut.naJustification = just;
        }
        merged[q] = naOut;
        continue;
      }
      if (unknownOnly) {
        unknownIds.push(q);
      }
    }
    unknownIds.sort();
    return { merged: merged, unknownIds: unknownIds, divergences: divergences };
  }

  function mergeProfileInstances(instances, strategy) {
    if (NIS2.profiles && typeof NIS2.profiles.mergeInstances === "function") {
      try {
        return NIS2.profiles.mergeInstances(instances, strategy);
      } catch (err) {
        // Fall through to the local implementation below.
      }
    }
    return localMergeInstances(instances, strategy);
  }

  function normalizeProfileInstances(raw, bank) {
    var known = null;
    try {
      known = collectKnownQuestionIds(bank || null);
    } catch (err) {
      known = null;
    }
    if (!Array.isArray(raw)) {
      return [];
    }
    var out = [];
    var seen = {};
    for (var i = 0; i < raw.length; i++) {
      var inst = raw[i];
      if (!isPlainObject(inst) || typeof inst.instanceId !== "string" || !INSTANCE_ID_RE.test(inst.instanceId)) {
        continue;
      }
      if (!isSafeResponseKey(inst.instanceId)) {
        continue;
      }
      if (seen[inst.instanceId]) {
        continue;
      }
      seen[inst.instanceId] = true;
      var responses = {};
      var srcResp = isPlainObject(inst.responses) ? inst.responses : {};
      for (var key in srcResp) {
        if (!Object.prototype.hasOwnProperty.call(srcResp, key)) {
          continue;
        }
        if (!isSafeResponseKey(key) || !RESPONSE_ID_RE.test(key)) {
          continue;
        }
        if (known && !Object.prototype.hasOwnProperty.call(known, key)) {
          continue;
        }
        var entry = normalizeInstanceEntry(srcResp[key]);
        var original = srcResp[key];
        var hasData = isPlainObject(original)
          ? (Object.prototype.hasOwnProperty.call(original, "score") ||
            Object.prototype.hasOwnProperty.call(original, "notes") ||
            Object.prototype.hasOwnProperty.call(original, "na") ||
            Object.prototype.hasOwnProperty.call(original, "naJustification") ||
            Object.prototype.hasOwnProperty.call(original, "unknown"))
          : (typeof original === "number");
        if (hasData) {
          responses[String(key)] = entry;
        }
      }
      var built = {
        instanceId: inst.instanceId,
        profileId: typeof inst.profileId === "string" && inst.profileId ? inst.profileId : "app-devsecops",
        name: typeof inst.name === "string" && inst.name ? inst.name : inst.instanceId,
        responses: responses
      };
      if (typeof inst.updatedAt === "string" && inst.updatedAt) {
        built.updatedAt = inst.updatedAt;
      }
      out.push(built);
    }
    return out;
  }

  // Strict instanceId-matched merge: update or append without wiping others.
  function mergeImportedInstance(currentInstances, importedInstance) {
    if (NIS2.profiles && typeof NIS2.profiles.mergeImportedInstance === "function") {
      try {
        return NIS2.profiles.mergeImportedInstance(currentInstances, importedInstance);
      } catch (err) {
        // Fall through.
      }
    }
    var current = Array.isArray(currentInstances) ? currentInstances.slice() : [];
    if (!isPlainObject(importedInstance) || typeof importedInstance.instanceId !== "string" || !importedInstance.instanceId) {
      return current;
    }
    var idx = -1;
    for (var i = 0; i < current.length; i++) {
      if (current[i] && current[i].instanceId === importedInstance.instanceId) {
        idx = i;
        break;
      }
    }
    var copy = {
      instanceId: importedInstance.instanceId,
      profileId: typeof importedInstance.profileId === "string" ? importedInstance.profileId : "",
      name: typeof importedInstance.name === "string" ? importedInstance.name : importedInstance.instanceId,
      responses: isPlainObject(importedInstance.responses) ? JSON.parse(JSON.stringify(importedInstance.responses)) : {}
    };
    if (typeof importedInstance.updatedAt === "string") {
      copy.updatedAt = importedInstance.updatedAt;
    }
    if (idx === -1) {
      current.push(copy);
    } else {
      current[idx] = copy;
    }
    return current;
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
    var out = {
      version: STATE_VERSION,
      savedAt: new Date().toISOString(),
      metadata: normalizeMetadata(src.metadata, bank || null),
      responses: normalizeResponses(src.responses)
    };
    var instances = normalizeProfileInstances(src.profileInstances, bank || null);
    if (instances.length > 0) {
      out.profileInstances = instances;
      out.mergeStrategy = normalizeMergeStrategy(src.mergeStrategy);
    }
    var treatment = normalizeTreatment(src.treatment);
    if (treatment) {
      out.treatment = treatment;
    }
    return out;
  }

  var TREATMENT_DECISIONS = ["", "mitigate", "accept", "deferred"];

  function normalizeTreatmentEntry(raw) {
    if (!isPlainObject(raw)) {
      return null;
    }
    var dec = typeof raw.decision === "string" && TREATMENT_DECISIONS.indexOf(raw.decision) !== -1
      ? raw.decision
      : "";
    var out = {
      decision: dec,
      riskStatement: typeof raw.riskStatement === "string" ? raw.riskStatement : "",
      compensatingControls: typeof raw.compensatingControls === "string" ? raw.compensatingControls : "",
      owner: typeof raw.owner === "string" ? raw.owner : "",
      dueDate: typeof raw.dueDate === "string" ? raw.dueDate : "",
      approver: typeof raw.approver === "string" ? raw.approver : "",
      approvalDate: typeof raw.approvalDate === "string" ? raw.approvalDate : ""
    };
    if (out.decision === "" && out.riskStatement === "" && out.compensatingControls === "" &&
        out.owner === "" && out.dueDate === "" && out.approver === "" && out.approvalDate === "") {
      return null;
    }
    return out;
  }

  function hasTreatmentContent(t) {
    if (!isPlainObject(t)) {
      return false;
    }
    var h = isPlainObject(t.header) ? t.header : {};
    var s = isPlainObject(t.signOff) ? t.signOff : {};
    var e = isPlainObject(t.entries) ? t.entries : {};
    if (h.methodology || h.scope || h.assessmentDate || h.exportVersion) {
      return true;
    }
    if (s.approverName || s.signature || s.approvalDate || s.nextReviewDue) {
      return true;
    }
    for (var k in e) {
      if (Object.prototype.hasOwnProperty.call(e, k)) {
        return true;
      }
    }
    return false;
  }

  function normalizeTreatment(raw) {
    if (!isPlainObject(raw)) {
      return null;
    }
    var rh = isPlainObject(raw.header) ? raw.header : {};
    var rs = isPlainObject(raw.signOff) ? raw.signOff : {};
    var re = isPlainObject(raw.entries) ? raw.entries : {};
    var header = {
      methodology: typeof rh.methodology === "string" ? rh.methodology : "",
      scope: typeof rh.scope === "string" ? rh.scope : "",
      assessmentDate: typeof rh.assessmentDate === "string" ? rh.assessmentDate : "",
      exportVersion: typeof rh.exportVersion === "string" ? rh.exportVersion : ""
    };
    var signOff = {
      approverName: typeof rs.approverName === "string" ? rs.approverName : "",
      signature: typeof rs.signature === "string" ? rs.signature : "",
      approvalDate: typeof rs.approvalDate === "string" ? rs.approvalDate : "",
      nextReviewDue: typeof rs.nextReviewDue === "string" ? rs.nextReviewDue : ""
    };
    var entries = {};
    for (var key in re) {
      if (!Object.prototype.hasOwnProperty.call(re, key)) {
        continue;
      }
      if (!isSafeResponseKey(key) || !RESPONSE_ID_RE.test(key)) {
        continue;
      }
      var ne = normalizeTreatmentEntry(re[key]);
      if (ne) {
        entries[String(key)] = ne;
      }
    }
    var out = { header: header, signOff: signOff, entries: entries };
    return hasTreatmentContent(out) ? out : null;
  }

  function saveTreatment(treatment, storage, bank) {
    var existing = load(storage, bank);
    if (!existing) {
      return false;
    }
    var norm = normalizeTreatment(treatment);
    if (norm) {
      existing.treatment = norm;
    } else {
      delete existing.treatment;
    }
    return save(existing, storage, bank);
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
    var loaded = {
      metadata: normalizeMetadata(parsed.metadata, bank || null),
      responses: normalizeResponses(parsed.responses),
      savedAt: typeof parsed.savedAt === "string" ? parsed.savedAt : null
    };
    var instances = normalizeProfileInstances(parsed.profileInstances, bank || null);
    if (instances.length > 0) {
      loaded.profileInstances = instances;
      loaded.mergeStrategy = normalizeMergeStrategy(parsed.mergeStrategy);
    }
    var treatment = normalizeTreatment(parsed.treatment);
    if (treatment) {
      loaded.treatment = treatment;
    }
    return loaded;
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

  var EXPORT_VERSION = "1.3.0";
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
  // { metadata, responses } plus optional NIS-090 { profileInstances,
  // mergeStrategy }. `computed` is always recomputed from `responses`
  // (callers' stored diffs are ignored per SPEC 3.2). When profileInstances
  // are present, top-level responses are the merged view (never carrying
  // unknown) so 1.2.0 consumers keep working.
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
    var strategy = normalizeMergeStrategy(src.mergeStrategy);
    var instances = normalizeProfileInstances(src.profileInstances, bank || null);
    var normalized;
    if (instances.length > 0) {
      var mergedResult = mergeProfileInstances(instances, strategy);
      normalized = normalizeResponses(mergedResult.merged);
    } else {
      normalized = normalizeResponses(src.responses);
    }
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
    var doc = {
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
    // NIS-090: full-bundle export keeps lossless per-instance buckets plus
    // the merged top-level view (1.2.0-compatible, never carries unknown).
    if (instances.length > 0) {
      var outInstances = [];
      for (var oi = 0; oi < instances.length; oi++) {
        var oInst = instances[oi] || {};
        var oResp = {};
        var oSrc = isPlainObject(oInst.responses) ? oInst.responses : {};
        for (var ok in oSrc) {
          if (!Object.prototype.hasOwnProperty.call(oSrc, ok)) {
            continue;
          }
          var norm = normalizeInstanceEntry(oSrc[ok]);
          var orig = oSrc[ok];
          var hasD = isPlainObject(orig)
            ? (Object.prototype.hasOwnProperty.call(orig, "score") ||
              Object.prototype.hasOwnProperty.call(orig, "notes") ||
              Object.prototype.hasOwnProperty.call(orig, "na") ||
              Object.prototype.hasOwnProperty.call(orig, "naJustification") ||
              Object.prototype.hasOwnProperty.call(orig, "unknown"))
            : (typeof orig === "number");
          if (!hasD) {
            continue;
          }
          var eOut = { score: norm.score };
          if (norm.notes !== "") {
            eOut.notes = norm.notes;
          }
          if (norm.na === true) {
            eOut.na = true;
          }
          if (norm.naJustification !== "") {
            eOut.naJustification = norm.naJustification;
          }
          if (norm.unknown === true) {
            eOut.unknown = true;
          }
          oResp[ok] = eOut;
        }
        var builtInst = {
          instanceId: oInst.instanceId,
          profileId: oInst.profileId,
          name: oInst.name,
          responses: oResp
        };
        if (typeof oInst.updatedAt === "string") {
          builtInst.updatedAt = oInst.updatedAt;
        }
        outInstances.push(builtInst);
      }
      doc.profileInstances = outInstances;
      doc.mergeStrategy = strategy;
    }
    var exportTreatment = normalizeTreatment(src.treatment);
    if (exportTreatment) {
      doc.treatment = exportTreatment;
    }
    return doc;
  }

  // NIS-090: single-instance handoff. Top-level responses carry that
  // instance's answers minus unknown (1.2.0 safety); profileInstances holds
  // the one bucket with unknown preserved.
  function buildSingleInstanceExport(bank, metadataInput, instance, options) {
    var list = instance ? [instance] : [];
    var normList = normalizeProfileInstances(list, bank || null);
    if (normList.length === 0) {
      return buildExportDocument(bank, { metadata: metadataInput, responses: {} }, options);
    }
    return buildExportDocument(bank, {
      metadata: metadataInput,
      responses: {},
      profileInstances: normList,
      mergeStrategy: (options && options.mergeStrategy) || DEFAULT_MERGE_STRATEGY
    }, options);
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

  // --- NIS-035 export versioning and migration notes (SPEC 3.2, SPEC 8) -----
  // Short, vendor-neutral history of the interchange format. Kept in code
  // (not fetched) so it works from file:// (SPEC 2.5). The full policy and
  // per-release notes live in docs/export-versioning.md.
  var EXPORT_VERSION_HISTORY = [
    {
      series: "1.0",
      version: "1.0.0",
      note: "Initial interchange format (SPEC 3.2): exportVersion, assessmentSchemaVersion, exportedAt, metadata, responses and optional computed."
    },
    {
      series: "1.1",
      version: "1.1.0",
      note: "Minor revision: same contract. Older 1.1.x reports import with a warning; unknown question IDs are ignored and scores are recomputed from responses."
    },
    {
      series: "1.2",
      version: "1.2.0",
      note: "Same contract. Older 1.x reports import with a warning; newer 1.x reports import with a warning and unknown IDs are ignored."
    },
    {
      series: "1.3",
      version: "1.3.0",
      note: "Adds optional profileInstances (per-team buckets with unknown support) and mergeStrategy (weakest-link|mean). Top-level responses stay 1.2.0-compatible (never carry unknown); omitted unknown items are listed for follow-up."
    }
  ];

  // Human-readable migration note for a report version relative to the
  // supported version. Pure, never throws, never touches storage or the DOM.
  // Returns a short string, or null when no note applies (same minor/patch
  // series, or an unparsable version).
  function migrationNoteForVersion(docVersion, currentVersion) {
    var current = typeof currentVersion === "string" && currentVersion ? currentVersion : EXPORT_VERSION;
    var docParts = null;
    var curParts = null;
    try {
      docParts = parseSemver(docVersion);
      curParts = parseSemver(current);
    } catch (err) {
      return null;
    }
    if (!docParts || !curParts) {
      return null;
    }
    if (docParts.major !== curParts.major) {
      return "Migration note: major version " + String(docParts.major) + ".x is not compatible with supported major version " +
        String(curParts.major) + ".x. Export a new report from a compatible survey version; this file was left unchanged.";
    }
    if (docParts.minor === curParts.minor) {
      return null;
    }
    if (docParts.minor < curParts.minor) {
      return "Migration note: report version " + String(docVersion).replace(/^\s+|\s+$/g, "") +
        " is older than supported version " + current +
        ". It imports with a warning; unknown question IDs are ignored and scores are recomputed from the report's answers.";
    }
    return "Migration note: report version " + String(docVersion).replace(/^\s+|\s+$/g, "") +
      " is newer than supported version " + current +
      ". It imports with a warning; answers for questions this survey does not know are ignored. Update the survey for full coverage.";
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
          String(curParts.major) + "). Please export a new report from a compatible survey version." +
          " " + migrationNoteForVersion(docVersion, current),
        warnings: []
      };
    }
    if (docParts.minor !== curParts.minor) {
      var note = migrationNoteForVersion(docVersion, current);
      var warning = "Report version " + String(docVersion) + " differs from supported version " + current +
        "; imported with a warning. Scores were recomputed from the report's answers.";
      if (note) {
        warning += " " + note;
      }
      return {
        ok: true,
        error: null,
        warnings: [warning]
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
          if (isSafeResponseKey(questions[i].id)) {
            known[questions[i].id] = true;
          }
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
        if (!isSafeResponseKey(key)) {
          errors.push("Invalid question ID \"" + key + "\" (reserved key).");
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
    // NIS-090: optional profileInstances (validated strictly by instanceId,
    // unknown allowed only here) and mergeStrategy.
    if (Object.prototype.hasOwnProperty.call(doc, "profileInstances") && doc.profileInstances !== undefined && doc.profileInstances !== null) {
      if (!Array.isArray(doc.profileInstances)) {
        errors.push("\"profileInstances\" must be an array of team answer buckets.");
      } else {
        var seenInst = {};
        for (var pi = 0; pi < doc.profileInstances.length; pi++) {
          var inst = doc.profileInstances[pi];
          var where = "profileInstances[" + pi + "]";
          if (!isPlainObject(inst)) {
            errors.push(where + " must be an object with instanceId, profileId and responses.");
            continue;
          }
          if (typeof inst.instanceId !== "string" || !RESPONSE_ID_RE.test(inst.instanceId) || !isSafeResponseKey(inst.instanceId)) {
            errors.push(where + ".instanceId is invalid (expected letters, digits, \"-\" or \"_\").");
            continue;
          }
          if (Object.prototype.hasOwnProperty.call(seenInst, inst.instanceId)) {
            errors.push("Duplicate instanceId \"" + inst.instanceId + "\" in profileInstances.");
            continue;
          }
          seenInst[inst.instanceId] = true;
          if (typeof inst.profileId !== "string" || !inst.profileId) {
            errors.push(where + ".profileId must be a non-empty string.");
          }
          if (Object.prototype.hasOwnProperty.call(inst, "name") && typeof inst.name !== "string") {
            errors.push(where + ".name must be a string.");
          }
          if (Object.prototype.hasOwnProperty.call(inst, "updatedAt") && !isValidDateTimeString(inst.updatedAt)) {
            errors.push(where + ".updatedAt must be an ISO date-time string.");
          }
          if (!isPlainObject(inst.responses)) {
            errors.push(where + ".responses must be an object mapping question IDs to answers.");
            continue;
          }
          for (var ik in inst.responses) {
            if (!Object.prototype.hasOwnProperty.call(inst.responses, ik)) {
              continue;
            }
            if (!isSafeResponseKey(ik) || !RESPONSE_ID_RE.test(ik)) {
              errors.push(where + " has invalid question ID \"" + ik + "\".");
              continue;
            }
            if (known && !Object.prototype.hasOwnProperty.call(known, ik)) {
              if (unknownIds.indexOf(ik) === -1) {
                unknownIds.push(ik);
                warnings.push("Unknown question \"" + ik + "\" was ignored (not in this survey version).");
              }
              continue;
            }
            var iEntry = inst.responses[ik];
            if (!isPlainObject(iEntry)) {
              errors.push(where + " response for \"" + ik + "\" must be an object.");
              continue;
            }
            for (var ifk in iEntry) {
              if (!Object.prototype.hasOwnProperty.call(iEntry, ifk)) {
                continue;
              }
              if (IMPORT_INSTANCE_RESPONSE_FIELDS.indexOf(ifk) === -1) {
                errors.push(where + " response for \"" + ik + "\" has unknown field \"" + ifk + "\".");
              }
            }
            if (Object.prototype.hasOwnProperty.call(iEntry, "score") && iEntry.score !== null && iEntry.score !== undefined) {
              if (typeof iEntry.score !== "number" || !isFinite(iEntry.score) ||
                  Math.floor(iEntry.score) !== iEntry.score || iEntry.score < 0 || iEntry.score > 4) {
                errors.push(where + " response for \"" + ik + "\" has invalid score (expected an integer 0-4 or null).");
              }
            }
            if (Object.prototype.hasOwnProperty.call(iEntry, "unknown") && typeof iEntry.unknown !== "boolean") {
              errors.push(where + " response for \"" + ik + "\" has invalid unknown flag (expected a boolean).");
            }
          }
        }
      }
    }
    if (Object.prototype.hasOwnProperty.call(doc, "mergeStrategy") && doc.mergeStrategy !== undefined && doc.mergeStrategy !== null) {
      if (doc.mergeStrategy !== "weakest-link" && doc.mergeStrategy !== "mean") {
        errors.push("\"mergeStrategy\" must be \"weakest-link\" or \"mean\".");
      }
    }
    // Optional ENISA 2.1 Risk Treatment Summary (additive, never breaks older imports).
    if (Object.prototype.hasOwnProperty.call(doc, "treatment") && doc.treatment !== undefined && doc.treatment !== null) {
      if (!isPlainObject(doc.treatment)) {
        errors.push("\"treatment\" must be an object with optional header, signOff and entries.");
      } else {
        var tr = doc.treatment;
        if (Object.prototype.hasOwnProperty.call(tr, "header") && tr.header !== undefined && !isPlainObject(tr.header)) {
          errors.push("\"treatment.header\" must be an object.");
        }
        if (Object.prototype.hasOwnProperty.call(tr, "signOff") && tr.signOff !== undefined && !isPlainObject(tr.signOff)) {
          errors.push("\"treatment.signOff\" must be an object.");
        }
        if (Object.prototype.hasOwnProperty.call(tr, "entries") && tr.entries !== undefined) {
          if (!isPlainObject(tr.entries)) {
            errors.push("\"treatment.entries\" must be an object keyed by question ID.");
          } else {
            for (var tk in tr.entries) {
              if (!Object.prototype.hasOwnProperty.call(tr.entries, tk)) {
                continue;
              }
              if (!isSafeResponseKey(tk) || !RESPONSE_ID_RE.test(tk)) {
                errors.push("Invalid question ID \"" + tk + "\" in treatment.entries.");
                continue;
              }
              var te = tr.entries[tk];
              if (!isPlainObject(te)) {
                errors.push("treatment.entries[\"" + tk + "\"] must be an object.");
                continue;
              }
              if (Object.prototype.hasOwnProperty.call(te, "decision") &&
                  TREATMENT_DECISIONS.indexOf(te.decision) === -1) {
                errors.push("treatment.entries[\"" + tk + "\"].decision must be \"\", \"mitigate\", \"accept\", or \"deferred\".");
              }
            }
          }
        }
      }
    }
    // `computed` is informational per SPEC 3.2 and is always ignored here.
    return { ok: errors.length === 0, errors: errors, warnings: warnings, unknownIds: unknownIds };
  }

  // Convert a validated document into applyable { metadata, responses }.
  // Unknown IDs are dropped; `computed` is ignored and scores are left for
  // the caller to recompute via NIS2.scoring. Never throws.
  // NIS-090: also returns normalized profileInstances + mergeStrategy so
  // multi-team buckets survive a round-trip without overwriting each other.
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
      if (!isSafeResponseKey(key)) {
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
    var out = { metadata: metadata, responses: responses };
    var instances = normalizeProfileInstances(src.profileInstances, bank || null);
    if (instances.length > 0) {
      out.profileInstances = instances;
      out.mergeStrategy = normalizeMergeStrategy(src.mergeStrategy);
      // When instances are present, prefer the merged view for top-level
      // responses so Tab 2/3 see all teams; unknown items stay omitted.
      try {
        var mergedView = mergeProfileInstances(instances, out.mergeStrategy);
        out.responses = {};
        for (var mk in mergedView.merged) {
          if (Object.prototype.hasOwnProperty.call(mergedView.merged, mk)) {
            out.responses[mk] = normalizeEntry(mergedView.merged[mk]);
          }
        }
        out.unknownIds = mergedView.unknownIds;
        out.divergences = mergedView.divergences;
      } catch (errMerge) {
        // Keep the raw top-level responses on merge failure.
      }
    } else if (Object.prototype.hasOwnProperty.call(src, "mergeStrategy") && (src.mergeStrategy === "weakest-link" || src.mergeStrategy === "mean")) {
      out.mergeStrategy = src.mergeStrategy;
    }
    var importedTreatment = normalizeTreatment(src.treatment);
    if (importedTreatment) {
      out.treatment = importedTreatment;
    }
    return out;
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

  // --- NIS-070 sample assessment (FR-C1) ----------------------------------
  // A realistic mid-maturity scenario shipped as
  // data/samples/sample-assessment.json and loaded from file:// via the
  // generated classic script data/generated/sample-assessment.js
  // (window.NIS2_SAMPLE_ASSESSMENT, SPEC 2.5). Loading replaces the live
  // answers, so a confirmation is required when data would be overwritten.

  var SAMPLE_CONFIRM_MESSAGE =
    "Load the sample assessment? This replaces your current answers and " +
    "organisation details stored in this browser.";

  function getSampleDocument(explicit) {
    if (explicit && typeof explicit === "object" && isPlainObject(explicit)) {
      return explicit;
    }
    var globalSample = root.NIS2_SAMPLE_ASSESSMENT;
    if (globalSample && typeof globalSample === "object" && isPlainObject(globalSample)) {
      return globalSample;
    }
    return null;
  }

  // True when the live state holds anything worth confirming before it is
  // replaced: a non-blank organisation name or at least one answer entry.
  function hasExistingData(stateInput) {
    var src = isPlainObject(stateInput) ? stateInput : {};
    try {
      var org = src.metadata && typeof src.metadata.organization === "string"
        ? src.metadata.organization.replace(/^\s+|\s+$/g, "")
        : "";
      if (org.length > 0) {
        return true;
      }
    } catch (err) {
      // Fall through to the responses check below.
    }
    var responses = isPlainObject(src.responses) ? src.responses : {};
    for (var key in responses) {
      if (Object.prototype.hasOwnProperty.call(responses, key)) {
        return true;
      }
    }
    return false;
  }

  function sampleDefaultStatusText() {
    return "Try a realistic mid-maturity example. Loading the sample replaces your current answers in this browser.";
  }

  function sampleLoadedStatusText(sourceName, sampleState, result) {
    var labelName = sourceName ? String(sourceName) : "sample assessment";
    var count = 0;
    try {
      count = sampleState && sampleState.responses ? Object.keys(sampleState.responses).length : 0;
    } catch (err) {
      count = 0;
    }
    var head = "Sample assessment loaded: " + labelName + " (" + String(count) + " answers).";
    var warnings = (result && Array.isArray(result.warnings)) ? result.warnings : [];
    if (warnings.length > 0) {
      head += " Warnings: " + warnings.join(" ");
    }
    return head;
  }

  // Render the "Load Sample Assessment" controls (FR-C1, NIS-070). Options:
  // { getState, getBank, getSample, doc, confirmFn, onSample, statusId }.
  // Non-destructive until confirmed: when the live state holds data the
  // user must confirm SAMPLE_CONFIRM_MESSAGE first; on cancel nothing is
  // touched. A valid sample is applied via `onSample(sampleState, result)`
  // so the host (app.js) can re-render Tab 1 + Tab 2 and persist.
  // Returns { element, button, statusEl } or null. Never throws.
  function renderSampleControls(host, options) {
    if (!host) {
      return null;
    }
    var opts = isPlainObject(options) ? options : {};
    var doc = opts.doc || host.ownerDocument || (typeof document !== "undefined" ? document : null);
    if (!doc || typeof doc.createElement !== "function") {
      return null;
    }
    var confirmFn = typeof opts.confirmFn === "function" ? opts.confirmFn : defaultConfirm;
    while (host.firstChild) {
      host.removeChild(host.firstChild);
    }
    var wrap = makeEl(doc, "div", "nis2-sample-controls");
    var status = makeEl(doc, "p", "nis2-sample-status");
    status.setAttribute("aria-live", "polite");
    status.setAttribute("id", opts.statusId || "nis2-sample-status");
    setText(status, sampleDefaultStatusText());
    wrap.appendChild(status);

    var samples = null;
    if (typeof opts.getSamples === "function") {
      try {
        var rawSamples = opts.getSamples();
        if (Array.isArray(rawSamples) && rawSamples.length > 0) {
          samples = rawSamples;
        }
      } catch (errSamples) {
        samples = null;
      }
    }

    var select = null;
    if (samples && samples.length > 1) {
      var selectLabel = makeEl(doc, "label", "nis2-sample-label");
      selectLabel.setAttribute("for", "nis2-sample-select");
      setText(selectLabel, "Sample scenario");
      wrap.appendChild(selectLabel);

      select = makeEl(doc, "select", "nis2-sample-select");
      select.setAttribute("id", "nis2-sample-select");
      for (var si = 0; si < samples.length; si++) {
        var item = samples[si] || {};
        var opt = doc.createElement("option");
        opt.setAttribute("value", typeof item.id === "string" && item.id ? item.id : String(si));
        setText(opt, typeof item.label === "string" && item.label ? item.label : ("Sample " + String(si + 1)));
        select.appendChild(opt);
      }
      wrap.appendChild(select);
    }

    var button = doc.createElement("button");
    button.setAttribute("type", "button");
    button.setAttribute("id", "nis2-load-sample");
    setText(button, "Load Sample Assessment");
    if (typeof button.addEventListener === "function") {
      button.addEventListener("click", function () {
        var live = null;
        try {
          live = typeof opts.getState === "function" ? opts.getState() : null;
        } catch (errState) {
          live = null;
        }
        if (hasExistingData(live)) {
          var confirmed = false;
          try {
            confirmed = confirmFn(SAMPLE_CONFIRM_MESSAGE) === true;
          } catch (errConfirm) {
            confirmed = false;
          }
          if (confirmed !== true) {
            return;
          }
        }
        var bank = null;
        try {
          bank = typeof opts.getBank === "function" ? opts.getBank() : (root.NIS2_ASSESSMENT || null);
        } catch (errBank) {
          bank = root.NIS2_ASSESSMENT || null;
        }
        var sampleDoc = null;
        try {
          if (samples && samples.length > 0) {
            var chosen = samples[0];
            var selectedId = select && typeof select.value === "string" ? select.value : "";
            for (var ci = 0; ci < samples.length; ci++) {
              if (samples[ci] && samples[ci].id === selectedId) {
                chosen = samples[ci];
                break;
              }
            }
            if (chosen && typeof chosen.getDocument === "function") {
              sampleDoc = chosen.getDocument();
            } else if (chosen && chosen.document) {
              sampleDoc = chosen.document;
            }
          } else if (typeof opts.getSample === "function") {
            sampleDoc = opts.getSample();
          } else {
            sampleDoc = getSampleDocument();
          }
        } catch (errSample) {
          sampleDoc = null;
        }
        if (!sampleDoc || typeof sampleDoc !== "object") {
          setText(status, "Sample assessment is not available. Current answers were left unchanged.");
          return;
        }
        var text = null;
        try {
          text = JSON.stringify(sampleDoc);
        } catch (errStringify) {
          setText(status, "Sample assessment could not be read. Current answers were left unchanged.");
          return;
        }
        var result = null;
        try {
          result = importFromText(text, bank || null, { currentVersion: opts.currentVersion });
        } catch (errImport) {
          setText(status, "Sample assessment could not be read. Current answers were left unchanged.");
          return;
        }
        if (!result || result.ok !== true) {
          var failures = (result && result.errors) || ["could not read the sample"];
          var first = String(failures[0] || "could not read the sample");
          var extra = failures.length > 1 ? " (+" + String(failures.length - 1) + " more)" : "";
          setText(status, "Sample assessment could not be loaded: " + first + extra + " Current answers were left unchanged.");
          return;
        }
        var orgName = "";
        try {
          orgName = result.state && result.state.metadata && typeof result.state.metadata.organization === "string"
            ? result.state.metadata.organization
            : "";
        } catch (errOrg) {
          orgName = "";
        }
        setText(status, sampleLoadedStatusText(orgName || "sample assessment", result.state, result));
        if (typeof opts.onSample === "function") {
          try {
            opts.onSample(result.state, result);
          } catch (errCb) {
            // Status line already reflects the load; never throw.
          }
        }
      });
    }
    wrap.appendChild(button);
    host.appendChild(wrap);
    return { element: wrap, button: button, select: select, statusEl: status };
  }

  // --- NIS-034 URL-hash share link (FR-I4, P2) -------------------------------
  // Compact read-only link: the current answers are packed into
  // location.hash as base64url JSON (`#assessment?s=<payload>` or
  // `#s=<payload>`). No network, works from file:// (SPEC 2.5). Opening
  // the link loads a read-only copy (app.js sets isReadOnlyShare); the
  // viewer's saved progress is never overwritten until they press
  // New/Clear or Import. Large states trigger a size warning so users
  // fall back to Export JSON.

  var SHARE_VERSION = 1;
  var SHARE_HASH_PARAM = "s";
  // Links longer than this warn (some browsers, chats and proxies
  // truncate around 2000 characters). No hard cap: the link still works.
  var SHARE_WARN_CHARS = 2000;

  function base64UrlEncodeText(text) {
    var input = String(text);
    try {
      if (typeof Buffer !== "undefined" && typeof Buffer.from === "function") {
        return Buffer.from(input, "utf8").toString("base64")
          .replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
      }
    } catch (err) {
      // Fall through to the dependency-free path below.
    }
    try {
      var bytes = null;
      if (typeof TextEncoder !== "undefined") {
        try {
          bytes = new TextEncoder().encode(input);
        } catch (errEnc) {
          bytes = null;
        }
      }
      var binary = "";
      if (bytes && typeof bytes.length === "number") {
        for (var i = 0; i < bytes.length; i++) {
          binary += String.fromCharCode(bytes[i] & 0xff);
        }
      } else {
        binary = utf8EncodeBinary(input);
      }
      var btoaFn = (typeof btoa !== "undefined") ? btoa : (root.btoa || null);
      if (btoaFn) {
        return String(btoaFn(binary)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
      }
    } catch (err2) {
      // Fall through to the pure-JS encoder below.
    }
    try {
      return pureBase64UrlEncode(input);
    } catch (err3) {
      return null;
    }
  }

  function base64UrlDecodeText(payload) {
    if (typeof payload !== "string") {
      return null;
    }
    var s = payload.replace(/^\s+|\s+$/g, "");
    if (s.length === 0) {
      return null;
    }
    if (!/^[A-Za-z0-9\-_]*={0,2}$/.test(s)) {
      return null;
    }
    if (s.length % 4 === 1) {
      return null;
    }
    var b64 = s.replace(/-/g, "+").replace(/_/g, "/");
    while (b64.length % 4 !== 0) {
      b64 += "=";
    }
    try {
      if (typeof Buffer !== "undefined" && typeof Buffer.from === "function") {
        return Buffer.from(b64, "base64").toString("utf8");
      }
    } catch (err) {
      // Fall through to the dependency-free path below.
    }
    try {
      var atobFn = (typeof atob !== "undefined") ? atob : (root.atob || null);
      if (atobFn) {
        var binary = atobFn(b64);
        if (typeof TextDecoder !== "undefined") {
          try {
            var arr = new Uint8Array(binary.length);
            for (var i = 0; i < binary.length; i++) {
              arr[i] = binary.charCodeAt(i) & 0xff;
            }
            return new TextDecoder().decode(arr);
          } catch (errDec) {
            // Fall through to the escape fallback below.
          }
        }
        try {
          return decodeURIComponent(escape(binary));
        } catch (errUri) {
          return binary;
        }
      }
    } catch (err2) {
      // Fall through to the pure-JS decoder below.
    }
    try {
      return pureBase64UrlDecode(s);
    } catch (err3) {
      return null;
    }
  }

  // Dependency-free UTF-8 + base64url codec (no Buffer, btoa or TextEncoder
  // needed). Keeps share links working in tiny sandboxes, old browsers and
  // the node --test fake DOM. Classic script, zero dependencies (SPEC 2.5).
  var B64URL_ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_";

  function utf8EncodeBinary(str) {
    var input = String(str);
    var out = "";
    for (var i = 0; i < input.length; i++) {
      var code = input.charCodeAt(i);
      if (code >= 0xd800 && code <= 0xdbff && i + 1 < input.length) {
        var next = input.charCodeAt(i + 1);
        if (next >= 0xdc00 && next <= 0xdfff) {
          code = 0x10000 + ((code - 0xd800) << 10) + (next - 0xdc00);
          i++;
        }
      }
      if (code < 0x80) {
        out += String.fromCharCode(code);
      } else if (code < 0x800) {
        out += String.fromCharCode(0xc0 | (code >> 6), 0x80 | (code & 0x3f));
      } else if (code < 0x10000) {
        out += String.fromCharCode(0xe0 | (code >> 12), 0x80 | ((code >> 6) & 0x3f), 0x80 | (code & 0x3f));
      } else {
        out += String.fromCharCode(
          0xf0 | (code >> 18), 0x80 | ((code >> 12) & 0x3f),
          0x80 | ((code >> 6) & 0x3f), 0x80 | (code & 0x3f));
      }
    }
    return out;
  }

  function utf8DecodeBinary(binary) {
    var out = "";
    var i = 0;
    while (i < binary.length) {
      var c = binary.charCodeAt(i) & 0xff;
      if (c < 0x80) {
        out += String.fromCharCode(c);
        i++;
      } else if ((c & 0xe0) === 0xc0) {
        var c2 = binary.charCodeAt(i + 1) & 0xff;
        out += String.fromCharCode(((c & 0x1f) << 6) | (c2 & 0x3f));
        i += 2;
      } else if ((c & 0xf0) === 0xe0) {
        var d2 = binary.charCodeAt(i + 1) & 0xff;
        var d3 = binary.charCodeAt(i + 2) & 0xff;
        out += String.fromCharCode(((c & 0x0f) << 12) | ((d2 & 0x3f) << 6) | (d3 & 0x3f));
        i += 3;
      } else {
        var e2 = binary.charCodeAt(i + 1) & 0xff;
        var e3 = binary.charCodeAt(i + 2) & 0xff;
        var e4 = binary.charCodeAt(i + 3) & 0xff;
        var point = ((c & 0x07) << 18) | ((e2 & 0x3f) << 12) | ((e3 & 0x3f) << 6) | (e4 & 0x3f);
        point -= 0x10000;
        out += String.fromCharCode(0xd800 + ((point >> 10) & 0x3ff), 0xdc00 + (point & 0x3ff));
        i += 4;
      }
    }
    return out;
  }

  function pureBase64UrlEncode(text) {
    var binary = utf8EncodeBinary(String(text));
    var out = "";
    for (var i = 0; i < binary.length; i += 3) {
      var b0 = binary.charCodeAt(i) & 0xff;
      var b1 = i + 1 < binary.length ? binary.charCodeAt(i + 1) & 0xff : 0;
      var b2 = i + 2 < binary.length ? binary.charCodeAt(i + 2) & 0xff : 0;
      var triple = (b0 << 16) | (b1 << 8) | b2;
      out += B64URL_ALPHABET.charAt((triple >> 18) & 0x3f);
      out += B64URL_ALPHABET.charAt((triple >> 12) & 0x3f);
      out += i + 1 < binary.length ? B64URL_ALPHABET.charAt((triple >> 6) & 0x3f) : "";
      out += i + 2 < binary.length ? B64URL_ALPHABET.charAt(triple & 0x3f) : "";
    }
    return out;
  }

  function pureBase64UrlDecode(payload) {
    var s = String(payload).replace(/^\s+|\s+$/g, "").replace(/=+$/, "");
    if (s.length === 0 || s.length % 4 === 1 || !/^[A-Za-z0-9\-_]*$/.test(s)) {
      return null;
    }
    var binary = "";
    var i = 0;
    while (i < s.length) {
      var c0 = B64URL_ALPHABET.indexOf(s.charAt(i++));
      var c1 = i < s.length ? B64URL_ALPHABET.indexOf(s.charAt(i++)) : -1;
      var c2 = i < s.length ? B64URL_ALPHABET.indexOf(s.charAt(i++)) : -1;
      var c3 = i < s.length ? B64URL_ALPHABET.indexOf(s.charAt(i++)) : -1;
      if (c0 < 0 || c1 < 0) {
        return null;
      }
      var triple = (c0 << 18) | (c1 << 12) | ((c2 >= 0 ? c2 : 0) << 6) | (c3 >= 0 ? c3 : 0);
      binary += String.fromCharCode((triple >> 16) & 0xff);
      if (c2 >= 0) {
        binary += String.fromCharCode((triple >> 8) & 0xff);
      }
      if (c3 >= 0) {
        binary += String.fromCharCode(triple & 0xff);
      }
    }
    return utf8DecodeBinary(binary);
  }

  // Compact per-answer shape: { s: score|null, n: notes, a: 0|1, j: justification }.
  // Accepts the long export shape too ({ score, notes, na, naJustification })
  // so hand-built links keep working. Returns a normalised entry or null
  // when the shape is invalid.
  function normalizeShareEntry(raw) {
    if (!isPlainObject(raw)) {
      return null;
    }
    var hasShort = Object.prototype.hasOwnProperty.call(raw, "s") ||
      Object.prototype.hasOwnProperty.call(raw, "n") ||
      Object.prototype.hasOwnProperty.call(raw, "a") ||
      Object.prototype.hasOwnProperty.call(raw, "j");
    var hasLong = Object.prototype.hasOwnProperty.call(raw, "score") ||
      Object.prototype.hasOwnProperty.call(raw, "notes") ||
      Object.prototype.hasOwnProperty.call(raw, "na") ||
      Object.prototype.hasOwnProperty.call(raw, "naJustification");
    var score;
    var notes;
    var na;
    var just;
    if (hasShort && !hasLong) {
      for (var k in raw) {
        if (!Object.prototype.hasOwnProperty.call(raw, k)) {
          continue;
        }
        if (k !== "s" && k !== "n" && k !== "a" && k !== "j") {
          return null;
        }
      }
      score = Object.prototype.hasOwnProperty.call(raw, "s") ? raw.s : null;
      notes = Object.prototype.hasOwnProperty.call(raw, "n") ? raw.n : "";
      na = Object.prototype.hasOwnProperty.call(raw, "a") ? raw.a : false;
      just = Object.prototype.hasOwnProperty.call(raw, "j") ? raw.j : "";
      if (na === 1) {
        na = true;
      } else if (na === 0) {
        na = false;
      }
      if (na !== true && na !== false) {
        return null;
      }
    } else if (hasLong && !hasShort) {
      for (var k2 in raw) {
        if (!Object.prototype.hasOwnProperty.call(raw, k2)) {
          continue;
        }
        if (k2 !== "score" && k2 !== "notes" && k2 !== "na" && k2 !== "naJustification") {
          return null;
        }
      }
      score = Object.prototype.hasOwnProperty.call(raw, "score") ? raw.score : null;
      notes = Object.prototype.hasOwnProperty.call(raw, "notes") ? raw.notes : "";
      na = Object.prototype.hasOwnProperty.call(raw, "na") ? raw.na : false;
      just = Object.prototype.hasOwnProperty.call(raw, "naJustification") ? raw.naJustification : "";
      if (na !== true && na !== false) {
        return null;
      }
    } else if (!hasShort && !hasLong) {
      return null;
    } else {
      return null;
    }
    if (score !== null && score !== undefined) {
      if (typeof score !== "number" || !isFinite(score) ||
          Math.floor(score) !== score || score < 0 || score > 4) {
        return null;
      }
    } else {
      score = null;
    }
    if (typeof notes !== "string" || typeof just !== "string") {
      return null;
    }
    if (na !== true && na !== false) {
      return null;
    }
    return { score: score, notes: notes, na: na, naJustification: just };
  }

  function toCompactShareEntry(entry) {
    var norm = normalizeEntry(entry);
    var hasData = norm.score !== null || norm.notes !== "" || norm.na === true || norm.naJustification !== "";
    if (!hasData) {
      return null;
    }
    var out = { s: norm.score };
    if (norm.notes !== "") {
      out.n = norm.notes;
    }
    if (norm.na === true) {
      out.a = 1;
    }
    if (norm.naJustification !== "") {
      out.j = norm.naJustification;
    }
    return out;
  }

  // Pack { metadata, responses } into a URL-safe payload. Only answered
  // questions are stored (like export), so an empty survey is a tiny link.
  // NIS-091: share links encode the merged view + active profile ID only
  // (multi-instance payloads would exceed the ~2000-char warning); JSON
  // export/import stays the multi-team handoff path. `activeProfileId` is
  // carried as an optional `p` field and restored on open.
  // Returns a base64url string, or null when encoding is unavailable.
  // Never throws.
  function encodeShareState(stateInput, bank) {
    try {
      var src = isPlainObject(stateInput) ? stateInput : {};
      var metadata = normalizeMetadata(src.metadata, bank || null);
      var normalized = normalizeResponses(src.responses);
      var compact = {};
      for (var key in normalized) {
        if (!Object.prototype.hasOwnProperty.call(normalized, key)) {
          continue;
        }
        if (!isSafeResponseKey(key)) {
          continue;
        }
        if (!RESPONSE_ID_RE.test(String(key))) {
          continue;
        }
        var entry = toCompactShareEntry(normalized[key]);
        if (entry !== null) {
          compact[String(key)] = entry;
        }
      }
      var payload = {
        v: SHARE_VERSION,
        m: { o: metadata.organization, c: metadata.entityClassification, t: metadata.targetBaseline },
        r: compact
      };
      if (typeof src.activeProfileId === "string" && src.activeProfileId.replace(/^\s+|\s+$/g, "")) {
        payload.p = src.activeProfileId.replace(/^\s+|\s+$/g, "").slice(0, 80);
      }
      var json = JSON.stringify(payload);
      return base64UrlEncodeText(json);
    } catch (err) {
      return null;
    }
  }

  // Inverse of encodeShareState. Unknown question IDs are dropped with a
  // warning (like import); any structural problem fails the whole link so
  // the live answers stay untouched. Never throws, never mutates inputs.
  function decodeSharePayload(payloadText, bank) {
    var errors = [];
    var warnings = [];
    var unknownIds = [];
    if (typeof payloadText !== "string" || payloadText.replace(/^\s+|\s+$/g, "").length === 0) {
      return { ok: false, state: null, errors: ["Share link is empty or could not be read. Current answers were left unchanged."], warnings: warnings, unknownIds: unknownIds };
    }
    var json = base64UrlDecodeText(payloadText);
    if (typeof json !== "string" || json.length === 0) {
      return { ok: false, state: null, errors: ["Share link is not valid (could not be decoded). Current answers were left unchanged."], warnings: warnings, unknownIds: unknownIds };
    }
    var parsed = null;
    try {
      parsed = JSON.parse(json);
    } catch (err) {
      return { ok: false, state: null, errors: ["Share link is not valid (damaged data). Current answers were left unchanged."], warnings: warnings, unknownIds: unknownIds };
    }
    if (!isPlainObject(parsed)) {
      return { ok: false, state: null, errors: ["Share link is not valid (unexpected shape). Current answers were left unchanged."], warnings: warnings, unknownIds: unknownIds };
    }
    if (parsed.v !== SHARE_VERSION) {
      return { ok: false, state: null, errors: ["Unsupported share link version \"" + String(parsed.v) + "\" (expected version " + String(SHARE_VERSION) + "). Current answers were left unchanged."], warnings: warnings, unknownIds: unknownIds };
    }
    if (!isPlainObject(parsed.m)) {
      return { ok: false, state: null, errors: ["Share link is missing its organisation details. Current answers were left unchanged."], warnings: warnings, unknownIds: unknownIds };
    }
    if (typeof parsed.m.o !== "string") {
      return { ok: false, state: null, errors: ["Share link has an invalid organisation name. Current answers were left unchanged."], warnings: warnings, unknownIds: unknownIds };
    }
    if (parsed.m.c !== "essential" && parsed.m.c !== "important") {
      return { ok: false, state: null, errors: ["Share link has an invalid entity classification. Current answers were left unchanged."], warnings: warnings, unknownIds: unknownIds };
    }
    if (typeof parsed.m.t !== "number" || !isFinite(parsed.m.t) || parsed.m.t < 0 || parsed.m.t > 4) {
      return { ok: false, state: null, errors: ["Share link has an invalid target value. Current answers were left unchanged."], warnings: warnings, unknownIds: unknownIds };
    }
    if (!isPlainObject(parsed.r)) {
      return { ok: false, state: null, errors: ["Share link is missing its answers. Current answers were left unchanged."], warnings: warnings, unknownIds: unknownIds };
    }
    var known = collectKnownQuestionIds(bank);
    var responses = {};
    for (var key in parsed.r) {
      if (!Object.prototype.hasOwnProperty.call(parsed.r, key)) {
        continue;
      }
      if (!isSafeResponseKey(key)) {
        return { ok: false, state: null, errors: ["Share link has an invalid question ID \"" + key + "\" (reserved key). Current answers were left unchanged."], warnings: warnings, unknownIds: unknownIds };
      }
      if (!RESPONSE_ID_RE.test(key)) {
        return { ok: false, state: null, errors: ["Share link has an invalid question ID \"" + key + "\". Current answers were left unchanged."], warnings: warnings, unknownIds: unknownIds };
      }
      if (known && !Object.prototype.hasOwnProperty.call(known, key)) {
        unknownIds.push(key);
        warnings.push("Unknown question \"" + key + "\" was ignored (not in this survey version).");
        continue;
      }
      var norm = normalizeShareEntry(parsed.r[key]);
      if (!norm) {
        return { ok: false, state: null, errors: ["Share link has an invalid answer for \"" + key + "\". Current answers were left unchanged."], warnings: warnings, unknownIds: unknownIds };
      }
      responses[String(key)] = { score: norm.score, notes: norm.notes, na: norm.na, naJustification: norm.naJustification };
    }
    var metadata = normalizeMetadata({ organization: parsed.m.o, entityClassification: parsed.m.c, targetBaseline: parsed.m.t }, bank || null);
    // NIS-091: optional active profile ID (merged-view share links only).
    var activeProfileId = null;
    if (typeof parsed.p === "string" && parsed.p.replace(/^\s+|\s+$/g, "")) {
      activeProfileId = parsed.p.replace(/^\s+|\s+$/g, "").slice(0, 80);
    }
    return { ok: true, state: { metadata: metadata, responses: responses, activeProfileId: activeProfileId }, errors: [], warnings: warnings, unknownIds: unknownIds };
  }

  // Hash helpers. Tab and payload share one hash so tab switches keep the
  // read-only link: `#overview?s=<payload>`. Bare `#s=<payload>` loads the
  // Assessment tab. The payload alphabet (base64url without padding) never
  // contains `?`, `&` or `;`, so splitting on them is safe.
  function buildShareHash(payload, tabId) {
    var body = typeof payload === "string" ? payload : "";
    if (typeof tabId === "string" && (tabId === "assessment" || tabId === "overview" || tabId === "redhat")) {
      if (body) {
        return "#" + tabId + "?" + SHARE_HASH_PARAM + "=" + body;
      }
      return "#" + tabId;
    }
    if (body) {
      return "#" + SHARE_HASH_PARAM + "=" + body;
    }
    return "#assessment";
  }

  function parseShareHash(hash) {
    var out = { tabId: null, payload: null };
    if (hash === null || hash === undefined) {
      return out;
    }
    var text = String(hash).replace(/^\s+|\s+$/g, "");
    if (text.charAt(0) === "#") {
      text = text.slice(1);
    }
    if (text.charAt(0) === "/") {
      text = text.slice(1);
    }
    if (!text) {
      return out;
    }
    var payload = null;
    try {
      var match = /(?:^|[?&;])s=([^&#;]*)/.exec(text);
      if (match) {
        var raw = match[1].replace(/^\s+|\s+$/g, "");
        payload = raw ? raw : null;
      }
    } catch (err) {
      payload = null;
    }
    var head = text.split(/[?&;#]/)[0].replace(/^\s+|\s+$/g, "");
    if (head.charAt(0) === "/") {
      head = head.slice(1);
    }
    var lowered = head.toLowerCase();
    if (lowered === "assessment" || lowered === "overview" || lowered === "redhat") {
      out.tabId = lowered;
    }
    out.payload = payload;
    return out;
  }

  function buildShareUrl(baseUrl, tabId, payload) {
    var base = typeof baseUrl === "string" ? baseUrl : "";
    var hashIndex = base.indexOf("#");
    if (hashIndex !== -1) {
      base = base.slice(0, hashIndex);
    }
    if (!base) {
      base = "";
    }
    return base + buildShareHash(payload, tabId);
  }

  function shareSizeWarning(totalChars) {
    var length = typeof totalChars === "number" && isFinite(totalChars) ? totalChars : 0;
    if (length > SHARE_WARN_CHARS) {
      return "Share link is " + String(length) + " characters; links over " +
        String(SHARE_WARN_CHARS) + " characters may not paste reliably in some browsers or chat apps. " +
        "Use Export JSON for large notes.";
    }
    return null;
  }

  function shareDefaultStatusText() {
    return "Copy a read-only share link for the current answers. Opening the link loads a read-only copy; your saved progress stays untouched.";
  }

  function shareReadyStatusText(urlLength, warning) {
    var head = "Share link ready (" + String(urlLength) + " characters). Opening the link loads a read-only copy; your saved progress stays untouched.";
    if (warning) {
      return head + " " + warning;
    }
    return head;
  }

  function shareInvalidStatusText() {
    return "Share link is not valid. Showing your saved progress instead. Current answers were left unchanged.";
  }

  function shareReadOnlyBannerText() {
    return "Read-only share link: edits are disabled so the shared answers stay intact. Use New / Clear to start your own copy.";
  }

  // Render the share-link controls (FR-I4). Options:
  // { getBank, getState, getTabId, getBaseUrl, doc, clipboard, onCopy }.
  // The link is built on click from the live state; the input is readonly
  // and the status line carries the size warning. Never throws.
  function renderShareControls(host, options) {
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
    var wrap = makeEl(doc, "div", "nis2-share-controls");

    var label = doc.createElement("label");
    label.setAttribute("for", "nis2-share-url");
    setText(label, "Share link (read-only)");
    wrap.appendChild(label);

    var hint = makeEl(doc, "p", "nis2-share-hint");
    setText(hint, "Copy a read-only link that restores these answers on any device. Large notes make long links; export JSON instead when the link gets too long.");
    wrap.appendChild(hint);

    var row = makeEl(doc, "div", "nis2-share-row");
    var input = doc.createElement("input");
    input.setAttribute("type", "text");
    input.setAttribute("id", "nis2-share-url");
    input.setAttribute("name", "nis2-share-url");
    input.setAttribute("readonly", "readonly");
    try {
      input.readOnly = true;
    } catch (errReadOnly) {
      // Attribute above carries the state when unsupported.
    }
    try {
      input.value = "";
    } catch (errVal) {
      // Ignore when unsupported.
    }
    row.appendChild(input);

    var button = doc.createElement("button");
    button.setAttribute("type", "button");
    button.setAttribute("id", "nis2-share-copy");
    setText(button, "Copy share link");
    row.appendChild(button);
    wrap.appendChild(row);

    var status = makeEl(doc, "p", "nis2-share-status");
    status.setAttribute("aria-live", "polite");
    status.setAttribute("id", "nis2-share-status");
    setText(status, shareDefaultStatusText());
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

    if (typeof button.addEventListener === "function") {
      button.addEventListener("click", function () {
        var bank = currentBank();
        var live = null;
        try {
          live = typeof opts.getState === "function" ? opts.getState() : null;
        } catch (errState) {
          live = null;
        }
        var tabId = null;
        try {
          tabId = typeof opts.getTabId === "function" ? opts.getTabId() : null;
        } catch (errTab) {
          tabId = null;
        }
        var baseUrl = "";
        try {
          if (typeof opts.getBaseUrl === "function") {
            baseUrl = opts.getBaseUrl() || "";
          } else if (typeof location !== "undefined" && location.href) {
            baseUrl = String(location.href).split("#")[0];
          }
        } catch (errBase) {
          baseUrl = "";
        }
        var payload = null;
        try {
          payload = encodeShareState(live || { metadata: {}, responses: {} }, bank || null);
        } catch (errEnc) {
          payload = null;
        }
        if (typeof payload !== "string" || !payload) {
          show("Share link could not be built in this browser. Use Export JSON instead. Current answers were left unchanged.");
          return;
        }
        var url = "";
        try {
          url = buildShareUrl(baseUrl, tabId, payload);
        } catch (errUrl) {
          url = buildShareHash(payload, tabId);
        }
        try {
          input.value = url;
        } catch (errSet) {
          // Ignore when unsupported.
        }
        try {
          if (typeof input.setAttribute === "function") {
            input.setAttribute("value", url);
          }
        } catch (errAttr) {
          // Ignore when unsupported.
        }
        var warning = shareSizeWarning(url.length);
        show(shareReadyStatusText(url.length, warning));
        var copied = false;
        try {
          var clip = opts.clipboard || (typeof navigator !== "undefined" ? navigator.clipboard : null) || root.navigator && root.navigator.clipboard;
          if (clip && typeof clip.writeText === "function") {
            var maybe = clip.writeText(url);
            if (maybe && typeof maybe.then === "function") {
              if (typeof maybe.catch === "function") {
                maybe.catch(function () {
                  // Clipboard denial is not fatal; the URL stays selected.
                });
              }
            }
            copied = true;
          }
        } catch (errClip) {
          copied = false;
        }
        if (!copied) {
          try {
            if (typeof input.select === "function") {
              input.select();
            }
          } catch (errSel) {
            // Best effort only.
          }
        }
        if (typeof opts.onCopy === "function") {
          try {
            opts.onCopy({ url: url, payload: payload, warning: warning, copied: copied });
          } catch (errCb) {
            // Status line already reflects the link; never throw.
          }
        }
      });
    }
    host.appendChild(wrap);
    return { element: wrap, input: input, button: button, statusEl: status };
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
    isSafeResponseKey: isSafeResponseKey,
    normalizeResponses: normalizeResponses,
    normalizeMetadata: normalizeMetadata,
    normalizeTreatment: normalizeTreatment,
    hasTreatmentContent: hasTreatmentContent,
    saveTreatment: saveTreatment,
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
    EXPORT_VERSION_HISTORY: EXPORT_VERSION_HISTORY,
    migrationNoteForVersion: migrationNoteForVersion,
    parseImportJson: parseImportJson,
    validateImportDocument: validateImportDocument,
    buildImportState: buildImportState,
    importFromText: importFromText,
    normalizeMergeStrategy: normalizeMergeStrategy,
    normalizeInstanceEntry: normalizeInstanceEntry,
    normalizeProfileInstances: normalizeProfileInstances,
    mergeProfileInstances: mergeProfileInstances,
    mergeImportedInstance: mergeImportedInstance,
    buildSingleInstanceExport: buildSingleInstanceExport,
    MERGE_STRATEGIES: MERGE_STRATEGIES,
    DEFAULT_MERGE_STRATEGY: DEFAULT_MERGE_STRATEGY,
    NOTE_PER_INSTANCE_MAX: NOTE_PER_INSTANCE_MAX,
    IMPORT_RESPONSE_FIELDS: IMPORT_RESPONSE_FIELDS,
    IMPORT_INSTANCE_RESPONSE_FIELDS: IMPORT_INSTANCE_RESPONSE_FIELDS,
    importStatusText: importStatusText,
    renderImportControls: renderImportControls,
    baselineDefaultStatusText: baselineDefaultStatusText,
    baselineSetStatusText: baselineSetStatusText,
    renderBaselineControls: renderBaselineControls,
    SAMPLE_CONFIRM_MESSAGE: SAMPLE_CONFIRM_MESSAGE,
    getSampleDocument: getSampleDocument,
    hasExistingData: hasExistingData,
    sampleDefaultStatusText: sampleDefaultStatusText,
    sampleLoadedStatusText: sampleLoadedStatusText,
    renderSampleControls: renderSampleControls,
    SHARE_VERSION: SHARE_VERSION,
    SHARE_HASH_PARAM: SHARE_HASH_PARAM,
    SHARE_WARN_CHARS: SHARE_WARN_CHARS,
    base64UrlEncodeText: base64UrlEncodeText,
    base64UrlDecodeText: base64UrlDecodeText,
    encodeShareState: encodeShareState,
    decodeSharePayload: decodeSharePayload,
    buildShareHash: buildShareHash,
    parseShareHash: parseShareHash,
    buildShareUrl: buildShareUrl,
    shareSizeWarning: shareSizeWarning,
    shareDefaultStatusText: shareDefaultStatusText,
    shareReadyStatusText: shareReadyStatusText,
    shareInvalidStatusText: shareInvalidStatusText,
    shareReadOnlyBannerText: shareReadOnlyBannerText,
    renderShareControls: renderShareControls
  };
})(typeof window !== "undefined" ? window : globalThis);

if (typeof module !== "undefined") {
  module.exports = (typeof window !== "undefined" ? window : globalThis).NIS2;
}
