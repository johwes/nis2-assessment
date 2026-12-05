/* app.js: bootstrap and tab routing (scaffold for NIS-012). */
(function (root) {
  "use strict";

  var NIS2 = root.NIS2 || (root.NIS2 = {});

  function init() {
    if (typeof document === "undefined") {
      return;
    }
    NIS2.assessmentUI = NIS2.assessmentUI || {};
    if (typeof NIS2.assessmentUI.render === "function") {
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
