/* report.js: Markdown executive report (NIS-061, FR-P2). */
/* Classic script (SPEC 2.5): exposes window.NIS2.report, no fetch, no ES modules. */
/* All user-visible text is rendered with textContent only (NFR-6); Markdown */
/* builders return strings and never touch the DOM. */
(function (root) {
  "use strict";

  var NIS2 = root.NIS2 || (root.NIS2 = {});

  var REPORT_PREFIX = "nis2-report";
  var REPORT_ORG_FALLBACK = "Unnamed organisation";

  // NIS-009: every report carries the ENISA attribution (SPEC 7b).
  // Callers must insert the return value via textContent (NFR-6).
  function attributionText() {
    if (NIS2.strings && typeof NIS2.strings.reportAttribution === "function") {
      return NIS2.strings.reportAttribution();
    }
    return "";
  }

  // NIS-062: applicability statement (SPEC 1.3a). Prefers the shared strings
  // module so the footer and the reports never drift; falls back to a
  // verbatim copy so reports still carry it when strings.js loads separately.
  function applicabilityText() {
    try {
      if (NIS2.strings && typeof NIS2.strings.APPLICABILITY_STATEMENT === "string" &&
          NIS2.strings.APPLICABILITY_STATEMENT.replace(/^\s+|\s+$/g, "")) {
        return NIS2.strings.APPLICABILITY_STATEMENT;
      }
    } catch (err) {
      // Fall through to the verbatim copy below.
    }
    return "Applicability: this survey follows the ENISA Technical Implementation Guidance v1.0 " +
      "(June 2025) for Commission Implementing Regulation (EU) 2024/2690. " +
      "That Regulation legally applies to eight entity types \u2014 DNS service providers, " +
      "TLD name registries, cloud computing services, data centre services, " +
      "content delivery networks, managed service and managed security service providers, " +
      "online marketplaces, search engines and social networking platforms, " +
      "and trust service providers. For all other organisations the guidance is " +
      "voluntary good practice, not a legal requirement. " +
      "This tool gives an indicative self-assessment only; " +
      "national law and the competent national authority take precedence.";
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

  // --- NIS-061 Markdown executive report (FR-P2) ---------------------------
  // Content mirrors the printed report (FR-P1 / NIS-060): overall + score
  // table, ranked gap list, evidence checklist and the N/A section, plus
  // the shared attribution. Pure, never throws, works from file://.

  function oneLine(text) {
    return String(text == null ? "" : text).replace(/\s+/g, " ").replace(/^\s+|\s+$/g, "");
  }

  // Escape a Markdown table cell so prompts and evidence cannot break the
  // table: collapse whitespace, escape backslashes/pipes, avoid backticks.
  function reportCell(text) {
    var flat = oneLine(text);
    flat = flat.replace(/\\/g, "\\\\").replace(/\|/g, "\\|").replace(/`/g, "'");
    return flat;
  }

  // Inline body text: keep readable, avoid backticks starting code spans.
  function reportInline(text) {
    var flat = oneLine(text);
    return flat.replace(/\\/g, "\\\\").replace(/`/g, "'");
  }

  function slugifyOrganization(name) {
    var text = name == null ? "" : String(name).toLowerCase();
    try {
      text = text.normalize("NFKD").replace(/[\u0300-\u036f]/g, "");
    } catch (err) {
      // String.normalize may be missing in tiny sandboxes; use raw text.
    }
    var slug = text.replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");
    slug = slug.replace(/-{2,}/g, "-");
    if (!slug) {
      return "assessment";
    }
    if (slug.length > 50) {
      slug = slug.slice(0, 50).replace(/-+$/g, "");
    }
    if (!slug) {
      return "assessment";
    }
    return slug;
  }

  function datePartFromValue(value) {
    if (typeof value === "string") {
      var m = /^(\d{4})-(\d{2})-(\d{2})/.exec(value);
      if (m) {
        return m[1] + "-" + m[2] + "-" + m[3];
      }
    }
    try {
      var iso = new Date(value).toISOString();
      return iso.slice(0, 10);
    } catch (err) {
      try {
        return new Date().toISOString().slice(0, 10);
      } catch (err2) {
        return "unknown-date";
      }
    }
  }

  // Filename contract (FR-P2, mirrors FR-I1): nis2-report-<org>-<date>.md.
  function reportFilename(metadata, dateValue) {
    var org = "";
    if (metadata && typeof metadata.organization === "string") {
      org = metadata.organization;
    }
    if (!org.replace(/^\s+|\s+$/g, "")) {
      org = REPORT_ORG_FALLBACK;
    }
    return REPORT_PREFIX + "-" + slugifyOrganization(org) + "-" + datePartFromValue(dateValue) + ".md";
  }

  function generatedAtIso(options) {
    var opts = options && typeof options === "object" ? options : {};
    var candidates = [opts.now, opts.exportedAt];
    for (var i = 0; i < candidates.length; i++) {
      var c = candidates[i];
      if (c === null || c === undefined || c === "") {
        continue;
      }
      try {
        var d = c instanceof Date ? c : new Date(c);
        var iso = d.toISOString();
        if (typeof iso === "string" && iso.length >= 10) {
          return iso;
        }
      } catch (err) {
        // Try the next candidate.
      }
    }
    try {
      return new Date().toISOString();
    } catch (err2) {
      return "";
    }
  }

  function normalizeTargetLocal(value, fallback) {
    if (NIS2.scoring && typeof NIS2.scoring.normalizeTarget === "function") {
      try {
        return NIS2.scoring.normalizeTarget(value, fallback);
      } catch (err) {
        // Fall through to the local implementation.
      }
    }
    var fb = typeof fallback === "number" && isFinite(fallback) ? fallback : 3.0;
    var num = typeof value === "number" ? value : Number(value);
    if (typeof num === "number" && isFinite(num) && num >= 0 && num <= 4) {
      return num;
    }
    if (fb >= 0 && fb <= 4) {
      return fb;
    }
    return 3.0;
  }

  function normalizeEntryLocal(entry) {
    if (NIS2.scoring && typeof NIS2.scoring.normalizeResponse === "function") {
      try {
        return NIS2.scoring.normalizeResponse(entry);
      } catch (err) {
        // Fall through.
      }
    }
    if (typeof entry === "number" && entry >= 0 && entry <= 4 && Math.floor(entry) === entry) {
      return { score: entry, notes: "", na: false, naJustification: "" };
    }
    if (!entry || typeof entry !== "object") {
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

  function scoreOfLocal(entry) {
    if (NIS2.scoring && typeof NIS2.scoring.scoreOf === "function") {
      try {
        return NIS2.scoring.scoreOf(entry);
      } catch (err) {
        return null;
      }
    }
    var norm = normalizeEntryLocal(entry);
    if (norm.na === true) {
      return null;
    }
    return norm.score;
  }

  function isAnsweredLocal(entry) {
    if (NIS2.scoring && typeof NIS2.scoring.isAnswered === "function") {
      try {
        return NIS2.scoring.isAnswered(entry) === true;
      } catch (err) {
        return false;
      }
    }
    var norm = normalizeEntryLocal(entry);
    return norm.na !== true && norm.score !== null && norm.score !== undefined;
  }

  function domainScoreLocal(domain, responses) {
    if (NIS2.scoring && typeof NIS2.scoring.domainScore === "function") {
      try {
        return NIS2.scoring.domainScore(domain, responses);
      } catch (err) {
        // Fall through to the local mean.
      }
    }
    if (!domain || !Array.isArray(domain.questions) || domain.questions.length === 0) {
      return null;
    }
    var resp = responses && typeof responses === "object" ? responses : {};
    var sum = 0;
    var count = 0;
    for (var i = 0; i < domain.questions.length; i++) {
      var q = domain.questions[i] || {};
      if (!q.id) {
        continue;
      }
      var s = scoreOfLocal(resp[q.id]);
      if (typeof s === "number" && isFinite(s)) {
        sum += s;
        count += 1;
      }
    }
    if (count === 0) {
      return null;
    }
    return sum / count;
  }

  function overallLocal(bank, responses) {
    try {
      if (NIS2.scoring && typeof NIS2.scoring.computeOverall === "function") {
        return NIS2.scoring.computeOverall(bank, responses);
      }
    } catch (err) {
      // Fall through.
    }
    var domains = bank && Array.isArray(bank.domains) ? bank.domains : [];
    var resp = responses && typeof responses === "object" ? responses : {};
    var weightedSum = 0;
    var weightSum = 0;
    for (var i = 0; i < domains.length; i++) {
      var domain = domains[i] || {};
      if (!domain.id) {
        continue;
      }
      var s = domainScoreLocal(domain, resp);
      if (typeof s !== "number" || !isFinite(s)) {
        continue;
      }
      var w = (typeof domain.weight === "number" && isFinite(domain.weight) && domain.weight > 0)
        ? domain.weight : 1.0;
      weightedSum += w * s;
      weightSum += w;
    }
    if (weightSum === 0) {
      return null;
    }
    return weightedSum / weightSum;
  }

  function gapForScoreLocal(score, target) {
    if (NIS2.scoring && typeof NIS2.scoring.gapForScore === "function") {
      try {
        return NIS2.scoring.gapForScore(score, target);
      } catch (err) {
        return null;
      }
    }
    if (typeof score !== "number" || !isFinite(score)) {
      return null;
    }
    var t = normalizeTargetLocal(target, 3.0);
    var gap = t - score;
    return gap > 0 ? gap : 0;
  }

  // One decimal for real scores ("2.0"), em dash for unscored domains.
  // Callers embedding in Markdown use the return value verbatim.
  function formatScore(value) {
    if (typeof value !== "number" || !isFinite(value)) {
      return "—";
    }
    var rounded = Math.round(value * 10) / 10;
    return rounded.toFixed(1);
  }

  function domainLabel(domain, index) {
    var chapter = domain && domain.chapter !== undefined && domain.chapter !== null && domain.chapter !== "" ?
      String(domain.chapter) : String(index + 1);
    var title = domain && typeof domain.title === "string" ? domain.title : "";
    if (title) {
      return "Ch " + chapter + ": " + title;
    }
    if (domain && typeof domain.id === "string" && domain.id) {
      return "Ch " + chapter + ": " + domain.id;
    }
    return "Ch " + chapter;
  }

  // Pure model for the score table (FR-S1): one row per domain in bank
  // order plus the weighted overall. Never throws on malformed input.
  function buildScoreRows(bank, responses, target) {
    var out = [];
    if (!bank || !Array.isArray(bank.domains)) {
      return { rows: out, overall: null, target: normalizeTargetLocal(target, 3.0) };
    }
    var domains = bank.domains;
    var resp = responses && typeof responses === "object" ? responses : {};
    var t = normalizeTargetLocal(target, 3.0);
    for (var i = 0; i < domains.length; i++) {
      var domain = domains[i] || {};
      var questions = Array.isArray(domain.questions) ? domain.questions : [];
      var answered = 0;
      var na = 0;
      for (var j = 0; j < questions.length; j++) {
        var q = questions[j] || {};
        if (!q.id) {
          continue;
        }
        var norm = normalizeEntryLocal(resp[q.id]);
        if (norm.na === true) {
          na += 1;
        } else if (norm.score !== null && norm.score !== undefined) {
          answered += 1;
        }
      }
      var score = domainScoreLocal(domain, resp);
      var gap = (typeof score === "number" && isFinite(score)) ? gapForScoreLocal(score, t) : null;
      out.push({
        domainId: typeof domain.id === "string" ? domain.id : "",
        label: domainLabel(domain, i),
        score: score,
        target: t,
        gap: gap,
        answered: answered,
        total: questions.length,
        notApplicable: na
      });
    }
    return { rows: out, overall: overallLocal(bank, resp), target: t };
  }

  // Pure model for the ranked gap list (FR-S2): one row per answered,
  // applicable question, gap descending (floored at 0). Never throws.
  function buildGapRows(bank, responses, target) {
    var out = [];
    if (!bank || !Array.isArray(bank.domains)) {
      return out;
    }
    var domains = bank.domains;
    var resp = responses && typeof responses === "object" ? responses : {};
    var t = normalizeTargetLocal(target, 3.0);
    for (var d = 0; d < domains.length; d++) {
      var domain = domains[d] || {};
      var questions = Array.isArray(domain.questions) ? domain.questions : [];
      for (var i = 0; i < questions.length; i++) {
        var q = questions[i] || {};
        if (!q.id) {
          continue;
        }
        if (!isAnsweredLocal(resp[q.id])) {
          continue;
        }
        var s = scoreOfLocal(resp[q.id]);
        out.push({
          questionId: String(q.id),
          domainId: domain.id ? String(domain.id) : "",
          domainLabel: domainLabel(domain, d),
          prompt: typeof q.prompt === "string" ? q.prompt : "",
          enisaRef: q.enisaRef ? String(q.enisaRef) : "",
          score: s,
          target: t,
          gap: gapForScoreLocal(s, t)
        });
      }
    }
    out.sort(function (a, b) {
      if (b.gap !== a.gap) {
        return b.gap - a.gap;
      }
      if (a.questionId < b.questionId) {
        return -1;
      }
      if (a.questionId > b.questionId) {
        return 1;
      }
      return 0;
    });
    return out;
  }

  // Full executive Markdown (FR-P2). Inputs: bank, responses map, options
  // { metadata, target, exportedAt, now }. Never throws: malformed input
  // yields a short report that still carries the attribution.
  function buildReportMarkdown(bank, responses, options) {
    try {
      var opts = options && typeof options === "object" ? options : {};
      var metadata = opts.metadata && typeof opts.metadata === "object" ? opts.metadata : {};
      var org = typeof metadata.organization === "string" && metadata.organization.replace(/^\s+|\s+$/g, "")
        ? metadata.organization : REPORT_ORG_FALLBACK;
      var classification = (metadata.entityClassification === "essential" || metadata.entityClassification === "important")
        ? metadata.entityClassification : "";
      var target = normalizeTargetLocal(opts.target, 3.0);
      if ((opts.target === undefined || opts.target === null || opts.target === "") &&
          typeof metadata.targetBaseline === "number" && isFinite(metadata.targetBaseline)) {
        target = normalizeTargetLocal(metadata.targetBaseline, 3.0);
      }
      var generatedAt = generatedAtIso(opts);
      var exportedAt = typeof opts.exportedAt === "string" ? opts.exportedAt : null;
      var resp = responses && typeof responses === "object" ? responses : {};
      var attribution = attributionText();

      var lines = [];
      lines.push("# NIS2 Maturity Report");
      lines.push("");
      lines.push("Generated: " + (generatedAt || "unknown date") + ".");
      var sourceLine = "Source: " + reportInline(org);
      if (exportedAt) {
        sourceLine += " (exported " + reportInline(exportedAt) + ")";
      }
      sourceLine += ".";
      lines.push(sourceLine);
      var contextBits = [reportInline(org)];
      if (classification) {
        contextBits.push(reportInline(classification));
      }
      contextBits.push("target " + formatScore(target));
      lines.push(contextBits.join(", ") + ".");
      // NIS-091: mandatory scope + mergeStrategy banner in every report.
      var reportScope = (opts.scopeText && typeof opts.scopeText === "string" && opts.scopeText) ? opts.scopeText :
        "Viewing: Full assessment · Merge strategy: weakest-link";
      var reportMerge = (typeof opts.mergeStrategy === "string" && opts.mergeStrategy) ? opts.mergeStrategy : "weakest-link";
      lines.push(reportScope);
      lines.push("Merge strategy: " + reportMerge + ".");
      lines.push("");

      // No bank: attribution-only fallback (preserves the NIS-009 contract).
      if (!bank || !Array.isArray(bank.domains)) {
        lines.push("## Attribution");
        lines.push("");
        lines.push(attribution || "");
        lines.push("");
        return lines.join("\n");
      }

      var model = buildScoreRows(bank, resp, target);
      var gaps = buildGapRows(bank, resp, target);
      var total = 0;
      var answered = 0;
      var naCount = 0;
      for (var mi = 0; mi < model.rows.length; mi++) {
        answered += model.rows[mi].answered;
        naCount += model.rows[mi].notApplicable;
        total += model.rows[mi].total;
      }
      lines.push("Overall " + formatScore(model.overall) + " (target " + formatScore(model.target) + ") — " +
        String(answered) + " of " + String(total) + " answered" +
        (naCount > 0 ? ", " + String(naCount) + " marked Not applicable" : "") + ".");
      lines.push("");

      lines.push("## Scores by domain");
      lines.push("");
      lines.push("| Domain | Score | Target | Gap | Answered |");
      lines.push("| --- | --- | --- | --- | --- |");
      for (var r = 0; r < model.rows.length; r++) {
        var row = model.rows[r];
        lines.push("| " + reportCell(row.label || row.domainId) + " | " +
          reportCell(formatScore(row.score)) + " | " +
          reportCell(formatScore(row.target)) + " | " +
          reportCell(row.gap === null || row.gap === undefined ? "—" : formatScore(row.gap)) + " | " +
          reportCell(String(row.answered) + " of " + String(row.total)) + " |");
      }
      lines.push("| Overall (weighted) | " + reportCell(formatScore(model.overall)) + " | " +
        reportCell(formatScore(model.target)) + " | " +
        reportCell(model.overall === null || model.overall === undefined ? "—" : formatScore(gapForScoreLocal(model.overall, model.target))) + " | " +
        reportCell(String(answered) + " of " + String(total)) + " |");
      lines.push("");

      lines.push("## Ranked gaps (largest first)");
      lines.push("");
      lines.push("Gap is target minus score, floored at zero. Unanswered and Not applicable questions are excluded.");
      lines.push("");
      if (!gaps || gaps.length === 0) {
        lines.push("No answered questions yet. Answer questions in Tab 1 to populate the ranked gap list.");
        lines.push("");
      } else {
        for (var gi = 0; gi < gaps.length; gi++) {
          var gap = gaps[gi] || {};
          var qid = typeof gap.questionId === "string" ? gap.questionId : "";
          lines.push(String(gi + 1) + ". Gap " + formatScore(gap.gap) +
            " — score " + formatScore(gap.score) + ", target " + formatScore(gap.target) + ": " +
            reportInline(gap.prompt || qid));
          var meta = reportInline(gap.domainLabel || gap.domainId || "");
          if (gap.enisaRef) {
            meta += (meta ? " · " : "") + reportInline(gap.enisaRef);
          }
          meta += (meta ? " · " : "") + reportInline(qid);
          lines.push("   " + meta + ".");
        }
        lines.push("");
      }

      lines.push("## Evidence checklist");
      lines.push("");
      lines.push("Audit evidence is indicative good practice, not a legal checklist. Notes are the assessor's own words.");
      lines.push("");
      for (var d = 0; d < bank.domains.length; d++) {
        var domain = bank.domains[d] || {};
        var questions = Array.isArray(domain.questions) ? domain.questions : [];
        lines.push("### " + reportInline(domainLabel(domain, d)));
        lines.push("");
        if (questions.length === 0) {
          lines.push("No questions in this domain.");
          lines.push("");
          continue;
        }
        for (var qi = 0; qi < questions.length; qi++) {
          var question = questions[qi] || {};
          var qId = typeof question.id === "string" ? question.id : "";
          var entry = normalizeEntryLocal(resp[qId]);
          var statusBits = "";
          if (entry.na === true) {
            statusBits = "Not applicable";
          } else if (entry.score !== null && entry.score !== undefined) {
            statusBits = "score " + formatScore(entry.score);
          } else {
            statusBits = "unanswered";
          }
          lines.push("- **" + reportInline(qId) + "** (" + reportInline(question.enisaRef ? String(question.enisaRef) : "no ref") +
            ", " + statusBits + "): " + reportInline(question.prompt || qId));
          var evidence = Array.isArray(question.auditEvidence) ? question.auditEvidence : [];
          for (var ei = 0; ei < evidence.length; ei++) {
            if (typeof evidence[ei] === "string" && evidence[ei].replace(/^\s+|\s+$/g, "")) {
              lines.push("  - Evidence: " + reportInline(evidence[ei]));
            }
          }
          if (entry.notes && entry.notes.replace(/^\s+|\s+$/g, "")) {
            lines.push("  - Notes: " + reportInline(entry.notes));
          }
          if (entry.na === true) {
            var why = (entry.naJustification || "").replace(/^\s+|\s+$/g, "");
            lines.push("  - Justification: " + reportInline(why ? why : "(no justification given)"));
          }
        }
        lines.push("");
      }

      var naList = listNotApplicable(bank, resp);
      if (naList.length > 0) {
        lines.push("## Not applicable");
        lines.push("");
        lines.push("The following questions were marked Not applicable with a justification. They are excluded from scores.");
        lines.push("");
        for (var ni = 0; ni < naList.length; ni++) {
          var item = naList[ni];
          var whyText = (item.justification || "").replace(/^\s+|\s+$/g, "");
          if (!whyText) {
            whyText = "(no justification given)";
          }
          lines.push("- " + item.questionId + (item.enisaRef ? " (" + item.enisaRef + ")" : "") + ": " + whyText);
        }
        lines.push("");
      }

      // NIS-091: Open / Needs Follow-Up in every report when provided.
      if (Array.isArray(opts.unknownIds)) {
        lines.push("## Open / Needs Follow-Up");
        lines.push("");
        if (opts.unknownIds.length === 0) {
          lines.push("No open follow-ups. Every reviewed question has a score or is marked Not applicable.");
          lines.push("");
        } else {
          lines.push("Applicable questions marked Don't know / Needs follow-up. Excluded from scores until another team answers.");
          lines.push("");
          for (var fi = 0; fi < opts.unknownIds.length; fi++) {
            lines.push("- " + reportInline(opts.unknownIds[fi]));
          }
          lines.push("");
        }
      }

      // Optional ENISA Annex 2.1 Risk Treatment Summary (appended when present).
      var treatmentData = opts.treatment || (opts.state && opts.state.treatment) || null;
      if (treatmentData && NIS2.treatment && typeof NIS2.treatment.buildTreatmentMarkdown === "function") {
        var trState = opts.state || { metadata: opts.metadata || {}, responses: responses || {} };
        var trMd = NIS2.treatment.buildTreatmentMarkdown(bank, trState, treatmentData, { now: opts.now });
        if (trMd) {
          lines.push(trMd);
        }
      }

      lines.push("## Applicability");
      lines.push("");
      lines.push(applicabilityText() || "");
      lines.push("");
      lines.push("## Attribution");
      lines.push("");
      lines.push(attribution || "");
      lines.push("");
      return lines.join("\n");
    } catch (errOuter) {
      try {
        return "# NIS2 Maturity Report\n\n## Applicability\n\n" + (applicabilityText() || "") + "\n\n## Attribution\n\n" + (attributionText() || "") + "\n";
      } catch (errFallback) {
        return "# NIS2 Maturity Report\n";
      }
    }
  }

  // Backward-compatible entry point: now renders the full executive report
  // (FR-P2). Keeps the (bank, responses) signature used by earlier callers
  // and tests; options is an optional third argument.
  function toMarkdown(bank, responses, options) {
    if (!bank || !Array.isArray(bank.domains)) {
      var attribution = attributionText();
      if (!attribution) {
        return "";
      }
      return "## Applicability\n\n" + (applicabilityText() || "") + "\n\n## Attribution\n\n" + attribution + "\n";
    }
    return buildReportMarkdown(bank, responses, options);
  }

  // Blob download for the Markdown report (SPEC 2.5: works from file://).
  // Returns { filename, markdown, downloaded }. Never throws.
  function downloadReport(markdown, options) {
    var opts = options && typeof options === "object" ? options : {};
    var text = typeof markdown === "string" ? markdown : "";
    var filename = typeof opts.filename === "string" && opts.filename
      ? opts.filename
      : reportFilename(opts.metadata, opts.dateValue);
    var downloaded = false;
    try {
      var BlobImpl = opts.BlobImpl || root.Blob || (typeof Blob !== "undefined" ? Blob : null);
      var URLImpl = opts.URLImpl || root.URL || (typeof URL !== "undefined" ? URL : null);
      var doc = opts.doc || (typeof document !== "undefined" ? document : null);
      if (BlobImpl && URLImpl && doc && typeof doc.createElement === "function" && text) {
        var blob = new BlobImpl([text], { type: "text/markdown" });
        var url = URLImpl.createObjectURL(blob);
        var anchor = doc.createElement("a");
        anchor.setAttribute("href", url);
        anchor.setAttribute("download", filename);
        if (typeof anchor.click === "function") {
          anchor.click();
          downloaded = true;
        }
        if (typeof URLImpl.revokeObjectURL === "function") {
          try {
            URLImpl.revokeObjectURL(url);
          } catch (revokeErr) {
            // Best effort only.
          }
        }
      }
    } catch (err) {
      downloaded = false;
    }
    return { filename: filename, markdown: text, downloaded: downloaded };
  }

  function defaultStatusText() {
    return "Download this assessment as a Markdown executive report (same content as the printed report).";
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

  function resolveDoc(host, explicitDoc) {
    if (explicitDoc && typeof explicitDoc.createElement === "function") {
      return explicitDoc;
    }
    if (host && host.ownerDocument && typeof host.ownerDocument.createElement === "function") {
      return host.ownerDocument;
    }
    if (typeof document !== "undefined" && typeof document.createElement === "function") {
      return document;
    }
    return null;
  }

  function mark(node, value) {
    try {
      node.setAttribute("data-report", value);
    } catch (err) {
      // Ignore when unsupported.
    }
  }

  // Render the "Download report (Markdown)" controls (FR-P2). Options:
  // { doc, getMarkdown (function returning { markdown, filename }),
  //   bank, metadata, responses, target, exportedAt, now, dateValue,
  //   filename, onDownload, URLImpl, BlobImpl }.
  // Only touches `host` (FR-R8 analogue: never leaks into Tabs 1/3).
  // Returns { element, button, statusEl } or null.
  function renderReportControls(host, options) {
    if (!host) {
      return null;
    }
    var opts = options && typeof options === "object" ? options : {};
    var doc = resolveDoc(host, opts.doc);
    if (!doc || typeof doc.createElement !== "function") {
      return null;
    }
    var wrap = makeEl(doc, "div", "nis2-report-controls");
    mark(wrap, "report");
    var status = makeEl(doc, "p", "nis2-report-status");
    status.setAttribute("aria-live", "polite");
    status.setAttribute("id", "nis2-report-status");
    setText(status, defaultStatusText());
    wrap.appendChild(status);
    var button = doc.createElement("button");
    button.setAttribute("type", "button");
    button.setAttribute("id", "nis2-report-download");
    setText(button, "Download report (Markdown)");
    if (typeof button.addEventListener === "function") {
      button.addEventListener("click", function () {
        var payload = null;
        try {
          if (typeof opts.getMarkdown === "function") {
            payload = opts.getMarkdown();
          }
        } catch (errGet) {
          payload = null;
        }
        var markdown = payload && typeof payload.markdown === "string"
          ? payload.markdown
          : (typeof payload === "string" ? payload : "");
        var filename = payload && typeof payload.filename === "string" && payload.filename
          ? payload.filename
          : null;
        if (!markdown && typeof opts.getMarkdown !== "function") {
          try {
            markdown = buildReportMarkdown(opts.bank, opts.responses || {}, opts);
          } catch (errBuild) {
            markdown = "";
          }
          if (!filename) {
            try {
              filename = reportFilename(opts.metadata, opts.dateValue || (opts.now || opts.exportedAt));
            } catch (errName) {
              filename = reportFilename(null, null);
            }
          }
        }
        if (!markdown) {
          setText(status, "No report content yet. Answer questions in Tab 1; the current view was left unchanged.");
          return;
        }
        var result = downloadReport(markdown, {
          filename: filename || reportFilename(opts.metadata, opts.dateValue),
          metadata: opts.metadata,
          dateValue: opts.dateValue,
          doc: doc,
          URLImpl: opts.URLImpl,
          BlobImpl: opts.BlobImpl
        });
        setText(status, "Report ready: " + result.filename + ". Use browser print for a PDF of the same content.");
        if (typeof opts.onDownload === "function") {
          try {
            opts.onDownload(result);
          } catch (errCb) {
            // Status line already reflects the download; never throw.
          }
        }
      });
    }
    wrap.appendChild(button);
    host.appendChild(wrap);
    return { element: wrap, button: button, statusEl: status };
  }

  NIS2.report = {
    attributionText: attributionText,
    applicabilityText: applicabilityText,
    isNaEntry: isNaEntry,
    listNotApplicable: listNotApplicable,
    countNotApplicable: countNotApplicable,
    formatScore: formatScore,
    buildScoreRows: buildScoreRows,
    buildGapRows: buildGapRows,
    buildReportMarkdown: buildReportMarkdown,
    reportFilename: reportFilename,
    downloadReport: downloadReport,
    renderReportControls: renderReportControls,
    toMarkdown: toMarkdown
  };
})(typeof window !== "undefined" ? window : globalThis);

if (typeof module !== "undefined") {
  module.exports = (typeof window !== "undefined" ? window : globalThis).NIS2;
}
