/* assessment-ui.js: Tab 1 question renderer (NIS-013, FR-A1 + FR-A2). */
/* Classic script (SPEC 2.5): exposes window.NIS2.assessmentUI, no fetch, no ES modules. */
/* All user-visible text is rendered with textContent only (NFR-6). */
(function (root) {
  "use strict";

  var NIS2 = root.NIS2 || (root.NIS2 = {});

  // Return the assessment bank object, or null when it is not loaded.
  // Prefers an explicitly passed bank, then window.NIS2_ASSESSMENT.
  function getBank(explicitBank) {
    if (explicitBank && typeof explicitBank === "object" && Array.isArray(explicitBank.domains)) {
      return explicitBank;
    }
    var globalBank = root.NIS2_ASSESSMENT;
    if (globalBank && typeof globalBank === "object" && Array.isArray(globalBank.domains)) {
      return globalBank;
    }
    return null;
  }

  function maturityLabel(bank, level) {
    if (!bank || !Array.isArray(bank.maturityLevels)) {
      return "";
    }
    for (var i = 0; i < bank.maturityLevels.length; i++) {
      if (bank.maturityLevels[i] && bank.maturityLevels[i].level === level) {
        return String(bank.maturityLevels[i].label || "");
      }
    }
    return "";
  }

  function rubricText(question, level) {
    if (!question || !question.rubric) {
      return "";
    }
    var text = question.rubric[String(level)];
    return typeof text === "string" ? text : "";
  }

  // "0 - Non-Existent: <rubric sentence>" shown next to each radio.
  function optionLabel(bank, question, level) {
    var label = maturityLabel(bank, level);
    var rubric = rubricText(question, level);
    var head = String(level);
    if (label) {
      head += " \u2013 " + label;
    }
    if (rubric) {
      return head + ": " + rubric;
    }
    return head;
  }

  // Normalise a responses entry to { score, notes, na, naJustification }.
  // Accepts the export-contract shape { score: 0-4|null, notes: string,
  // na: boolean, naJustification: string } plus a bare number for
  // convenience. Anything else is unanswered. N/A entries keep their score
  // so unchecking restores it; scoring must ignore the score while na is
  // true (FR-A6, SPEC 3.2). NIS-090 adds an optional unknown flag
  // (Don't know / Needs follow-up): it is preserved here, counts as
  // reviewed in progress, but is excluded from scoring like unanswered.
  function normalizeResponse(entry) {
    if (typeof entry === "number" && entry >= 0 && entry <= 4 && Math.floor(entry) === entry) {
      return { score: entry, notes: "", na: false, naJustification: "", unknown: false };
    }
    if (!entry || typeof entry !== "object") {
      return { score: null, notes: "", na: false, naJustification: "", unknown: false };
    }
    var score = entry.score;
    if (typeof score !== "number" || score < 0 || score > 4 || Math.floor(score) !== score) {
      score = null;
    }
    var notes = typeof entry.notes === "string" ? entry.notes : "";
    var na = entry.na === true;
    var naJustification = typeof entry.naJustification === "string" ? entry.naJustification : "";
    var unknown = entry.unknown === true && na !== true && score === null;
    return { score: score, notes: notes, na: na, naJustification: naJustification, unknown: unknown };
  }

  // FR-A6: true when the entry is marked Not applicable (excluded from
  // scoring and shown in the report). Justification presence is checked
  // separately so the UI can prompt for it without changing applicability.
  function isNotApplicable(entry) {
    return normalizeResponse(entry).na === true;
  }

  function isApplicable(entry) {
    return !isNotApplicable(entry);
  }

  function hasNaJustification(entry) {
    var norm = normalizeResponse(entry);
    return norm.naJustification.replace(/^\s+|\s+$/g, "").length > 0;
  }

  // NIS-090: true when marked Don't know / Needs follow-up (excluded from
  // scoring, surfaced in the Open / Needs Follow-Up panel).
  function isUnknown(entry) {
    return normalizeResponse(entry).unknown === true;
  }

  function countQuestions(bank) {
    if (!bank || !Array.isArray(bank.domains)) {
      return 0;
    }
    var total = 0;
    for (var i = 0; i < bank.domains.length; i++) {
      var questions = bank.domains[i] && bank.domains[i].questions;
      if (Array.isArray(questions)) {
        total += questions.length;
      }
    }
    return total;
  }

  // NIS-016 progress indicators (FR-A5). A question counts as complete when
  // it has a 0-4 score, is marked Not applicable (FR-A6), or is marked
  // Don't know / Needs follow-up (NIS-090, reviewed but excluded from
  // scoring). Anything else is unanswered: excluded from averages and
  // flagged as such (SPEC 4.1 FR-A5).
  function isComplete(entry) {
    var norm = normalizeResponse(entry);
    if (norm.na === true) {
      return true;
    }
    if (norm.unknown === true) {
      return true;
    }
    return norm.score !== null && norm.score !== undefined;
  }

  function percentOf(answered, total) {
    if (!total || total <= 0) {
      return 0;
    }
    return Math.round((answered / total) * 100);
  }

  // "3 of 4 answered (75%)" plus the unanswered remainder, or "Complete"
  // detail. Callers must assign the return value via textContent (NFR-6).
  function progressLabelText(answered, total) {
    var pct = percentOf(answered, total);
    var base = String(answered) + " of " + String(total) + " answered (" + String(pct) + "%)";
    var remaining = total - answered;
    if (total <= 0) {
      return "No questions";
    }
    if (remaining <= 0) {
      return base + " \u2014 Complete";
    }
    return base + " \u2014 " + String(remaining) + " unanswered";
  }

  function computeDomainProgress(domain, responses) {
    var questions = (domain && Array.isArray(domain.questions)) ? domain.questions : [];
    var total = questions.length;
    var answered = 0;
    var unanswered = 0;
    var na = 0;
    var unknown = 0;
    for (var i = 0; i < questions.length; i++) {
      var qid = questions[i] && questions[i].id;
      var entry = qid ? (responses ? responses[qid] : null) : null;
      var norm = normalizeResponse(entry);
      if (norm.na === true || (norm.score !== null && norm.score !== undefined)) {
        answered++;
        if (norm.na === true) {
          na++;
        }
      } else if (norm.unknown === true) {
        answered++;
        unknown++;
      } else {
        unanswered++;
      }
    }
    return {
      domainId: domain ? domain.id : "",
      chapter: domain ? domain.chapter : null,
      title: domain ? domain.title : "",
      total: total,
      answered: answered,
      unanswered: unanswered,
      na: na,
      unknown: unknown,
      percent: percentOf(answered, total)
    };
  }

  // Overall + per-domain completion for the whole bank.
  // Returns { total, answered, unanswered, na, unknown, percent, domains: [...] }.
  // Never throws on a missing or malformed bank; empty bank yields zeros.
  function computeProgress(bank, responses) {
    var domains = (bank && Array.isArray(bank.domains)) ? bank.domains : [];
    var total = 0;
    var answered = 0;
    var na = 0;
    var unknown = 0;
    var perDomain = [];
    for (var i = 0; i < domains.length; i++) {
      var dp = computeDomainProgress(domains[i], responses);
      perDomain.push(dp);
      total += dp.total;
      answered += dp.answered;
      na += dp.na;
      unknown += dp.unknown || 0;
    }
    return {
      total: total,
      answered: answered,
      unanswered: total - answered,
      na: na,
      unknown: unknown,
      percent: percentOf(answered, total),
      domains: perDomain
    };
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

  // NIS-008: format the optional standardRefs identifiers for the drawer.
  // Identifiers only (for example "A.5.1", "GV.PO-01"); never control text.
  // Callers must assign the return value via textContent (NFR-6).
  function formatStandardRefs(standardRefs) {
    if (!standardRefs || typeof standardRefs !== "object") {
      return "";
    }
    var parts = [];
    if (Array.isArray(standardRefs.iso27001) && standardRefs.iso27001.length > 0) {
      var iso = [];
      for (var i = 0; i < standardRefs.iso27001.length; i++) {
        if (typeof standardRefs.iso27001[i] === "string" && standardRefs.iso27001[i]) {
          iso.push(String(standardRefs.iso27001[i]));
        }
      }
      if (iso.length > 0) {
        parts.push("ISO/IEC 27001:2022: " + iso.join(", "));
      }
    }
    if (Array.isArray(standardRefs.nistCsf) && standardRefs.nistCsf.length > 0) {
      var csf = [];
      for (var j = 0; j < standardRefs.nistCsf.length; j++) {
        if (typeof standardRefs.nistCsf[j] === "string" && standardRefs.nistCsf[j]) {
          csf.push(String(standardRefs.nistCsf[j]));
        }
      }
      if (csf.length > 0) {
        parts.push("NIST CSF 2.0: " + csf.join(", "));
      }
    }
    if (parts.length === 0) {
      return "";
    }
    return "Related standards (informative): " + parts.join(" | ") + ".";
  }

  function setText(el, text) {
    // Single choke point for user-visible text (NFR-6 audit).
    el.textContent = text == null ? "" : String(text);
  }

  function makeEl(doc, tag, className) {
    var el = doc.createElement(tag);
    if (className) {
      el.setAttribute("class", className);
    }
    return el;
  }

  function currentEntry(responses, questionId) {
    var raw = responses ? responses[questionId] : null;
    return normalizeResponse(raw);
  }

  function writeEntry(responses, questionId, next) {
    if (!responses) {
      return next;
    }
    var prev = responses[questionId];
    var merged;
    if (prev && typeof prev === "object") {
      merged = {};
      for (var key in prev) {
        if (Object.prototype.hasOwnProperty.call(prev, key)) {
          merged[key] = prev[key];
        }
      }
    } else {
      merged = {};
    }
    merged.score = next.score;
    merged.notes = next.notes;
    // FR-A6: persist the N/A flag and justification (SPEC 3.2 export shape).
    // Missing fields default to not-applicable=false with empty justification
    // so older { score, notes } callers reset cleanly instead of leaking.
    merged.na = next.na === true;
    merged.naJustification = typeof next.naJustification === "string" ? next.naJustification : "";
    // NIS-090: Don't know / Needs follow-up. Only true when there is no
    // numeric score and the question is not N/A; otherwise cleared.
    merged.unknown = next.unknown === true && merged.na !== true && merged.score === null;
    if (!merged.unknown) {
      delete merged.unknown;
    }
    responses[questionId] = merged;
    return merged;
  }

  function setDisabled(input, disabled) {
    try {
      input.disabled = disabled ? true : false;
    } catch (err) {
      // Fake DOM without a disabled property: attribute carries the state.
    }
    try {
      if (disabled) {
        input.setAttribute("disabled", "disabled");
      } else if (typeof input.removeAttribute === "function") {
        input.removeAttribute("disabled");
      }
    } catch (err2) {
      // Ignore when unsupported.
    }
  }

  function buildOption(doc, bank, question, level, entry, onChange, disabled) {
    var labelEl = makeEl(doc, "label", "nis2-option");
    var input = doc.createElement("input");
    input.setAttribute("type", "radio");
    input.setAttribute("name", "nis2-" + question.id);
    input.setAttribute("value", String(level));
    input.setAttribute("id", "nis2-" + question.id + "-lvl-" + level);
    if (entry.score === level) {
      input.setAttribute("checked", "checked");
      // Both the attribute and the property matter: real DOM uses the
      // property, the node --test fake DOM reads the attribute.
      try {
        input.checked = true;
      } catch (err) {
        // Fake DOM without a checked property: attribute carries the state.
      }
      try {
        input.defaultChecked = true;
      } catch (err2) {
        // Optional; ignore when unsupported.
      }
    }
    if (typeof input.addEventListener === "function") {
      (function (lv) {
        input.addEventListener("change", function () {
          onChange(lv);
        });
      })(level);
    }
    if (disabled) {
      setDisabled(input, true);
    }
    var text = makeEl(doc, "span", "nis2-option-text");
    setText(text, optionLabel(bank, question, level));
    labelEl.appendChild(input);
    labelEl.appendChild(text);
    return labelEl;
  }

  // NIS-092a: Reality Check helper (collapsed "Help me score this").
  // Deterministic, ephemeral, non-binding. Ticks never persist; Apply is
  // enabled only when b >= 1 and the question is editable (not read-only,
  // not N/A). Export/scoring/localStorage payloads are untouched.
  function selfCheckFor(question) {
    if (!question || typeof question !== "object") {
      return null;
    }
    var sc = question.selfCheck;
    if (!sc || typeof sc !== "object") {
      return null;
    }
    if (!Array.isArray(sc.baseline) || sc.baseline.length !== 3) {
      return null;
    }
    if (!Array.isArray(sc.optimised) || sc.optimised.length !== 1) {
      return null;
    }
    for (var i = 0; i < 3; i++) {
      if (typeof sc.baseline[i] !== "string" || sc.baseline[i].length < 20) {
        return null;
      }
    }
    if (typeof sc.optimised[0] !== "string" || sc.optimised[0].length < 20) {
      return null;
    }
    return sc;
  }

  // Let b = baseline ticks (0..3), o = optimised ticks (0..1).
  // Returns { text, suggested } where suggested is null at b = 0.
  function selfCheckSuggestion(b, o) {
    var base = Math.max(0, Math.min(3, b | 0));
    var opt = o ? 1 : 0;
    var text = "";
    var suggested = null;
    if (base === 0) {
      text = "0 of 3 baseline checks met \u2014 typically Level 0 (absent) or Level 1 (informal/ad hoc). Pick 0 or 1 directly.";
      suggested = null;
    } else if (base === 1) {
      text = "1 of 3 baseline checks met \u2014 typically Level 1 (Initial).";
      suggested = 1;
    } else if (base === 2) {
      text = "2 of 3 baseline checks met \u2014 typically Level 2 (Developing).";
      suggested = 2;
    } else if (base === 3 && opt === 0) {
      text = "All 3 baseline checks met \u2014 typically Level 3 (Defined / ENISA baseline).";
      suggested = 3;
    } else {
      text = "All baseline + optimised checks met \u2014 typically Level 4 (Optimised).";
      suggested = 4;
    }
    if (opt === 1 && base < 3) {
      text += " Note: Level 4 requires meeting all 3 baseline checks first.";
    }
    return { text: text, suggested: suggested };
  }

  // Offline discussion prompt: static bank text + ephemeral Yes/No ticks.
  // Never includes the current 0-4 score, organisation name, or notes.
  function selfCheckPromptText(question, ticks) {
    var sc = selfCheckFor(question);
    if (!sc) {
      return "";
    }
    var marks = Array.isArray(ticks) ? ticks : [];
    var lines = [];
    lines.push("Act as an experienced NIS2 assessor with practical cybersecurity, IT/DevOps, operational, and governance expertise. Help me evaluate my organisation's maturity for the NIS2 question below (adapted from the ENISA Technical Implementation Guidance for EU 2024/2690).");
    lines.push("");
    lines.push("Question " + (question.enisaRef ? String(question.enisaRef) : "") + ": " + String(question.prompt || ""));
    lines.push("");
    lines.push("Maturity rubric (0\u20134):");
    var levelNames = ["Non-Existent", "Initial", "Developing", "Defined", "Optimised"];
    try {
      var globalBank = root.NIS2_ASSESSMENT;
      if (globalBank && Array.isArray(globalBank.maturityLevels)) {
        for (var li = 0; li < globalBank.maturityLevels.length; li++) {
          var ml = globalBank.maturityLevels[li];
          if (ml && typeof ml.level === "number" && ml.level >= 0 && ml.level <= 4 && ml.label) {
            levelNames[ml.level] = String(ml.label);
          }
        }
      }
    } catch (errBank) {
      // Static fallback below stays.
    }
    for (var level = 0; level <= 4; level++) {
      var rubric = rubricText(question, level);
      lines.push("Level " + level + " \u2013 " + levelNames[level] + (rubric ? ": " + rubric : ""));
    }
    lines.push("");
    lines.push("My Reality Check (Yes = met today, No/Unsure = not met or uncertain):");
    var all = sc.baseline.concat(sc.optimised);
    var baseYes = 0;
    var optYes = 0;
    for (var i = 0; i < all.length; i++) {
      var yes = marks[i] === true;
      if (yes) {
        if (i < sc.baseline.length) {
          baseYes++;
        } else {
          optYes++;
        }
      }
      lines.push("[" + (yes ? "Yes" : "No/Unsure") + "] " + all[i]);
    }
    lines.push("");
    lines.push("Instructions:");
    if (baseYes < sc.baseline.length) {
      lines.push("1. Ask me 2\u20133 short, practical questions about my environment to clarify the No/Unsure areas (stay vendor-neutral and do not assume specific products).");
      lines.push("2. After I answer, tell me which maturity level (0\u20134) best fits, explain why in plain language, and list the concrete evidence or gap separating me from Level 3.");
    } else if (optYes < sc.optimised.length) {
      lines.push("1. Ask me 2\u20133 short, practical questions about my environment to verify my baseline controls and clarify the Level 4 check (stay vendor-neutral and do not assume specific products).");
      lines.push("2. After I answer, confirm whether Level 3 fits, explain why in plain language, and list the concrete evidence or gap separating me from Level 4.");
    } else {
      lines.push("1. Ask me 2\u20133 short, practical questions about my environment to stress-test my answers (stay vendor-neutral and do not assume specific products).");
      lines.push("2. After I answer, confirm whether Level 4 genuinely fits and flag any audit blind spots or evidence an assessor would ask to see.");
    }
    return lines.join("\n");
  }

  // Educational offline AI prompt: helps a user understand why a NIS2 / ENISA
  // requirement exists, what the law actually mandates vs. optional technical
  // standards, and what audit evidence or risk acceptance looks like.
  // Never includes org name, score, or user notes (vendor-neutral, offline).
  function explainRequirementPromptText(question) {
    if (!question || typeof question !== "object") {
      return "";
    }
    var ref = question.enisaRef ? String(question.enisaRef) : "";
    var prompt = question.prompt || question.title || question.id || "";
    var guidanceList = Array.isArray(question.guidance)
      ? question.guidance.filter(function (g) { return typeof g === "string" && g.trim().length > 0; })
      : [];
    var evidenceList = Array.isArray(question.auditEvidence)
      ? question.auditEvidence.filter(function (e) { return typeof e === "string" && e.trim().length > 0; })
      : [];
    var standardsText = formatStandardRefs(question.standardRefs);
    var lines = [
      "Act as a knowledgeable, vendor-neutral NIS2 & ENISA compliance educator who explains regulatory requirements in plain English to IT, DevOps, and security practitioners.",
      "",
      "Help me understand this NIS2 requirement and how the assessment question below connects to it:",
      "Question" + (ref ? " (" + ref + ")" : "") + ": " + prompt
    ];
    if (ref) {
      lines.push("ENISA Technical Implementation Guidance reference: " + ref + " (Commission Implementing Regulation (EU) 2024/2690, v1.0).");
    }
    if (standardsText) {
      lines.push("Related standards: " + standardsText);
    }
    if (guidanceList.length > 0) {
      lines.push("", "Guidance context:");
      for (var gi = 0; gi < guidanceList.length; gi++) {
        lines.push("- " + guidanceList[gi]);
      }
    }
    if (evidenceList.length > 0) {
      lines.push("", "Examples of ENISA audit evidence:");
      for (var ei = 0; ei < evidenceList.length; ei++) {
        lines.push("- " + evidenceList[ei]);
      }
    }
    lines.push(
      "",
      "Please break this down for me:",
      "1. Why does this requirement exist in NIS2, and what real-world attack or operational failure is it meant to prevent?",
      "2. What does NIS2 / ENISA actually mandate (outcome-based) versus which technical standards or tools are optional ways to prove it?",
      "3. What does practical 'good enough' (Level 3) look like day-to-day, and when is a documented Annex 2.1 risk acceptance with compensating controls a reasonable alternative?",
      "4. What concrete audit evidence would an assessor expect to see?",
      "Keep your explanation practical, vendor-neutral, and free of legal jargon, then invite me to ask follow-up questions about my environment."
    );
    return lines.join("\n");
  }

  function copyTextWithFallback(doc, text, clipboard) {
    var done = false;
    try {
      var clip = clipboard || null;
      if (!clip && typeof navigator !== "undefined" && navigator.clipboard) {
        clip = navigator.clipboard;
      }
      if (!clip && typeof root.navigator !== "undefined" && root.navigator && root.navigator.clipboard) {
        clip = root.navigator.clipboard;
      }
      if (clip && typeof clip.writeText === "function") {
        var maybe = clip.writeText(String(text));
        if (maybe && typeof maybe.catch === "function") {
          maybe.catch(function () {
            // Clipboard denial is not fatal; the fallback below still helps.
          });
        }
        done = true;
      }
    } catch (errClip) {
      done = false;
    }
    if (!done) {
      try {
        var scope = doc || (typeof document !== "undefined" ? document : null);
        if (scope && typeof scope.createElement === "function") {
          var area = scope.createElement("textarea");
          try {
            area.value = String(text);
          } catch (errVal) {
            // Ignore.
          }
          try {
            area.setAttribute("readonly", "readonly");
          } catch (errRo) {
            // Ignore.
          }
          if (area && typeof area.select === "function") {
            try {
              area.select();
            } catch (errSel) {
              // Best effort only.
            }
          }
          if (typeof scope.execCommand === "function") {
            try {
              scope.execCommand("copy");
              done = true;
            } catch (errExec) {
              // Best effort only.
            }
          }
        }
      } catch (errFall) {
        // Best effort only.
      }
    }
    return done;
  }

  function buildQuestion(doc, bank, question, responses, onAnswer, opts) {
    var readOnlyOpt = opts && opts.readOnly === true;
    var entry = currentEntry(responses, question.id);
    var baseClass = "nis2-question";
    if (entry.score !== null && entry.na !== true && entry.unknown !== true) {
      baseClass += " is-answered";
    }
    if (entry.na === true) {
      baseClass += " is-na";
    }
    if (entry.unknown === true) {
      baseClass += " is-unknown";
    }
    var article = makeEl(doc, "article", baseClass);
    article.setAttribute("data-question", question.id);

    var fieldset = makeEl(doc, "fieldset", "nis2-scale");
    var legend = doc.createElement("legend");
    var promptEl = makeEl(doc, "span", "nis2-prompt");
    setText(promptEl, question.prompt);
    legend.appendChild(promptEl);
    var refEl = makeEl(doc, "span", "nis2-ref");
    setText(refEl, question.enisaRef ? String(question.enisaRef) : "");
    legend.appendChild(refEl);
    fieldset.appendChild(legend);

    // NIS-092a: collapsed Reality Check directly under the prompt / above
    // the 0-4 radios. Ephemeral only; never persisted, exported, or scored.
    var scoreHelper = null;
    var scoreHelperBoxes = [];
    var scoreHelperSuggestion = null;
    var scoreHelperApply = null;
    var scoreHelperCopy = null;
    var scoreHelperCopyStatus = null;
    var scoreHelperRef = selfCheckFor(question);
    function currentHelperTicks() {
      var out = [];
      for (var bi = 0; bi < scoreHelperBoxes.length; bi++) {
        var box = scoreHelperBoxes[bi];
        var checked = false;
        try {
          if (typeof box.checked === "boolean") {
            checked = box.checked;
          } else {
            checked = box.getAttribute("checked") === "checked";
          }
        } catch (errTick) {
          checked = box.getAttribute("checked") === "checked";
        }
        out.push(checked === true);
      }
      return out;
    }
    function refreshScoreHelper(snapshot) {
      if (!scoreHelper) {
        return;
      }
      var snap = snapshot || currentEntry(responses, question.id);
      var ticks = currentHelperTicks();
      var b = 0;
      var o = 0;
      for (var ti = 0; ti < ticks.length; ti++) {
        if (ticks[ti] === true) {
          if (ti < 3) {
            b++;
          } else {
            o++;
          }
        }
      }
      var guide = selfCheckSuggestion(b, o);
      if (scoreHelperSuggestion) {
        if (snap.na === true) {
          setText(scoreHelperSuggestion, "Marked Not Applicable \u2014 uncheck N/A to score.");
        } else {
          setText(scoreHelperSuggestion, guide.text);
        }
      }
      if (scoreHelperApply) {
        var editable = readOnlyOpt !== true && snap.na !== true;
        var enabled = editable && guide.suggested !== null;
        setDisabled(scoreHelperApply, !enabled);
        if (guide.suggested !== null && editable) {
          setText(scoreHelperApply, "Apply Level " + guide.suggested);
        } else if (guide.suggested !== null) {
          setText(scoreHelperApply, "Apply Level " + guide.suggested);
        } else {
          setText(scoreHelperApply, "Apply suggestion");
        }
        // Keep the suggestion level on the button for tests and AT.
        try {
          if (guide.suggested !== null) {
            scoreHelperApply.setAttribute("data-suggested", String(guide.suggested));
          } else if (typeof scoreHelperApply.removeAttribute === "function") {
            scoreHelperApply.removeAttribute("data-suggested");
          }
        } catch (errAttr) {
          // Ignore when unsupported.
        }
      }
      // N/A collapses the helper so the form stays uncluttered.
      try {
        if (snap.na === true) {
          if (typeof scoreHelper.removeAttribute === "function" && scoreHelper.getAttribute("open") !== null) {
            scoreHelper.removeAttribute("open");
          }
        }
      } catch (errCollapse) {
        // Ignore when unsupported.
      }
    }
    if (scoreHelperRef) {
      scoreHelper = makeEl(doc, "details", "nis2-score-helper");
      var helperSummary = doc.createElement("summary");
      setText(helperSummary, "Help me score this (Reality Check)");
      scoreHelper.appendChild(helperSummary);
      var helperIntro = makeEl(doc, "p", "nis2-score-helper-intro");
      setText(
        helperIntro,
        "Tick what is true for your environment. This only suggests a level \u2014 it never changes your answer automatically."
      );
      scoreHelper.appendChild(helperIntro);
      var allChecks = scoreHelperRef.baseline.concat(scoreHelperRef.optimised);
      for (var ci = 0; ci < allChecks.length; ci++) {
        (function (idx) {
          var row = makeEl(doc, "label", "nis2-score-check");
          var box = doc.createElement("input");
          box.setAttribute("type", "checkbox");
          box.setAttribute("id", "nis2-sc-" + question.id + "-" + idx);
          box.setAttribute("name", "nis2-sc-" + question.id + "-" + idx);
          try {
            box.checked = false;
          } catch (errBox) {
            // Fake DOM: attribute carries the state.
          }
          row.appendChild(box);
          var span = makeEl(doc, "span", "nis2-score-check-text");
          setText(span, allChecks[idx]);
          row.appendChild(span);
          if (typeof box.addEventListener === "function") {
            box.addEventListener("change", function () {
              var isChecked = false;
              try {
                if (typeof box.checked === "boolean") {
                  isChecked = box.checked;
                } else {
                  isChecked = box.getAttribute("checked") === "checked";
                }
              } catch (errRead) {
                isChecked = box.getAttribute("checked") === "checked";
              }
              try {
                if (isChecked) {
                  box.setAttribute("checked", "checked");
                } else if (typeof box.removeAttribute === "function") {
                  box.removeAttribute("checked");
                }
              } catch (errSync) {
                // Ignore when unsupported.
              }
              refreshScoreHelper();
            });
          }
          scoreHelperBoxes.push(box);
          scoreHelper.appendChild(row);
        })(ci);
      }
      scoreHelperSuggestion = makeEl(doc, "p", "nis2-score-suggestion");
      scoreHelperSuggestion.setAttribute("aria-live", "polite");
      scoreHelperSuggestion.setAttribute("id", "nis2-score-suggestion-" + question.id);
      setText(scoreHelperSuggestion, selfCheckSuggestion(0, 0).text);
      scoreHelper.appendChild(scoreHelperSuggestion);
      scoreHelperApply = doc.createElement("button");
      scoreHelperApply.setAttribute("type", "button");
      scoreHelperApply.setAttribute("id", "nis2-score-apply-" + question.id);
      try {
        scoreHelperApply.setAttribute("class", "nis2-score-apply");
      } catch (errCls) {
        // Ignore when unsupported.
      }
      setText(scoreHelperApply, "Apply suggestion");
      setDisabled(scoreHelperApply, true);
      scoreHelper.appendChild(scoreHelperApply);
      scoreHelperCopy = doc.createElement("button");
      scoreHelperCopy.setAttribute("type", "button");
      scoreHelperCopy.setAttribute("id", "nis2-score-copy-" + question.id);
      try {
        scoreHelperCopy.setAttribute("class", "nis2-score-copy");
      } catch (errCopyCls) {
        // Ignore when unsupported.
      }
      setText(scoreHelperCopy, "Copy discussion prompt (offline, nothing is sent)");
      scoreHelper.appendChild(scoreHelperCopy);
      var copyNote = makeEl(doc, "p", "nis2-score-copy-note");
      setText(
        copyNote,
        "Copies a generic, vendor-neutral prompt (no organisation name, score, or notes included). Do not paste confidential details into unapproved AI tools."
      );
      scoreHelper.appendChild(copyNote);
      scoreHelperCopyStatus = makeEl(doc, "p", "nis2-score-copy-status");
      scoreHelperCopyStatus.setAttribute("aria-live", "polite");
      scoreHelperCopyStatus.setAttribute("id", "nis2-score-copy-status-" + question.id);
      setText(scoreHelperCopyStatus, "");
      scoreHelper.appendChild(scoreHelperCopyStatus);
      if (typeof scoreHelperCopy.addEventListener === "function") {
        scoreHelperCopy.addEventListener("click", function () {
          var promptText = selfCheckPromptText(question, currentHelperTicks());
          var ok = copyTextWithFallback(doc, promptText, null);
          setText(
            scoreHelperCopyStatus,
            ok
              ? "Discussion prompt copied. Paste it into your approved AI assistant \u2014 nothing was sent anywhere."
              : "Copy unavailable in this browser. Select the prompt manually: " + promptText.slice(0, 120) + "\u2026"
          );
        });
      }
      fieldset.appendChild(scoreHelper);
    }

    var live = makeEl(doc, "p", "nis2-selected-rubric");
    live.setAttribute("aria-live", "polite");
    live.setAttribute("id", "nis2-selected-" + question.id);
    fieldset.appendChild(live);

    var optionsWrap = makeEl(doc, "div", "nis2-options");
    optionsWrap.setAttribute("role", "presentation");

    function refreshLive(snapshot) {
      var snap = snapshot || currentEntry(responses, question.id);
      if (snap.na === true) {
        if (snap.naJustification.replace(/^\s+|\s+$/g, "").length > 0) {
          setText(live, "Marked Not applicable. Excluded from averages and listed in the report.");
        } else {
          setText(live, "Marked Not applicable. Add a justification below. Excluded from averages.");
        }
        return;
      }
      if (snap.unknown === true) {
        setText(live, "Marked for follow-up. Excluded from averages until another team answers. Add an Owner note below.");
        return;
      }
      if (snap.score === null || snap.score === undefined) {
        setText(live, "No answer yet. Unanswered questions are excluded from averages.");
      } else {
        var label = maturityLabel(bank, snap.score);
        var rubric = rubricText(question, snap.score);
        var msg = "Selected " + snap.score + (label ? " \u2013 " + label : "") + (rubric ? ": " + rubric : "");
        setText(live, msg);
      }
    }
    refreshLive(entry);

    function notify(snapshot) {
      if (typeof onAnswer === "function") {
        var payload = {
          score: snapshot.score,
          notes: snapshot.notes,
          na: snapshot.na,
          naJustification: snapshot.naJustification
        };
        if (snapshot.unknown === true) {
          payload.unknown = true;
        }
        onAnswer(question.id, payload);
      }
    }

    function refreshArticleClass(snapshot) {
      var cls = "nis2-question";
      if (snapshot.score !== null && snapshot.na !== true && snapshot.unknown !== true) {
        cls += " is-answered";
      }
      if (snapshot.na === true) {
        cls += " is-na";
      }
      if (snapshot.unknown === true) {
        cls += " is-unknown";
      }
      if (article.setAttribute) {
        article.setAttribute("class", cls);
      }
    }

    var radioInputs = [];

    function handleScore(level) {
      var current = currentEntry(responses, question.id);
      // While N/A or Don't know is checked the radios are disabled; ignore stray events.
      if (current.na === true || current.unknown === true) {
        return;
      }
      current.score = level;
      // Answering with a score resolves a previous follow-up flag.
      current.unknown = false;
      var merged = writeEntry(responses, question.id, current);
      refreshArticleClass(merged);
      refreshLive(merged);
      refreshUnknownHint(merged);
      refreshScoreHelper(merged);
      notify(merged);
    }

    // NIS-092a: Apply button writes the suggested level (clearing unknown,
    // matching radio-click behaviour). Disabled at b = 0, in N/A, and in
    // read-only/Merged views so it can never bypass the read-only guard.
    function applySuggestedScore() {
      var ticks = currentHelperTicks();
      var b = 0;
      var o = 0;
      for (var ai = 0; ai < ticks.length; ai++) {
        if (ticks[ai] === true) {
          if (ai < 3) {
            b++;
          } else {
            o++;
          }
        }
      }
      var guide = selfCheckSuggestion(b, o);
      if (guide.suggested === null) {
        return;
      }
      var current = currentEntry(responses, question.id);
      if (current.na === true || readOnlyOpt === true) {
        return;
      }
      current.score = guide.suggested;
      current.unknown = false;
      var merged = writeEntry(responses, question.id, current);
      // Sync the radios to the applied level.
      for (var rj = 0; rj < radioInputs.length; rj++) {
        var radio = radioInputs[rj];
        var val = null;
        try {
          val = radio.getAttribute("value");
        } catch (errVal) {
          val = null;
        }
        var isTarget = String(val) === String(guide.suggested);
        try {
          radio.checked = isTarget;
        } catch (errChk) {
          // Fake DOM: attribute carries the state.
        }
        try {
          if (isTarget) {
            radio.setAttribute("checked", "checked");
          } else if (typeof radio.removeAttribute === "function") {
            radio.removeAttribute("checked");
          }
        } catch (errSync) {
          // Ignore when unsupported.
        }
      }
      refreshArticleClass(merged);
      refreshLive(merged);
      refreshUnknownHint(merged);
      refreshScoreHelper(merged);
      notify(merged);
    }
    if (scoreHelperApply && typeof scoreHelperApply.addEventListener === "function") {
      scoreHelperApply.addEventListener("click", applySuggestedScore);
    }
    refreshScoreHelper(entry);

    for (var level = 0; level <= 4; level++) {
      var optionEl = buildOption(doc, bank, question, level, entry, handleScore, entry.na === true || entry.unknown === true);
      // Collect the radio inputs so the N/A toggle can enable/disable them.
      var found = null;
      if (optionEl && optionEl.children) {
        for (var oi = 0; oi < optionEl.children.length; oi++) {
          var child = optionEl.children[oi];
          if (child && child.tagName === "INPUT") {
            found = child;
            break;
          }
        }
      }
      if (found) {
        radioInputs.push(found);
      }
      optionsWrap.appendChild(optionEl);
    }
    fieldset.appendChild(optionsWrap);
    article.appendChild(fieldset);

    var notesWrap = makeEl(doc, "div", "nis2-notes");
    var notesLabel = doc.createElement("label");
    notesLabel.setAttribute("for", "nis2-notes-" + question.id);
    setText(notesLabel, "Notes for " + question.id);
    notesWrap.appendChild(notesLabel);
    var notes = doc.createElement("textarea");
    notes.setAttribute("id", "nis2-notes-" + question.id);
    notes.setAttribute("name", "nis2-notes-" + question.id);
    notes.setAttribute("rows", "2");
    // Real DOM uses the value property; the fake DOM in tests mirrors it to
    // an attribute so assertions can read it back.
    try {
      notes.value = entry.notes;
    } catch (err) {
      // Ignore when unsupported.
    }
    notes.setAttribute("value", entry.notes);
    setText(notes, entry.notes);
    if (typeof notes.addEventListener === "function") {
      notes.addEventListener("input", function () {
        var nextValue = "";
        try {
          nextValue = typeof notes.value === "string" ? notes.value : notes.textContent;
        } catch (err2) {
          nextValue = notes.textContent;
        }
        // Keep the mirrored attribute in sync for fake-DOM assertions.
        try {
          notes.setAttribute("value", nextValue);
        } catch (err3) {
          // Ignore when unsupported.
        }
        var current = currentEntry(responses, question.id);
        current.notes = nextValue;
        var merged = writeEntry(responses, question.id, current);
        notify(merged);
      });
    }
    notesWrap.appendChild(notes);
    article.appendChild(notesWrap);

    // FR-A6: N/A with justification. The checkbox marks the question as not
    // applicable; the justification is required and is shown in the report.
    var naWrap = makeEl(doc, "div", "nis2-na");
    var naLabel = doc.createElement("label");
    naLabel.setAttribute("class", "nis2-na-label");
    naLabel.setAttribute("for", "nis2-na-" + question.id);
    var naBox = doc.createElement("input");
    naBox.setAttribute("type", "checkbox");
    naBox.setAttribute("id", "nis2-na-" + question.id);
    naBox.setAttribute("name", "nis2-na-" + question.id);
    if (entry.na === true) {
      naBox.setAttribute("checked", "checked");
      try {
        naBox.checked = true;
      } catch (errNa) {
        // Fake DOM: attribute carries the state.
      }
    } else {
      try {
        naBox.checked = false;
      } catch (errNa2) {
        // Ignore when unsupported.
      }
    }
    naLabel.appendChild(naBox);
    var naText = makeEl(doc, "span", "nis2-na-text");
    setText(naText, "Not applicable to my organisation");
    naLabel.appendChild(naText);
    naWrap.appendChild(naLabel);

    var naWhyWrap = makeEl(doc, "div", "nis2-na-why");
    var naWhyLabel = doc.createElement("label");
    naWhyLabel.setAttribute("for", "nis2-na-why-" + question.id);
    setText(naWhyLabel, "Justification (required when Not applicable is checked)");
    naWhyWrap.appendChild(naWhyLabel);
    var naWhy = doc.createElement("textarea");
    naWhy.setAttribute("id", "nis2-na-why-" + question.id);
    naWhy.setAttribute("name", "nis2-na-why-" + question.id);
    naWhy.setAttribute("rows", "2");
    try {
      naWhy.value = entry.naJustification;
    } catch (errWhy) {
      // Ignore when unsupported.
    }
    naWhy.setAttribute("value", entry.naJustification);
    setText(naWhy, entry.naJustification);
    naWhyWrap.appendChild(naWhy);
    var naHint = makeEl(doc, "p", "nis2-na-hint");
    naHint.setAttribute("id", "nis2-na-hint-" + question.id);
    naHint.setAttribute("aria-live", "polite");
    naWhyWrap.appendChild(naHint);
    naWrap.appendChild(naWhyWrap);
    article.appendChild(naWrap);

    function refreshNaHint(snapshot) {
      if (snapshot.na !== true) {
        setText(naHint, "");
        return;
      }
      if (snapshot.naJustification.replace(/^\s+|\s+$/g, "").length === 0) {
        setText(naHint, "Please give a short justification so the report can show why this question does not apply.");
      } else {
        setText(naHint, "Marked Not applicable. Excluded from scores and listed in the report.");
      }
    }

    function refreshNaVisibility(snapshot) {
      // Keep the justification field in the DOM for screen readers and
      // tests; hide it visually when N/A is off via the hidden attribute.
      try {
        if (snapshot.na === true) {
          if (typeof naWhyWrap.removeAttribute === "function") {
            naWhyWrap.removeAttribute("hidden");
          }
        } else if (typeof naWhyWrap.setAttribute === "function") {
          naWhyWrap.setAttribute("hidden", "hidden");
        }
      } catch (errVis) {
        // Ignore when unsupported.
      }
      for (var ri = 0; ri < radioInputs.length; ri++) {
        setDisabled(radioInputs[ri], snapshot.na === true);
      }
      refreshArticleClass(snapshot);
      refreshLive(snapshot);
      refreshNaHint(snapshot);
      refreshScoreHelper(snapshot);
    }

    refreshNaHint(entry);
    // Initial visibility sync (radios disabled when pre-marked N/A).
    (function initNa() {
      try {
        if (entry.na === true) {
          if (typeof naWhyWrap.removeAttribute === "function") {
            naWhyWrap.removeAttribute("hidden");
          }
        } else if (typeof naWhyWrap.setAttribute === "function") {
          naWhyWrap.setAttribute("hidden", "hidden");
        }
      } catch (errInit) {
        // Ignore when unsupported.
      }
    })();

    if (typeof naBox.addEventListener === "function") {
      naBox.addEventListener("change", function () {
        var checked = false;
        try {
          if (typeof naBox.checked === "boolean") {
            checked = naBox.checked;
          } else {
            checked = naBox.getAttribute("checked") === "checked";
          }
        } catch (errRead) {
          checked = naBox.getAttribute("checked") === "checked";
        }
        // Keep the attribute in sync for fake-DOM assertions.
        try {
          if (checked) {
            naBox.setAttribute("checked", "checked");
          } else if (typeof naBox.removeAttribute === "function") {
            naBox.removeAttribute("checked");
          }
        } catch (errSync) {
          // Ignore when unsupported.
        }
        var current = currentEntry(responses, question.id);
        current.na = checked === true;
        var merged = writeEntry(responses, question.id, current);
        refreshNaVisibility(merged);
        notify(merged);
      });
    }

    if (typeof naWhy.addEventListener === "function") {
      naWhy.addEventListener("input", function () {
        var nextValue = "";
        try {
          nextValue = typeof naWhy.value === "string" ? naWhy.value : naWhy.textContent;
        } catch (errW2) {
          nextValue = naWhy.textContent;
        }
        try {
          naWhy.setAttribute("value", nextValue);
        } catch (errW3) {
          // Ignore when unsupported.
        }
        var current = currentEntry(responses, question.id);
        current.naJustification = nextValue;
        var merged = writeEntry(responses, question.id, current);
        refreshNaHint(merged);
        refreshLive(merged);
        notify(merged);
      });
    }

    // NIS-090: Don't know / Needs follow-up toggle. Marks the question as
    // applicable-but-unanswered (excluded from scoring, listed for
    // follow-up with an Owner note convention). Checking it clears any
    // numeric score (radios disabled while checked); unchecking restores
    // the prior flow without deleting notes.
    var unknownWrap = makeEl(doc, "div", "nis2-unknown");
    var unknownLabel = doc.createElement("label");
    unknownLabel.setAttribute("class", "nis2-unknown-label");
    unknownLabel.setAttribute("for", "nis2-unknown-" + question.id);
    var unknownBox = doc.createElement("input");
    unknownBox.setAttribute("type", "checkbox");
    unknownBox.setAttribute("id", "nis2-unknown-" + question.id);
    unknownBox.setAttribute("name", "nis2-unknown-" + question.id);
    if (entry.unknown === true) {
      unknownBox.setAttribute("checked", "checked");
      try {
        unknownBox.checked = true;
      } catch (errUn) {
        // Fake DOM: attribute carries the state.
      }
    } else {
      try {
        unknownBox.checked = false;
      } catch (errUn2) {
        // Ignore when unsupported.
      }
    }
    unknownLabel.appendChild(unknownBox);
    var unknownText = makeEl(doc, "span", "nis2-unknown-text");
    setText(unknownText, "Don't know / Needs follow-up");
    unknownLabel.appendChild(unknownText);
    unknownWrap.appendChild(unknownLabel);
    var unknownHint = makeEl(doc, "p", "nis2-unknown-hint");
    unknownHint.setAttribute("id", "nis2-unknown-hint-" + question.id);
    unknownHint.setAttribute("aria-live", "polite");
    unknownWrap.appendChild(unknownHint);
    naWrap.appendChild(unknownWrap);

    function refreshUnknownHint(snapshot) {
      if (snapshot.unknown !== true) {
        setText(unknownHint, "");
        return;
      }
      setText(unknownHint, "Marked for follow-up (e.g. Owner: <team> — check with the owning team). Excluded from scores and listed under Open / Needs Follow-Up.");
    }

    function refreshUnknownVisibility(snapshot) {
      var disabled = snapshot.na === true || snapshot.unknown === true;
      for (var ui = 0; ui < radioInputs.length; ui++) {
        setDisabled(radioInputs[ui], disabled);
      }
      refreshArticleClass(snapshot);
      refreshLive(snapshot);
      refreshUnknownHint(snapshot);
      refreshScoreHelper(snapshot);
    }

    refreshUnknownHint(entry);
    // Extend the N/A visibility hook so both toggles disable the radios.
    var baseRefreshNaVisibility = refreshNaVisibility;
    refreshNaVisibility = function (snapshot) {
      baseRefreshNaVisibility(snapshot);
      refreshUnknownHint(snapshot);
      refreshScoreHelper(snapshot);
      var disabled = snapshot.na === true || snapshot.unknown === true;
      for (var rj = 0; rj < radioInputs.length; rj++) {
        setDisabled(radioInputs[rj], disabled);
      }
      if (snapshot.na !== true && snapshot.unknown === true) {
        setText(live, "Marked for follow-up. Excluded from averages until another team answers. Add an Owner note below.");
      }
    };

    if (typeof unknownBox.addEventListener === "function") {
      unknownBox.addEventListener("change", function () {
        var checked = false;
        try {
          if (typeof unknownBox.checked === "boolean") {
            checked = unknownBox.checked;
          } else {
            checked = unknownBox.getAttribute("checked") === "checked";
          }
        } catch (errRU) {
          checked = unknownBox.getAttribute("checked") === "checked";
        }
        try {
          if (checked) {
            unknownBox.setAttribute("checked", "checked");
          } else if (typeof unknownBox.removeAttribute === "function") {
            unknownBox.removeAttribute("checked");
          }
        } catch (errSU) {
          // Ignore when unsupported.
        }
        var current = currentEntry(responses, question.id);
        if (checked === true) {
          current.unknown = true;
          current.score = null;
        } else {
          current.unknown = false;
        }
        var merged = writeEntry(responses, question.id, current);
        refreshUnknownVisibility(merged);
        refreshNaHint(merged);
        notify(merged);
      });
    }

    var evidence = makeEl(doc, "details", "nis2-evidence");
    var summary = doc.createElement("summary");
    var evidenceList = Array.isArray(question.auditEvidence) ? question.auditEvidence : [];
    var guidanceList = Array.isArray(question.guidance)
      ? question.guidance.filter(function (g) { return typeof g === "string" && g.trim().length > 0; })
      : [];
    setText(
      summary,
      guidanceList.length > 0
        ? "Guidance & Audit evidence (" + evidenceList.length + ")"
        : "Audit evidence (" + evidenceList.length + ")"
    );
    evidence.appendChild(summary);
    var source = makeEl(doc, "p", "nis2-source");
    setText(source, evidenceSourceLabel(question.enisaRef));
    evidence.appendChild(source);
    var standardsText = formatStandardRefs(question.standardRefs);
    if (standardsText) {
      var standards = makeEl(doc, "p", "nis2-standards");
      setText(standards, standardsText);
      evidence.appendChild(standards);
    }
    if (guidanceList.length > 0) {
      var guidanceBox = makeEl(doc, "div", "nis2-guidance");
      var guidanceHead = makeEl(doc, "p", "nis2-guidance-heading");
      setText(guidanceHead, "What good looks like");
      guidanceBox.appendChild(guidanceHead);
      for (var gi = 0; gi < guidanceList.length; gi++) {
        var gItem = makeEl(doc, "p", "nis2-guidance-item");
        setText(gItem, guidanceList[gi]);
        guidanceBox.appendChild(gItem);
      }
      evidence.appendChild(guidanceBox);
      var evidenceHead = makeEl(doc, "p", "nis2-evidence-heading");
      setText(evidenceHead, "Examples of audit evidence");
      evidence.appendChild(evidenceHead);
    }
    var list = makeEl(doc, "ul", "nis2-evidence-list");
    for (var i = 0; i < evidenceList.length; i++) {
      var item = doc.createElement("li");
      setText(item, evidenceList[i]);
      list.appendChild(item);
    }
    evidence.appendChild(list);

    var explainWrap = makeEl(doc, "div", "nis2-explain-prompt");
    var explainBtn = doc.createElement("button");
    explainBtn.setAttribute("type", "button");
    explainBtn.setAttribute("id", "nis2-explain-copy-" + question.id);
    try {
      explainBtn.setAttribute("class", "nis2-score-copy nis2-explain-copy");
    } catch (errExpCls) {
      // Ignore when unsupported.
    }
    setText(explainBtn, "Copy \"Explain this requirement\" prompt (offline, nothing is sent)");
    explainWrap.appendChild(explainBtn);
    var explainNote = makeEl(doc, "p", "nis2-score-copy-note");
    setText(
      explainNote,
      "Copies a vendor-neutral learning prompt with this question's ENISA reference, guidance, and evidence examples (no organisation name, score, or notes included)."
    );
    explainWrap.appendChild(explainNote);
    var explainStatus = makeEl(doc, "p", "nis2-score-copy-status");
    explainStatus.setAttribute("aria-live", "polite");
    explainStatus.setAttribute("id", "nis2-explain-copy-status-" + question.id);
    setText(explainStatus, "");
    explainWrap.appendChild(explainStatus);
    if (typeof explainBtn.addEventListener === "function") {
      explainBtn.addEventListener("click", function () {
        var promptText = explainRequirementPromptText(question);
        var ok = copyTextWithFallback(doc, promptText, null);
        setText(
          explainStatus,
          ok
            ? "Learning prompt copied. Paste it into your approved AI assistant \u2014 nothing was sent anywhere."
            : "Copy unavailable in this browser. Select the prompt manually: " + promptText.slice(0, 120) + "\u2026"
        );
      });
    }
    evidence.appendChild(explainWrap);
    article.appendChild(evidence);

    return article;
  }

  function syncProgressBar(bar, answered, total) {
    var pct = percentOf(answered, total);
    try {
      bar.setAttribute("max", String(total));
    } catch (err) {
      // Ignore when unsupported.
    }
    try {
      bar.setAttribute("value", String(answered));
    } catch (err2) {
      // Ignore when unsupported.
    }
    try {
      bar.value = answered;
    } catch (err3) {
      // Fake DOM without a value property: attributes carry the state.
    }
    try {
      bar.max = total;
    } catch (err4) {
      // Optional; ignore when unsupported.
    }
    try {
      bar.setAttribute("aria-valuenow", String(pct));
      bar.setAttribute("aria-valuemin", "0");
      bar.setAttribute("aria-valuemax", "100");
    } catch (err5) {
      // Ignore when unsupported.
    }
  }

  function buildProgressNodes(doc, idPrefix, answered, total) {
    var label = makeEl(doc, "p", "nis2-progress-label");
    label.setAttribute("id", idPrefix);
    label.setAttribute("aria-live", "polite");
    setText(label, progressLabelText(answered, total));
    var bar = doc.createElement("progress");
    try {
      bar.setAttribute("class", "nis2-progress-bar");
    } catch (err) {
      // Ignore when unsupported.
    }
    // NIS-081 (WCAG 4.1.2): the native <progress> needs an accessible name.
    // Point it at the visible label above so screen readers announce what
    // the bar measures.
    try {
      bar.setAttribute("aria-labelledby", idPrefix);
    } catch (errLabel) {
      // Ignore when unsupported.
    }
    syncProgressBar(bar, answered, total);
    return { label: label, bar: bar };
  }

  function buildDomain(doc, bank, domain, responses, onAnswer, opts) {
    var readOnlyDomain = opts && opts.readOnly === true;
    var section = makeEl(doc, "section", "nis2-domain");
    section.setAttribute("data-domain", domain.id);
    var heading = doc.createElement("h3");
    var badge = makeEl(doc, "span", "nis2-chapter-badge");
    setText(badge, "Chapter " + domain.chapter);
    heading.appendChild(badge);
    var titleText = doc.createElement("span");
    // Leading space keeps "Chapter N Title" readable via textContent.
    setText(titleText, " " + domain.title);
    heading.appendChild(titleText);
    section.appendChild(heading);
    // NIS-016 FR-A5: per-chapter progress shown under the heading and kept
    // live as answers change. Text goes through textContent only (NFR-6).
    var dp = computeDomainProgress(domain, responses);
    var prog = makeEl(doc, "div", "nis2-domain-progress");
    prog.setAttribute("data-domain-progress", domain.id);
    var nodes = buildProgressNodes(doc, "nis2-progress-" + domain.id, dp.answered, dp.total);
    prog.appendChild(nodes.label);
    prog.appendChild(nodes.bar);
    section.appendChild(prog);
    // Expando refs let render() refresh without a DOM query; harmless in
    // real browsers and readable in the fake DOM used by tests.
    try {
      section._nis2ProgressLabel = nodes.label;
      section._nis2ProgressBar = nodes.bar;
      section._nis2DomainId = domain.id;
    } catch (err) {
      // Ignore when expandos are unsupported.
    }
    var questions = Array.isArray(domain.questions) ? domain.questions : [];
    for (var i = 0; i < questions.length; i++) {
      section.appendChild(buildQuestion(doc, bank, questions[i], responses, onAnswer, { readOnly: readOnlyDomain }));
    }
    return section;
  }

  // Walk a rendered tree for the first node with attr === value. Works in
  // real browsers and in the minimal fake DOM used by node --test (which
  // has no querySelector).
  function findNodeByAttr(root, attr, value) {
    if (!root) {
      return null;
    }
    if (root.getAttribute && typeof root.getAttribute === "function") {
      try {
        if (root.getAttribute(attr) === value) {
          return root;
        }
      } catch (err) {
        // Ignore and keep walking.
      }
    }
    var kids = root.children || root.childNodes || [];
    for (var i = 0; i < kids.length; i++) {
      var found = findNodeByAttr(kids[i], attr, value);
      if (found) {
        return found;
      }
    }
    return null;
  }

  function childByClass(root, className) {
    var kids = (root && (root.children || root.childNodes)) || [];
    for (var i = 0; i < kids.length; i++) {
      var cls = "";
      try {
        cls = kids[i] && kids[i].getAttribute ? kids[i].getAttribute("class") || "" : "";
      } catch (err) {
        cls = "";
      }
      if ((" " + cls + " ").indexOf(" " + className + " ") !== -1) {
        return kids[i];
      }
    }
    return null;
  }

  // Refresh overall + per-domain progress text and bars in place (no
  // re-render, so focus and open drawers are preserved). Safe to call after
  // any answer change or import; no-ops when progress nodes are absent.
  function refreshProgress(host, bank, responses) {
    if (!host) {
      return null;
    }
    var realBank = getBank(bank);
    if (!realBank) {
      return null;
    }
    var progress = computeProgress(realBank, responses || {});
    var overall = findNodeByAttr(host, "data-progress", "overall");
    if (overall) {
      var oLabel = childByClass(overall, "nis2-progress-label");
      var oBar = null;
      var oKids = overall.children || overall.childNodes || [];
      for (var oi = 0; oi < oKids.length; oi++) {
        var tag = oKids[oi] && oKids[oi].tagName ? String(oKids[oi].tagName).toUpperCase() : "";
        if (tag === "PROGRESS") {
          oBar = oKids[oi];
          break;
        }
      }
      if (oLabel) {
        setText(oLabel, "Overall progress: " + progressLabelText(progress.answered, progress.total));
      }
      if (oBar) {
        syncProgressBar(oBar, progress.answered, progress.total);
      }
    }
    for (var d = 0; d < progress.domains.length; d++) {
      var dp = progress.domains[d];
      var holder = findNodeByAttr(host, "data-domain-progress", dp.domainId);
      if (!holder) {
        continue;
      }
      var dLabel = childByClass(holder, "nis2-progress-label");
      var dBar = null;
      var dKids = holder.children || holder.childNodes || [];
      for (var bi = 0; bi < dKids.length; bi++) {
        var btag = dKids[bi] && dKids[bi].tagName ? String(dKids[bi].tagName).toUpperCase() : "";
        if (btag === "PROGRESS") {
          dBar = dKids[bi];
          break;
        }
      }
      if (dLabel) {
        setText(dLabel, progressLabelText(dp.answered, dp.total));
      }
      if (dBar) {
        syncProgressBar(dBar, dp.answered, dp.total);
      }
    }
    return progress;
  }

  // Render the full bank into host. Options: { bank, responses, onAnswer, doc,
  // visibleQuestionIds (NIS-090 profile filter), readOnly (NIS-090 merged guard) }.
  // Returns { domains, questions } counts, or null when the bank is missing.
  function render(host, options) {
    if (!host) {
      return null;
    }
    var opts = options || {};
    var bank = getBank(opts.bank);
    if (!bank) {
      return null;
    }
    var doc = opts.doc || host.ownerDocument || (typeof document !== "undefined" ? document : null);
    if (!doc || typeof doc.createElement !== "function") {
      return null;
    }
    var responses = opts.responses || {};
    var onAnswer = typeof opts.onAnswer === "function" ? opts.onAnswer : null;
    var visible = Array.isArray(opts.visibleQuestionIds) ? opts.visibleQuestionIds : null;
    var visibleSet = null;
    if (visible) {
      visibleSet = {};
      for (var vi = 0; vi < visible.length; vi++) {
        visibleSet[visible[vi]] = true;
      }
    }
    // NIS-090 Merged guard: read-only scores with an "Answer as…" prompt.
    // The guard node is rendered at the top when readOnly is true; the
    // question radios stay usable in the DOM for tests but the handler
    // below blocks writes and surfaces the picker message.
    var readOnly = opts.readOnly === true;

    while (host.firstChild) {
      host.removeChild(host.firstChild);
    }

    if (readOnly) {
      var guard = makeEl(doc, "p", "nis2-readonly-guard");
      guard.setAttribute("id", "nis2-readonly-guard");
      setText(guard, "Merged view is read-only. To answer, pick “Answer as…” by choosing a team instance in Team profile view above.");
      host.appendChild(guard);
    }

    // NIS-016 FR-A5: overall completion banner above the chapters.
    var initial = computeProgress(bank, responses);
    var overview = makeEl(doc, "div", "nis2-progress");
    overview.setAttribute("data-progress", "overall");
    var overviewNodes = buildProgressNodes(doc, "nis2-progress-overall", initial.answered, initial.total);
    setText(overviewNodes.label, "Overall progress: " + progressLabelText(initial.answered, initial.total));
    overview.appendChild(overviewNodes.label);
    overview.appendChild(overviewNodes.bar);
    host.appendChild(overview);

    // Wrap onAnswer so progress stays live without a full re-render
    // (preserves focus, open evidence drawers and textarea state).
    function liveOnAnswer(questionId, entry) {
      if (readOnly) {
        return;
      }
      if (onAnswer) {
        onAnswer(questionId, entry);
      }
      refreshProgress(host, bank, responses);
    }

    var wrap = makeEl(doc, "div", "nis2-domains");
    for (var d = 0; d < bank.domains.length; d++) {
      var domain = bank.domains[d];
      var filtered = domain;
      if (visibleSet) {
        var kept = [];
        var qs = Array.isArray(domain.questions) ? domain.questions : [];
        for (var qi = 0; qi < qs.length; qi++) {
          if (qs[qi] && visibleSet[qs[qi].id]) {
            kept.push(qs[qi]);
          }
        }
        if (kept.length === 0) {
          continue;
        }
        filtered = { id: domain.id, chapter: domain.chapter, title: domain.title, weight: domain.weight, questions: kept };
      }
      wrap.appendChild(buildDomain(doc, bank, filtered, responses, liveOnAnswer, { readOnly: readOnly }));
    }
    host.appendChild(wrap);
    return { domains: bank.domains.length, questions: countQuestions(bank) };
  }

  NIS2.assessmentUI = {
    render: render,
    refreshProgress: refreshProgress,
    buildQuestion: buildQuestion,
    buildDomain: buildDomain,
    selfCheckFor: selfCheckFor,
    selfCheckSuggestion: selfCheckSuggestion,
    selfCheckPromptText: selfCheckPromptText,
    explainRequirementPromptText: explainRequirementPromptText,
    copyTextWithFallback: copyTextWithFallback,
    getBank: function () {
      return getBank();
    },
    getBankFrom: getBank,
    maturityLabel: maturityLabel,
    rubricText: rubricText,
    optionLabel: optionLabel,
    normalizeResponse: normalizeResponse,
    countQuestions: countQuestions,
    evidenceSourceLabel: evidenceSourceLabel,
    formatStandardRefs: formatStandardRefs,
    isNotApplicable: isNotApplicable,
    isApplicable: isApplicable,
    hasNaJustification: hasNaJustification,
    isUnknown: isUnknown,
    isComplete: isComplete,
    percentOf: percentOf,
    progressLabelText: progressLabelText,
    computeDomainProgress: computeDomainProgress,
    computeProgress: computeProgress
  };
})(typeof window !== "undefined" ? window : globalThis);

if (typeof module !== "undefined") {
  module.exports = (typeof window !== "undefined" ? window : globalThis).NIS2;
}
