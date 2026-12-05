/* report.js: Markdown + print report (full exports land in NIS-050/061). */
(function (root) {
  "use strict";

  var NIS2 = root.NIS2 || (root.NIS2 = {});

  NIS2.report = {
    toMarkdown: function () {
      return "";
    }
  };
})(typeof window !== "undefined" ? window : globalThis);

if (typeof module !== "undefined") {
  module.exports = (typeof window !== "undefined" ? window : globalThis).NIS2;
}
