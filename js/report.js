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

  // NIS-015 (FR-A6): N/A entries are excluded from scores and shown in the
  // report. Normalise defensively so older { score, notes } entries and
  // foreign prototypes never throw.
  function isNaEntry(entry) {
    return !!entry && typeof entry === "object" && entry.na === true;
  }

  function justificationOf(entry) {
    if (entry && typeof entry.naJustification === "string") {
      return entry.naJustification;
    }
    return "";
  }

  // Return [{ questionId, domainId, prompt, enisaRef, justification }]
  // for every response marked Not applicable. Order follows the bank.
  function listNotApplicable(bank, responses) {
    var out = [];
    if (!bank || !Array.isArray(bank.domains)) {
      return out;
    }
    var resp = responses && typeof responses === "object" ? responses : {};
    for (var d = 0; d < bank.domains.length; d++) {
      var domain = bank.domains[d] || {};
      var questions = Array.isArray(domain.questions) ? domain.questions : [];
      for (var i = 0; i < questions.length; i++) {
        var q = questions[i] || {};
        if (!q.id) {
          continue;
        }
        var entry = resp[q.id];
        if (isNaEntry(entry)) {
          out.push({
            questionId: String(q.id),
            domainId: domain.id ? String(domain.id) : "",
            prompt: typeof q.prompt === "string" ? q.prompt : "",
            enisaRef: q.enisaRef ? String(q.enisaRef) : "",
            justification: justificationOf(entry)
          });
        }
      }
    }
    return out;
  }

  function countNotApplicable(bank, responses) {
    return listNotApplicable(bank, responses).length;
  }

  NIS2.report = {
    attributionText: attributionText,
    isNaEntry: isNaEntry,
    listNotApplicable: listNotApplicable,
    countNotApplicable: countNotApplicable,
    toMarkdown: function (bank, responses) {
      var attribution = attributionText();
      if (!attribution) {
        return "";
      }
      // Backward compatible: no bank means attribution only (NIS-009).
      if (!bank || !Array.isArray(bank.domains)) {
        return "## Attribution\n\n" + attribution + "\n";
      }
      var lines = [];
      var naList = listNotApplicable(bank, responses);
      if (naList.length > 0) {
        lines.push("## Not applicable");
        lines.push("");
        lines.push("The following questions were marked Not applicable with a justification. They are excluded from scores.");
        lines.push("");
        for (var i = 0; i < naList.length; i++) {
          var item = naList[i];
          var why = item.justification.replace(/^\s+|\s+$/g, "");
          if (!why) {
            why = "(no justification given)";
          }
          lines.push("- " + item.questionId + (item.enisaRef ? " (" + item.enisaRef + ")" : "") + ": " + why);
        }
        lines.push("");
      }
      lines.push("## Attribution");
      lines.push("");
      lines.push(attribution);
      lines.push("");
      return lines.join("\n");
    }
  };
})(typeof window !== "undefined" ? window : globalThis);

if (typeof module !== "undefined") {
  module.exports = (typeof window !== "undefined" ? window : globalThis).NIS2;
}
