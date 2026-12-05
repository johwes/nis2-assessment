/* metadata.js: organisation metadata + entity classification + targets (NIS-014, FR-A3). */
/* Classic script (SPEC 2.5): exposes window.NIS2.metadata, no fetch, no ES modules. */
/* All user-visible text is rendered with textContent only (NFR-6). */
(function (root) {
  "use strict";

  var NIS2 = root.NIS2 || (root.NIS2 = {});

  var CLASSIFICATIONS = ["essential", "important"];
  var DEFAULT_CLASSIFICATION = "essential";

  // Hard-coded fallbacks mirror SPEC 6 (Important 2.5, Essential 3.0).
  // Used only when the bank or its targets block is missing.
  var FALLBACK_TARGETS = { essential: 3.0, important: 2.5 };

  function normalizeClassification(value) {
    var text = value == null ? "" : String(value).toLowerCase();
    // Trim ASCII whitespace only; keep it dependency-free.
    text = text.replace(/^\s+|\s+$/g, "");
    for (var i = 0; i < CLASSIFICATIONS.length; i++) {
      if (text === CLASSIFICATIONS[i]) {
        return text;
      }
    }
    return DEFAULT_CLASSIFICATION;
  }

  function bankTargets(bank) {
    if (bank && typeof bank === "object" && bank.targets && typeof bank.targets === "object") {
      return bank.targets;
    }
    return FALLBACK_TARGETS;
  }

  // Default target for a classification, read from the bank (SPEC 3.1).
  // Falls back to SPEC 6 constants when the bank is missing or malformed.
  function getDefaultTarget(bank, classification) {
    var cls = normalizeClassification(classification);
    var targets = bankTargets(bank);
    var raw = targets ? targets[cls] : undefined;
    if (typeof raw === "number" && isFinite(raw) && raw >= 0 && raw <= 4) {
      return raw;
    }
    var fallback = FALLBACK_TARGETS[cls];
    if (typeof fallback === "number") {
      return fallback;
    }
    return 3.0;
  }

  function normalizeTarget(value, fallback) {
    var num = typeof value === "number" ? value : Number(value);
    if (typeof num === "number" && isFinite(num) && num >= 0 && num <= 4) {
      return num;
    }
    if (typeof fallback === "number" && isFinite(fallback) && fallback >= 0 && fallback <= 4) {
      return fallback;
    }
    return FALLBACK_TARGETS.essential;
  }

  function defaultMetadata(bank) {
    return {
      organization: "",
      entityClassification: DEFAULT_CLASSIFICATION,
      targetBaseline: getDefaultTarget(bank, DEFAULT_CLASSIFICATION)
    };
  }

  // Accept the export-contract metadata shape (SPEC 3.2) plus a bare object.
  // Unknown or invalid fields fall back to defaults; never throws.
  function normalizeMetadata(raw, bank) {
    var src = raw && typeof raw === "object" ? raw : {};
    var classification = normalizeClassification(src.entityClassification);
    var fallbackTarget = getDefaultTarget(bank, classification);
    var organization = typeof src.organization === "string" ? src.organization : "";
    var targetBaseline = normalizeTarget(src.targetBaseline, fallbackTarget);
    return {
      organization: organization,
      entityClassification: classification,
      targetBaseline: targetBaseline
    };
  }

  // Effective scoring target: the stored baseline, or the classification
  // default when the stored value is missing/invalid.
  function effectiveTarget(metadata, bank) {
    var classification = DEFAULT_CLASSIFICATION;
    var stored = undefined;
    if (metadata && typeof metadata === "object") {
      classification = normalizeClassification(metadata.entityClassification);
      stored = metadata.targetBaseline;
    }
    return normalizeTarget(stored, getDefaultTarget(bank, classification));
  }

  // True when the stored target differs from the classification default.
  function isCustomTarget(metadata, bank) {
    if (!metadata || typeof metadata !== "object") {
      return false;
    }
    var def = getDefaultTarget(bank, metadata.entityClassification);
    var current = Number(metadata.targetBaseline);
    if (!isFinite(current)) {
      return false;
    }
    return current !== def;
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

  function classificationLabel(classification, defaultTarget) {
    var cap = classification.charAt(0).toUpperCase() + classification.slice(1);
    return cap + " (target " + String(defaultTarget) + ")";
  }

  // Render the metadata form into host.
  // Options: { metadata, bank, onChange, doc }.
  // The metadata object is updated in place and onChange(metadata) fires
  // on every edit. Returns the metadata object, or null when host is missing.
  function render(host, options) {
    if (!host) {
      return null;
    }
    var opts = options || {};
    var doc = opts.doc || host.ownerDocument || (typeof document !== "undefined" ? document : null);
    if (!doc || typeof doc.createElement !== "function") {
      return null;
    }
    var bank = opts.bank || root.NIS2_ASSESSMENT || null;
    var metadata = normalizeMetadata(opts.metadata, bank);
    // Keep the caller's object in sync when one was passed.
    var external = opts.metadata && typeof opts.metadata === "object" ? opts.metadata : null;
    function commit() {
      if (external) {
        external.organization = metadata.organization;
        external.entityClassification = metadata.entityClassification;
        external.targetBaseline = metadata.targetBaseline;
      }
      if (typeof opts.onChange === "function") {
        opts.onChange(metadata);
      }
    }
    if (external) {
      commit();
    }

    while (host.firstChild) {
      host.removeChild(host.firstChild);
    }

    var form = makeEl(doc, "form", "nis2-metadata");
    form.setAttribute("id", "nis2-metadata-form");
    form.setAttribute("aria-label", "Organisation and target settings");
    if (typeof form.addEventListener === "function") {
      form.addEventListener("submit", function (event) {
        if (event && typeof event.preventDefault === "function") {
          event.preventDefault();
        }
      });
    }

    // Organisation row.
    var orgRow = makeEl(doc, "div", "nis2-metadata-row");
    var orgLabel = doc.createElement("label");
    orgLabel.setAttribute("for", "nis2-org");
    setText(orgLabel, "Organisation");
    orgRow.appendChild(orgLabel);
    var orgInput = doc.createElement("input");
    orgInput.setAttribute("type", "text");
    orgInput.setAttribute("id", "nis2-org");
    orgInput.setAttribute("name", "organization");
    orgInput.setAttribute("autocomplete", "organization");
    // NIS-081 (WCAG 3.3.2): no required attribute. An empty organisation is
    // valid (export falls back to "Unnamed organisation"), so a native
    // required state would mislead assistive technology.
    try {
      orgInput.value = metadata.organization;
    } catch (err) {
      // Fake DOM without a value property: attribute carries the state.
    }
    orgInput.setAttribute("value", metadata.organization);
    setText(orgInput, "");
    if (typeof orgInput.addEventListener === "function") {
      orgInput.addEventListener("input", function () {
        var next = "";
        try {
          next = typeof orgInput.value === "string" ? orgInput.value : orgInput.textContent;
        } catch (err2) {
          next = "";
        }
        metadata.organization = next;
        try {
          orgInput.setAttribute("value", next);
        } catch (err3) {
          // Ignore when unsupported.
        }
        commit();
      });
    }
    orgRow.appendChild(orgInput);
    form.appendChild(orgRow);

    // Classification radios.
    var fieldset = makeEl(doc, "fieldset", "nis2-classification");
    var legend = doc.createElement("legend");
    setText(legend, "Entity classification");
    fieldset.appendChild(legend);

    var radios = {};
    for (var i = 0; i < CLASSIFICATIONS.length; i++) {
      (function (cls) {
        var def = getDefaultTarget(bank, cls);
        var labelEl = makeEl(doc, "label", "nis2-classification-option");
        var input = doc.createElement("input");
        input.setAttribute("type", "radio");
        input.setAttribute("name", "nis2-classification");
        input.setAttribute("value", cls);
        input.setAttribute("id", "nis2-classification-" + cls);
        if (metadata.entityClassification === cls) {
          input.setAttribute("checked", "checked");
          try {
            input.checked = true;
          } catch (err) {
            // Fake DOM: attribute carries the state.
          }
          try {
            input.defaultChecked = true;
          } catch (err2) {
            // Optional; ignore when unsupported.
          }
        }
        if (typeof input.addEventListener === "function") {
          input.addEventListener("change", function () {
            metadata.entityClassification = cls;
            // FR-A3: changing the classification updates the default target.
            metadata.targetBaseline = getDefaultTarget(bank, cls);
            syncTargetUI();
            commit();
          });
        }
        var text = makeEl(doc, "span", "nis2-classification-text");
        setText(text, classificationLabel(cls, def));
        labelEl.appendChild(input);
        labelEl.appendChild(text);
        fieldset.appendChild(labelEl);
        radios[cls] = input;
      })(CLASSIFICATIONS[i]);
    }
    form.appendChild(fieldset);

    // Target override row.
    var targetRow = makeEl(doc, "div", "nis2-metadata-row");
    var targetLabel = doc.createElement("label");
    targetLabel.setAttribute("for", "nis2-target");
    setText(targetLabel, "Target maturity (0\u20134)");
    targetRow.appendChild(targetLabel);
    var targetInput = doc.createElement("input");
    targetInput.setAttribute("type", "number");
    targetInput.setAttribute("id", "nis2-target");
    targetInput.setAttribute("name", "targetBaseline");
    targetInput.setAttribute("min", "0");
    targetInput.setAttribute("max", "4");
    targetInput.setAttribute("step", "0.5");
    try {
      targetInput.value = String(metadata.targetBaseline);
    } catch (err) {
      // Ignore when unsupported.
    }
    targetInput.setAttribute("value", String(metadata.targetBaseline));
    targetInput.setAttribute("aria-describedby", "nis2-target-hint");
    if (typeof targetInput.addEventListener === "function") {
      targetInput.addEventListener("input", function () {
        var raw = "";
        try {
          raw = typeof targetInput.value === "string" ? targetInput.value : targetInput.getAttribute("value");
        } catch (err2) {
          raw = targetInput.getAttribute("value");
        }
        if (raw === "" || raw === null || raw === undefined) {
          return;
        }
        var num = Number(raw);
        if (typeof num === "number" && isFinite(num) && num >= 0 && num <= 4) {
          metadata.targetBaseline = num;
          try {
            targetInput.setAttribute("value", String(num));
          } catch (err3) {
            // Ignore when unsupported.
          }
          syncHint();
          commit();
        }
      });
      targetInput.addEventListener("change", function () {
        // Clamp display back to the stored value on blur/change.
        syncTargetUI();
      });
    }
    targetRow.appendChild(targetInput);
    var hint = makeEl(doc, "p", "nis2-target-hint");
    hint.setAttribute("id", "nis2-target-hint");
    targetRow.appendChild(hint);

    var reset = doc.createElement("button");
    reset.setAttribute("type", "button");
    reset.setAttribute("id", "nis2-target-reset");
    setText(reset, "Reset to default");
    if (typeof reset.addEventListener === "function") {
      reset.addEventListener("click", function () {
        metadata.targetBaseline = getDefaultTarget(bank, metadata.entityClassification);
        syncTargetUI();
        commit();
      });
    }
    targetRow.appendChild(reset);
    form.appendChild(targetRow);

    function syncHint() {
      var def = getDefaultTarget(bank, metadata.entityClassification);
      var custom = isCustomTarget(metadata, bank);
      var msg = "Default for " + metadata.entityClassification + " is " + String(def) + ".";
      if (custom) {
        msg += " Custom target " + String(metadata.targetBaseline) + " in use.";
      } else {
        msg += " You can override it.";
      }
      setText(hint, msg);
    }

    function syncTargetUI() {
      try {
        targetInput.value = String(metadata.targetBaseline);
      } catch (err) {
        // Ignore when unsupported.
      }
      try {
        targetInput.setAttribute("value", String(metadata.targetBaseline));
      } catch (err2) {
        // Ignore when unsupported.
      }
      // Keep the classification radios in sync (e.g. after a reset).
      for (var key in radios) {
        if (Object.prototype.hasOwnProperty.call(radios, key)) {
          (function (cls, input) {
            if (metadata.entityClassification === cls) {
              input.setAttribute("checked", "checked");
              try {
                input.checked = true;
              } catch (err3) {
                // Fake DOM: attribute carries the state.
              }
            } else {
              try {
                if (typeof input.removeAttribute === "function") {
                  input.removeAttribute("checked");
                }
              } catch (err4) {
                // Ignore when unsupported.
              }
              try {
                input.checked = false;
              } catch (err5) {
                // Ignore when unsupported.
              }
            }
          })(key, radios[key]);
        }
      }
      syncHint();
    }

    syncHint();
    host.appendChild(form);
    return metadata;
  }

  NIS2.metadata = {
    CLASSIFICATIONS: CLASSIFICATIONS,
    DEFAULT_CLASSIFICATION: DEFAULT_CLASSIFICATION,
    FALLBACK_TARGETS: FALLBACK_TARGETS,
    normalizeClassification: normalizeClassification,
    getDefaultTarget: getDefaultTarget,
    normalizeTarget: normalizeTarget,
    defaultMetadata: defaultMetadata,
    normalizeMetadata: normalizeMetadata,
    effectiveTarget: effectiveTarget,
    isCustomTarget: isCustomTarget,
    render: render
  };
})(typeof window !== "undefined" ? window : globalThis);

if (typeof module !== "undefined") {
  module.exports = (typeof window !== "undefined" ? window : globalThis).NIS2;
}
