/* assessment-ui.js: Tab 1 + Tab 2 rendering (full renderer lands in NIS-013). */
(function (root) {
  "use strict";

  var NIS2 = root.NIS2 || (root.NIS2 = {});

  function render(host) {
    if (!host) {
      return;
    }
    var note = host.ownerDocument.createElement("p");
    note.textContent = "Assessment content loads here (NIS-013).";
    host.appendChild(note);
  }

  // NIS-009: evidence-drawer source line. Uses the shared strings module so
  // the drawer, footer and reports share one attribution source.
  // Callers must assign the return value via textContent (NFR-6).
  function evidenceSourceLabel(enisaRef) {
    if (NIS2.strings && typeof NIS2.strings.evidenceSourceLabel === "function") {
      return NIS2.strings.evidenceSourceLabel(enisaRef);
    }
    var ref = enisaRef ? String(enisaRef) : "";
    if (ref) {
      return "Source: ENISA Technical Implementation Guidance v1.0 (June 2025), section " + ref + ".";
    }
    return "Source: ENISA Technical Implementation Guidance v1.0 (June 2025).";
  }

  NIS2.assessmentUI = { render: render, evidenceSourceLabel: evidenceSourceLabel };
})(typeof window !== "undefined" ? window : globalThis);

if (typeof module !== "undefined") {
  module.exports = (typeof window !== "undefined" ? window : globalThis).NIS2;
}
