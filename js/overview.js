/* overview.js: Tab 2 score table + ranked gap list (NIS-022, FR-S2). */
/* Classic script (SPEC 2.5): exposes window.NIS2.overview, no fetch, no ES modules. */
/* All user-visible text is rendered with textContent only (NFR-6). */
(function (root) {
  "use strict";

  var NIS2 = root.NIS2 || (root.NIS2 = {});

  var SCORE_OVERVIEW_ATTR = "data-overview";
  var SCORE_SECTION_VALUE = "scores";
  var GAP_SECTION_VALUE = "gaps";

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

  function domainsOf(bank) {
    if (!bank || !Array.isArray(bank.domains)) {
      return [];
    }
    return bank.domains;
  }

  function responsesOf(responses) {
    if (responses && typeof responses === "object") {
      return responses;
    }
    return {};
  }

  // Single effective target (0-4 float). Mirrors scoring.normalizeTarget so
  // the table, the gap list and the radar agree. Never throws.
  function normalizeTarget(value, fallback) {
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

  function normalizeEntry(entry) {
    if (NIS2.scoring && typeof NIS2.scoring.normalizeResponse === "function") {
      try {
        return NIS2.scoring.normalizeResponse(entry);
      } catch (err) {
        // Fall through to the local implementation.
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

  function scoreOf(entry) {
    if (NIS2.scoring && typeof NIS2.scoring.scoreOf === "function") {
      try {
        return NIS2.scoring.scoreOf(entry);
      } catch (err) {
        return null;
      }
    }
    var norm = normalizeEntry(entry);
    if (norm.na === true) {
      return null;
    }
    return norm.score;
  }

  function isAnswered(entry) {
    if (NIS2.scoring && typeof NIS2.scoring.isAnswered === "function") {
      try {
        return NIS2.scoring.isAnswered(entry) === true;
      } catch (err) {
        return false;
      }
    }
    var norm = normalizeEntry(entry);
    return norm.na !== true && norm.score !== null && norm.score !== undefined;
  }

  function domainScoreOf(domain, responses) {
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
    var resp = responsesOf(responses);
    var sum = 0;
    var count = 0;
    for (var i = 0; i < domain.questions.length; i++) {
      var q = domain.questions[i] || {};
      if (!q.id) {
        continue;
      }
      var s = scoreOf(resp[q.id]);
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

  function gapForScore(score, target) {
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
    var t = normalizeTarget(target, 3.0);
    var gap = t - score;
    return gap > 0 ? gap : 0;
  }

  // One decimal for real scores ("2.0"), em dash for unscored domains.
  // Callers must assign the return value via textContent (NFR-6).
  function formatScore(value) {
    if (typeof value !== "number" || !isFinite(value)) {
      return "\u2014";
    }
    var rounded = Math.round(value * 10) / 10;
    return rounded.toFixed(1);
  }

  function formatGap(value) {
    return formatScore(value);
  }

  // Signed one-decimal change text (current minus baseline) for FR-I3.
  // Null (either side unscored) renders as an em dash in the score table
  // (the radar data table uses "No data" for screen readers instead).
  // Callers assign via textContent (NFR-6).
  function formatDelta(value) {
    if (typeof value !== "number" || !isFinite(value)) {
      return "\u2014";
    }
    var rounded = Math.round(value * 10) / 10;
    var text = rounded.toFixed(1);
    if (rounded > 0) {
      return "+" + text;
    }
    return text;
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

  // Pure model for the score table (FR-S1): one row per domain in bank order
  // plus the weighted overall. The optional 4th argument carries the FR-I3
  // baseline responses; when at least one baseline domain scores, each row
  // gains baseline/delta (current minus baseline) and the model gains
  // baselineOverall/overallDelta plus hasBaseline=true. Never throws on
  // malformed input.
  function buildScoreRows(bank, responses, target, baselineResponses) {
    if (bank === null) {
      return null;
    }
    var realBank = getBank(bank);
    if (!realBank) {
      return null;
    }
    var domains = domainsOf(realBank);
    var resp = responsesOf(responses);
    var t = normalizeTarget(target, 3.0);
    var rows = [];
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
        var norm = normalizeEntry(resp[q.id]);
        if (norm.na === true) {
          na += 1;
        } else if (norm.score !== null && norm.score !== undefined) {
          answered += 1;
        }
      }
      var applicable = 0;
      for (var k = 0; k < questions.length; k++) {
        var qq = questions[k] || {};
        if (!qq.id) {
          continue;
        }
        var nn = normalizeEntry(resp[qq.id]);
        if (nn.na !== true) {
          applicable += 1;
        }
      }
      var score = domainScoreOf(domain, resp);
      var gap = (typeof score === "number" && isFinite(score)) ? gapForScore(score, t) : null;
      rows.push({
        domainId: typeof domain.id === "string" ? domain.id : "",
        chapter: domain.chapter !== undefined ? domain.chapter : i + 1,
        title: typeof domain.title === "string" ? domain.title : "",
        label: domainLabel(domain, i),
        score: score,
        target: t,
        gap: gap,
        answered: answered,
        total: questions.length,
        applicable: applicable,
        notApplicable: na,
        baseline: null,
        delta: null
      });
    }
    var overall = null;
    if (NIS2.scoring && typeof NIS2.scoring.computeOverall === "function") {
      try {
        overall = NIS2.scoring.computeOverall(realBank, resp);
      } catch (err) {
        overall = null;
      }
    } else {
      var sum = 0;
      var count = 0;
      for (var r = 0; r < rows.length; r++) {
        if (typeof rows[r].score === "number" && isFinite(rows[r].score)) {
          sum += rows[r].score;
          count += 1;
        }
      }
      overall = count > 0 ? sum / count : null;
    }
    // FR-I3 baseline overlay (NIS-033): per-domain previous scores plus the
    // change (current minus baseline). Shown only when the baseline scores
    // at least one domain; otherwise the table stays at the NIS-022 layout.
    var baselineOverall = null;
    var overallDelta = null;
    var hasBaseline = false;
    if (baselineResponses && typeof baselineResponses === "object" && !Array.isArray(baselineResponses)) {
      var scoredBaseline = 0;
      for (var bi = 0; bi < domains.length; bi++) {
        var bScore = null;
        try {
          bScore = domainScoreOf(domains[bi] || {}, baselineResponses);
        } catch (errB) {
          bScore = null;
        }
        var bn = typeof bScore === "number" && isFinite(bScore) ? bScore : null;
        rows[bi].baseline = bn;
        if (typeof bn === "number") {
          scoredBaseline += 1;
        }
      }
      if (scoredBaseline > 0) {
        hasBaseline = true;
        for (var di = 0; di < rows.length; di++) {
          if (typeof rows[di].score === "number" && typeof rows[di].baseline === "number") {
            rows[di].delta = rows[di].score - rows[di].baseline;
          } else {
            rows[di].delta = null;
          }
        }
        if (NIS2.scoring && typeof NIS2.scoring.computeOverall === "function") {
          try {
            baselineOverall = NIS2.scoring.computeOverall(realBank, baselineResponses);
          } catch (errBO) {
            baselineOverall = null;
          }
        } else {
          var bSum = 0;
          var bCount = 0;
          for (var br = 0; br < rows.length; br++) {
            if (typeof rows[br].baseline === "number" && isFinite(rows[br].baseline)) {
              bSum += rows[br].baseline;
              bCount += 1;
            }
          }
          baselineOverall = bCount > 0 ? bSum / bCount : null;
        }
        if (typeof overall === "number" && typeof baselineOverall === "number") {
          overallDelta = overall - baselineOverall;
        }
      }
    }
    return { rows: rows, overall: overall, target: t, baselineOverall: baselineOverall, overallDelta: overallDelta, hasBaseline: hasBaseline };
  }

  function compareGaps(a, b) {
    if (NIS2.scoring && typeof NIS2.scoring.computeGaps === "function") {
      // Keep one canonical ordering: reuse scoring's comparator semantics
      // (gap desc, then questionId asc). Implemented locally so the enriched
      // rows sort identically even when scoring.js is absent.
    }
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
  }

  // Pure model for the ranked gap list (FR-S2): one row per answered,
  // applicable question, sorted by gap descending (floored at 0). Unanswered
  // and N/A questions are excluded. Enriched with the prompt, ENISA ref and
  // domain label so the list renders without a second bank lookup.
  function buildGapList(bank, responses, target) {
    if (bank === null) {
      return null;
    }
    var realBank = getBank(bank);
    if (!realBank) {
      return null;
    }
    var domains = domainsOf(realBank);
    var resp = responsesOf(responses);
    var t = normalizeTarget(target, 3.0);
    var out = [];
    for (var d = 0; d < domains.length; d++) {
      var domain = domains[d] || {};
      var questions = Array.isArray(domain.questions) ? domain.questions : [];
      for (var i = 0; i < questions.length; i++) {
        var q = questions[i] || {};
        if (!q.id) {
          continue;
        }
        var entry = resp[q.id];
        if (!isAnswered(entry)) {
          continue;
        }
        var s = scoreOf(entry);
        out.push({
          questionId: String(q.id),
          domainId: domain.id ? String(domain.id) : "",
          domainLabel: domainLabel(domain, d),
          prompt: typeof q.prompt === "string" ? q.prompt : "",
          enisaRef: q.enisaRef ? String(q.enisaRef) : "",
          score: s,
          target: t,
          gap: gapForScore(s, t)
        });
      }
    }
    out.sort(compareGaps);
    return out;
  }

  // "Overall 2.0 (target 3.0) — 4 of 53 answered". textContent only (NFR-6).
  // With a baseline overlay (FR-I3) the baseline overall and the change are
  // appended; the prefix stays identical so NIS-022 tests keep matching.
  function summaryText(scoreModel, gapCount, totalQuestions) {
    if (!scoreModel) {
      return "No assessment data. Answer questions in Tab 1 to see scores.";
    }
    var overall = typeof scoreModel.overall === "number" && isFinite(scoreModel.overall) ?
      formatScore(scoreModel.overall) : "\u2014";
    var answered = 0;
    var total = typeof totalQuestions === "number" ? totalQuestions : 0;
    for (var i = 0; i < scoreModel.rows.length; i++) {
      answered += scoreModel.rows[i].answered;
      if (typeof totalQuestions !== "number") {
        total += scoreModel.rows[i].total;
      }
    }
    var base = "Overall " + overall + " (target " + formatScore(scoreModel.target) + ") \u2014 " +
      String(answered) + " of " + String(total) + " answered";
    if (typeof gapCount === "number") {
      base += ", " + String(gapCount) + " in ranked list";
    }
    base += ".";
    if (scoreModel.hasBaseline === true && typeof scoreModel.baselineOverall === "number" && isFinite(scoreModel.baselineOverall)) {
      base += " Baseline " + formatScore(scoreModel.baselineOverall) +
        " (change " + formatDelta(scoreModel.overallDelta) + ").";
    }
    return base;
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

  // Default "back to question" navigation: switch to Tab 1 and move focus
  // to the question. No-ops when the app shell or the question is missing.
  function defaultNavigate(questionId, doc) {
    try {
      if (NIS2.app && typeof NIS2.app.activateTab === "function") {
        NIS2.app.activateTab("assessment", { doc: doc || (typeof document !== "undefined" ? document : null) });
      }
    } catch (err) {
      // Navigation is best-effort; the href fallback still switches tabs via hash.
    }
    try {
      var scope = doc || (typeof document !== "undefined" ? document : null);
      if (!scope) {
        return false;
      }
      var node = null;
      if (typeof scope.querySelector === "function") {
        try {
          node = scope.querySelector('[data-question="' + String(questionId) + '"]');
        } catch (err2) {
          node = null;
        }
      }
      if (node) {
        if (typeof node.scrollIntoView === "function") {
          try {
            node.scrollIntoView();
          } catch (err3) {
            // Ignore when unsupported.
          }
        }
        var focusTarget = null;
        if (typeof node.querySelector === "function") {
          try {
            focusTarget = node.querySelector("input, textarea, [tabindex]");
          } catch (err4) {
            focusTarget = null;
          }
        }
        if (focusTarget && typeof focusTarget.focus === "function") {
          try {
            focusTarget.focus();
          } catch (err5) {
            // Ignore when unsupported.
          }
        }
        return true;
      }
    } catch (err6) {
      // Ignore when unsupported.
    }
    return false;
  }

  function buildScoreSection(doc, scoreModel, totalQuestions) {
    var section = makeEl(doc, "section", "nis2-overview-scores");
    section.setAttribute(SCORE_OVERVIEW_ATTR, SCORE_SECTION_VALUE);
    var heading = makeEl(doc, "h3", "nis2-overview-heading");
    setText(heading, "Scores by domain");
    section.appendChild(heading);
    var summary = makeEl(doc, "p", "nis2-overview-summary");
    summary.setAttribute("aria-live", "polite");
    var gaps = [];
    try {
      gaps = buildGapList._lastGaps || [];
    } catch (err) {
      gaps = [];
    }
    setText(summary, summaryText(scoreModel, gaps.length, totalQuestions));
    section.appendChild(summary);
    if (!scoreModel || scoreModel.rows.length === 0) {
      var empty = makeEl(doc, "p", "nis2-overview-empty");
      setText(empty, "No domains in the assessment bank.");
      section.appendChild(empty);
      return section;
    }
    var table = doc.createElement("table");
    table.setAttribute("class", "nis2-score-table");
    var caption = doc.createElement("caption");
    var withBaseline = !!(scoreModel && scoreModel.hasBaseline === true);
    if (withBaseline) {
      setText(caption, "Domain scores with previous baseline, change (current minus baseline), target and gap (gap is target minus score, floored at zero).");
    } else {
      setText(caption, "Domain scores with target and gap (gap is target minus score, floored at zero).");
    }
    table.appendChild(caption);
    var thead = doc.createElement("thead");
    var headRow = doc.createElement("tr");
    var headers = withBaseline
      ? ["Domain", "Score", "Baseline", "Change", "Target", "Gap", "Answered"]
      : ["Domain", "Score", "Target", "Gap", "Answered"];
    for (var h = 0; h < headers.length; h++) {
      var th = doc.createElement("th");
      th.setAttribute("scope", "col");
      setText(th, headers[h]);
      headRow.appendChild(th);
    }
    thead.appendChild(headRow);
    table.appendChild(thead);
    var tbody = doc.createElement("tbody");
    tbody.setAttribute("data-score-rows", "true");
    for (var r = 0; r < scoreModel.rows.length; r++) {
      (function (row) {
        var tr = doc.createElement("tr");
        tr.setAttribute("data-domain-row", row.domainId);
        var domainCell = doc.createElement("th");
        domainCell.setAttribute("scope", "row");
        setText(domainCell, row.label);
        tr.appendChild(domainCell);
        var scoreCell = doc.createElement("td");
        setText(scoreCell, formatScore(row.score));
        tr.appendChild(scoreCell);
        if (withBaseline) {
          var baseCell = doc.createElement("td");
          setText(baseCell, formatScore(row.baseline));
          tr.appendChild(baseCell);
          var deltaCell = doc.createElement("td");
          setText(deltaCell, formatDelta(row.delta));
          tr.appendChild(deltaCell);
        }
        var targetCell = doc.createElement("td");
        setText(targetCell, formatScore(row.target));
        tr.appendChild(targetCell);
        var gapCell = doc.createElement("td");
        setText(gapCell, row.gap === null || row.gap === undefined ? "\u2014" : formatGap(row.gap));
        tr.appendChild(gapCell);
        var answeredCell = doc.createElement("td");
        setText(answeredCell, String(row.answered) + " of " + String(row.total));
        tr.appendChild(answeredCell);
        tbody.appendChild(tr);
      })(scoreModel.rows[r]);
    }
    table.appendChild(tbody);
    var tfoot = doc.createElement("tfoot");
    var footRow = doc.createElement("tr");
    var footHead = doc.createElement("th");
    footHead.setAttribute("scope", "row");
    setText(footHead, "Overall (weighted)");
    footRow.appendChild(footHead);
    var footScore = doc.createElement("td");
    setText(footScore, formatScore(scoreModel.overall));
    footRow.appendChild(footScore);
    if (withBaseline) {
      var footBase = doc.createElement("td");
      setText(footBase, formatScore(scoreModel.baselineOverall));
      footRow.appendChild(footBase);
      var footDelta = doc.createElement("td");
      setText(footDelta, formatDelta(scoreModel.overallDelta));
      footRow.appendChild(footDelta);
    }
    var footTarget = doc.createElement("td");
    setText(footTarget, formatScore(scoreModel.target));
    footRow.appendChild(footTarget);
    var footGap = doc.createElement("td");
    var overallGap = (typeof scoreModel.overall === "number" && isFinite(scoreModel.overall)) ?
      gapForScore(scoreModel.overall, scoreModel.target) : null;
    setText(footGap, overallGap === null || overallGap === undefined ? "\u2014" : formatGap(overallGap));
    footRow.appendChild(footGap);
    var footAnswered = doc.createElement("td");
    var totalAnswered = 0;
    var totalCount = 0;
    for (var t2 = 0; t2 < scoreModel.rows.length; t2++) {
      totalAnswered += scoreModel.rows[t2].answered;
      totalCount += scoreModel.rows[t2].total;
    }
    setText(footAnswered, String(totalAnswered) + " of " + String(totalCount));
    footRow.appendChild(footAnswered);
    tfoot.appendChild(footRow);
    table.appendChild(tfoot);
    section.appendChild(table);
    return section;
  }

  function buildGapSection(doc, gapList, onNavigate) {
    var section = makeEl(doc, "section", "nis2-overview-gaps");
    section.setAttribute(SCORE_OVERVIEW_ATTR, GAP_SECTION_VALUE);
    var heading = makeEl(doc, "h3", "nis2-overview-heading");
    setText(heading, "Ranked gaps (largest first)");
    section.appendChild(heading);
    var hint = makeEl(doc, "p", "nis2-overview-hint");
    setText(hint, "Gap is target minus score, floored at zero. Unanswered and Not applicable questions are excluded.");
    section.appendChild(hint);
    if (!gapList || gapList.length === 0) {
      var empty = makeEl(doc, "p", "nis2-overview-empty");
      setText(empty, "No answered questions yet. Answer questions in Tab 1 to see the ranked gap list.");
      section.appendChild(empty);
      return section;
    }
    var list = doc.createElement("ol");
    list.setAttribute("class", "nis2-gap-list");
    for (var i = 0; i < gapList.length; i++) {
      (function (item, rank) {
        var li = doc.createElement("li");
        li.setAttribute("class", "nis2-gap-item");
        li.setAttribute("data-gap", item.questionId);
        var rankEl = makeEl(doc, "p", "nis2-gap-rank");
        setText(rankEl, String(rank + 1) + ". Gap " + formatGap(item.gap) +
          " \u2014 score " + formatScore(item.score) + ", target " + formatScore(item.target));
        li.appendChild(rankEl);
        var promptEl = makeEl(doc, "p", "nis2-gap-prompt");
        setText(promptEl, item.prompt || item.questionId);
        li.appendChild(promptEl);
        var metaEl = makeEl(doc, "p", "nis2-gap-meta");
        var meta = item.domainLabel || item.domainId || "";
        if (item.enisaRef) {
          meta += (meta ? " \u00B7 " : "") + item.enisaRef;
        }
        meta += (meta ? " \u00B7 " : "") + item.questionId;
        setText(metaEl, meta);
        li.appendChild(metaEl);
        var link = doc.createElement("a");
        link.setAttribute("class", "nis2-gap-link");
        link.setAttribute("href", "#assessment");
        link.setAttribute("data-question-link", item.questionId);
        setText(link, "View " + item.questionId + " in assessment");
        if (typeof link.addEventListener === "function") {
          link.addEventListener("click", function () {
            try {
              if (typeof onNavigate === "function") {
                onNavigate(item.questionId);
              } else {
                defaultNavigate(item.questionId, doc);
              }
            } catch (err) {
              // Navigation is best-effort; the href still switches tabs.
            }
          });
        }
        li.appendChild(link);
        list.appendChild(li);
      })(gapList[i], i);
    }
    section.appendChild(list);
    return section;
  }

  function removeOverviewNodes(host) {
    if (!host || !host.children) {
      return 0;
    }
    var removed = 0;
    // Iterate over a copy: removal mutates the live children array.
    var kids = host.children.slice ? host.children.slice() : Array.prototype.slice.call(host.children);
    for (var i = 0; i < kids.length; i++) {
      var child = kids[i];
      var marker = null;
      try {
        marker = child.getAttribute ? child.getAttribute(SCORE_OVERVIEW_ATTR) : null;
      } catch (err) {
        marker = null;
      }
      if (marker === SCORE_SECTION_VALUE || marker === GAP_SECTION_VALUE) {
        try {
          host.removeChild(child);
          removed += 1;
        } catch (err2) {
          // Ignore when unsupported.
        }
      }
    }
    return removed;
  }

  function totalQuestionsOf(bank) {
    var domains = domainsOf(bank);
    var total = 0;
    for (var i = 0; i < domains.length; i++) {
      var questions = (domains[i] && Array.isArray(domains[i].questions)) ? domains[i].questions : [];
      total += questions.length;
    }
    return total;
  }

  // Render the score table + ranked gap list into host (Tab 2 #overview-root).
  // Appends after the radar chart; never wipes sibling (radar) nodes.
  // Options: { bank, responses, target, baselineResponses, doc, onNavigate }.
  // baselineResponses (FR-I3) adds Baseline/Change columns + deltas.
  // Returns { scoreModel, gaps } or null when the bank is missing.
  function render(host, options) {
    if (!host) {
      return null;
    }
    var opts = options || {};
    if (opts.bank === null) {
      return null;
    }
    var bank = getBank(opts.bank);
    if (!bank) {
      return null;
    }
    var doc = resolveDoc(host, opts.doc);
    if (!doc || typeof doc.createElement !== "function") {
      return null;
    }
    var responses = responsesOf(opts.responses);
    var target = normalizeTarget(opts.target, 3.0);
    var scoreModel = buildScoreRows(bank, responses, target, opts.baselineResponses);
    var gaps = buildGapList(bank, responses, target);
    buildGapList._lastGaps = gaps;
    removeOverviewNodes(host);
    var total = totalQuestionsOf(bank);
    // Refresh the cached gap count used by the summary line.
    var scoreSection = buildScoreSection(doc, scoreModel, total);
    var gapSection = buildGapSection(doc, gaps, opts.onNavigate);
    host.appendChild(scoreSection);
    host.appendChild(gapSection);
    return { scoreModel: JSON.parse(JSON.stringify(scoreModel)), gaps: JSON.parse(JSON.stringify(gaps)) };
  }

  // Live update: rebuild only the overview sections, preserving the radar
  // canvas and tab focus. Options may carry baselineResponses (FR-I3).
  // Returns the new model, or null when the host was never rendered or the
  // bank is missing.
  function refresh(host, bank, responses, target, options) {
    if (!host) {
      return null;
    }
    if (bank === null) {
      return null;
    }
    var realBank = getBank(bank);
    if (!realBank) {
      return null;
    }
    var opts = options || {};
    var doc = resolveDoc(host, opts.doc);
    if (!doc || typeof doc.createElement !== "function") {
      // Fake hosts in older tests may lack ownerDocument: fall back to a doc
      // passed explicitly, otherwise give up without throwing.
      return null;
    }
    var t = normalizeTarget(target, 3.0);
    var scoreModel = buildScoreRows(realBank, responsesOf(responses), t, opts.baselineResponses);
    var gaps = buildGapList(realBank, responsesOf(responses), t);
    buildGapList._lastGaps = gaps;
    removeOverviewNodes(host);
    var total = totalQuestionsOf(realBank);
    host.appendChild(buildScoreSection(doc, scoreModel, total));
    host.appendChild(buildGapSection(doc, gaps, opts.onNavigate));
    return { scoreModel: JSON.parse(JSON.stringify(scoreModel)), gaps: JSON.parse(JSON.stringify(gaps)) };
  }

  NIS2.overview = {
    SCORE_OVERVIEW_ATTR: SCORE_OVERVIEW_ATTR,
    getBankFrom: getBank,
    normalizeTarget: normalizeTarget,
    formatScore: formatScore,
    formatGap: formatGap,
    formatDelta: formatDelta,
    domainLabel: domainLabel,
    buildScoreRows: buildScoreRows,
    buildGapList: buildGapList,
    summaryText: summaryText,
    defaultNavigate: defaultNavigate,
    render: render,
    refresh: refresh
  };
})(typeof window !== "undefined" ? window : globalThis);

if (typeof module !== "undefined") {
  module.exports = (typeof window !== "undefined" ? window : globalThis).NIS2;
}
