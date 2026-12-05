/* report.js: Markdown + print report (full exports land in NIS-050/061). */
(function (root) {
  "use strict";

  var NIS2 = root.NIS2 || (root.NIS2 = {});

  // NIS-009: every report carries the ENISA attribution (SPEC 7b).
  // Callers must insert the return value via textContent (NFR-6).
  function attributionText() {
    if (NIS2.strings && typeof NIS2.strings.reportAttribution === "function") {
      return NIS2.strings.reportAttribution();
    }
    return "";
  }

  NIS2.report = {
    attributionText: attributionText,
    toMarkdown: function () {
      var attribution = attributionText();
      if (!attribution) {
        return "";
      }
      return "## Attribution\n\n" + attribution + "\n";
    }
  };
})(typeof window !== "undefined" ? window : globalThis);

if (typeof module !== "undefined") {
  module.exports = (typeof window !== "undefined" ? window : globalThis).NIS2;
}
