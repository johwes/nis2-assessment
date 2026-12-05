/* radar.js: chart rendering (full 13-axis radar lands in NIS-021). */
(function (root) {
  "use strict";

  var NIS2 = root.NIS2 || (root.NIS2 = {});

  NIS2.radar = {
    render: function () {
      return null;
    }
  };
})(typeof window !== "undefined" ? window : globalThis);

if (typeof module !== "undefined") {
  module.exports = (typeof window !== "undefined" ? window : globalThis).NIS2;
}
