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

  NIS2.state = {
    STORAGE_KEY: STORAGE_KEY,
    STATE_VERSION: STATE_VERSION,
    AUTOSAVE_DELAY_MS: AUTOSAVE_DELAY_MS,
    CLEAR_MESSAGE: CLEAR_MESSAGE,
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
    renderStateControls: renderStateControls
  };
})(typeof window !== "undefined" ? window : globalThis);

if (typeof module !== "undefined") {
  module.exports = (typeof window !== "undefined" ? window : globalThis).NIS2;
}
