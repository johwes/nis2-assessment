/* app.js: bootstrap and tab routing (scaffold for NIS-012). */
(function (root) {
  "use strict";

  var NIS2 = root.NIS2 || (root.NIS2 = {});

  function init() {
    if (typeof document === "undefined") {
      return;
    }
    // NIS-009: populate the footer from the shared strings module so the
    // static fallback in index.html and the runtime text never drift.
    // Render with textContent only (NFR-6).
    try {
      var strings = NIS2.strings;
      if (strings) {
        var disclaimer = document.getElementById("disclaimer");
        if (disclaimer && strings.DISCLAIMER) {
          disclaimer.textContent = strings.DISCLAIMER;
        }
        var attribution = document.getElementById("attribution");
        if (attribution && strings.ENISA_ATTRIBUTION) {
          attribution.textContent = strings.ENISA_ATTRIBUTION;
        }
        // NIS-001b: independence/trademark notice (SPEC 1.3b), textContent only.
        var independence = document.getElementById("independence-notice");
        if (independence && strings.INDEPENDENCE_NOTICE) {
          independence.textContent = strings.INDEPENDENCE_NOTICE;
        }
      }
    } catch (err) {
      // Static fallback text in index.html stays visible; never throw.
    }
    if (NIS2.assessmentUI && typeof NIS2.assessmentUI.render === "function") {
      NIS2.assessmentUI.render(document.getElementById("assessment-root"));
    }
  }

  NIS2.app = { init: init };

  if (typeof document !== "undefined") {
    document.addEventListener("DOMContentLoaded", init);
  }
})(typeof window !== "undefined" ? window : globalThis);

if (typeof module !== "undefined") {
  module.exports = typeof window !== "undefined" ? window.NIS2 : globalThis.NIS2;
}
