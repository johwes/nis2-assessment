/* radar.js: 13-axis radar chart, current vs target (NIS-021, FR-S3). */
/* Classic script (SPEC 2.5): exposes window.NIS2.radar, no fetch, no ES modules. */
/* All user-visible text is rendered with textContent only (NFR-6). */
(function (root) {
  "use strict";

  var NIS2 = root.NIS2 || (root.NIS2 = {});

  var DOMAIN_COUNT = 13;
  var SCALE_MIN = 0;
  var SCALE_MAX = 4;
  var CANVAS_ID = "nis2-radar-canvas";
  var STATUS_ID = "nis2-radar-status";
  var TABLE_ID = "nis2-radar-data-table";
  var DATA_DETAILS_CLASS = "nis2-radar-data";
  var DATA_TABLE_CLASS = "nis2-radar-table";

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

  // Normalise the single effective target (0-4 float). Mirrors
  // scoring.normalizeTarget so the chart stays consistent with Tab 2 even
  // when scoring.js is not loaded. Never throws.
  function normalizeTarget(value, fallback) {
    var fb = typeof fallback === "number" && isFinite(fallback) ? fallback : 3.0;
    var num = typeof value === "number" ? value : Number(value);
    if (typeof num === "number" && isFinite(num) && num >= SCALE_MIN && num <= SCALE_MAX) {
      return num;
    }
    if (fb >= SCALE_MIN && fb <= SCALE_MAX) {
      return fb;
    }
    return 3.0;
  }

  // Short axis label for one domain. Keeps the 13 radar axes distinct
  // without repeating the full chapter title verbatim in the pure model.
  // Callers must assign the return value via textContent (NFR-6).
  function axisLabel(domain, index) {
    if (!domain || typeof domain !== "object") {
      return "Ch " + String(index + 1);
    }
    var chapter = domain.chapter;
    var title = typeof domain.title === "string" ? domain.title : "";
    var prefix = chapter !== undefined && chapter !== null && chapter !== "" ? "Ch " + String(chapter) : "Ch " + String(index + 1);
    if (title) {
      return prefix + ": " + title;
    }
    if (typeof domain.id === "string" && domain.id) {
      return prefix + ": " + domain.id;
    }
    return prefix;
  }

  // Local mean fallback used only when NIS2.scoring is unavailable
  // (for example in an isolated unit test). Delegation keeps one scoring
  // implementation in production; this path never diverges on purpose.
  function localDomainScore(domain, responses) {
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
      var entry = resp[q.id];
      var norm;
      if (NIS2.scoring && typeof NIS2.scoring.normalizeResponse === "function") {
        norm = NIS2.scoring.normalizeResponse(entry);
      } else if (typeof entry === "number" && entry >= 0 && entry <= 4 && Math.floor(entry) === entry) {
        norm = { score: entry, na: false };
      } else if (entry && typeof entry === "object") {
        var s = entry.score;
        if (typeof s !== "number" || s < 0 || s > 4 || Math.floor(s) !== s) {
          s = null;
        }
        norm = { score: s, na: entry.na === true };
      } else {
        norm = { score: null, na: false };
      }
      if (norm.na === true || norm.score === null || norm.score === undefined) {
        continue;
      }
      sum += norm.score;
      count += 1;
    }
    if (count === 0) {
      return null;
    }
    return sum / count;
  }

  function domainScoreOf(domain, responses) {
    if (NIS2.scoring && typeof NIS2.scoring.domainScore === "function") {
      try {
        return NIS2.scoring.domainScore(domain, responses);
      } catch (err) {
        return localDomainScore(domain, responses);
      }
    }
    return localDomainScore(domain, responses);
  }

  function baselineResponsesOf(opts) {
    if (!opts || typeof opts !== "object") {
      return null;
    }
    var b = opts.baselineResponses;
    if (b && typeof b === "object" && !Array.isArray(b)) {
      return b;
    }
    return null;
  }

  // Pure model for the radar chart: one axis per domain in bank order.
  // Returns null for a missing bank. Current holds domain means (null when
  // unscored so Chart.js leaves a gap); target holds the flat target line.
  // Options may carry baselineResponses (FR-I3): when at least one baseline
  // domain scores, the model also carries the previous polygon (baseline),
  // the per-domain delta (current minus baseline) and hasBaseline=true.
  // Never throws on malformed input.
  function buildRadarModel(bank, responses, target, options) {
    // An explicit null bank means "no bank" even when a global bank is
    // loaded; only undefined falls back to window.NIS2_ASSESSMENT.
    if (bank === null) {
      return null;
    }
    var realBank = getBank(bank);
    if (!realBank) {
      return null;
    }
    var opts = options || {};
    var domains = domainsOf(realBank);
    var resp = responsesOf(responses);
    var fallback = opts.fallbackTarget !== undefined ? opts.fallbackTarget : 3.0;
    var t = normalizeTarget(target, fallback);
    // Clamp scoring fallback: prefer the scoring module default when present.
    if (NIS2.scoring && typeof NIS2.scoring.DEFAULT_TARGET === "number") {
      t = normalizeTarget(target, fallback !== undefined ? fallback : NIS2.scoring.DEFAULT_TARGET);
      if (target === undefined || target === null || target === "") {
        // Explicit undefined target falls back to the scoring default so the
        // chart and the gap table agree even without metadata.
        var def = NIS2.scoring.DEFAULT_TARGET;
        if (typeof target === "number" && isFinite(target)) {
          t = normalizeTarget(target, def);
        } else if (target === undefined || target === null || target === "") {
          t = normalizeTarget(def, def);
        }
      }
    }
    var labels = [];
    var keys = [];
    var current = [];
    var targetValues = [];
    for (var i = 0; i < domains.length; i++) {
      var domain = domains[i] || {};
      labels.push(axisLabel(domain, i));
      keys.push(typeof domain.id === "string" ? domain.id : "");
      var score = domainScoreOf(domain, resp);
      current.push(typeof score === "number" && isFinite(score) ? score : null);
      targetValues.push(t);
    }
    var scored = 0;
    for (var j = 0; j < current.length; j++) {
      if (typeof current[j] === "number") {
        scored += 1;
      }
    }
    // FR-I3 baseline overlay (NIS-033): previous polygon + per-domain delta.
    var baselineResp = baselineResponsesOf(opts);
    var baseline = null;
    var deltas = null;
    var baselineScored = 0;
    var hasBaseline = false;
    if (baselineResp) {
      baseline = [];
      deltas = [];
      for (var b = 0; b < domains.length; b++) {
        var bScore = domainScoreOf(domains[b] || {}, baselineResp);
        var bn = typeof bScore === "number" && isFinite(bScore) ? bScore : null;
        baseline.push(bn);
        if (typeof bn === "number") {
          baselineScored += 1;
        }
        deltas.push(null);
      }
      if (baselineScored > 0) {
        hasBaseline = true;
        for (var c = 0; c < current.length; c++) {
          if (typeof current[c] === "number" && typeof baseline[c] === "number") {
            deltas[c] = current[c] - baseline[c];
          } else {
            deltas[c] = null;
          }
        }
      } else {
        // An unscored baseline carries no signal: keep the arrays but hide
        // the polygon so an empty file never draws a flat zero line.
        for (var z = 0; z < deltas.length; z++) {
          deltas[z] = null;
        }
      }
    }
    return {
      labels: labels,
      keys: keys,
      current: current,
      target: targetValues,
      targetValue: t,
      scored: scored,
      total: domains.length,
      baseline: baseline,
      deltas: deltas,
      baselineScored: baselineScored,
      hasBaseline: hasBaseline
    };
  }

  // --- NIS-091 profile-scoped chart model (prototype spec section 6) ----
  // Dynamic in-scope axes for single-profile views (≥3 chapters → radar),
  // horizontal bar fallback when <3 chapters are in scope. Partial-chapter
  // coverage ("X/Y in profile · X/Z overall") rides on each axis for
  // tooltips and the accessible data table. Pure, never throws.
  // Options: { questionIds, baselineResponses, fallbackTarget }.
  // Returns the radar-shaped model plus chartType, inScopeChapters,
  // totalChapters, coverage[] and scopeSubtitle.
  function chartTypeForScope(inScopeDomainCount) {
    return (typeof inScopeDomainCount === "number" && inScopeDomainCount < 3) ? "bar" : "radar";
  }

  function inScopeDomainScore(domain, responses, wanted) {
    if (!domain || !Array.isArray(domain.questions) || domain.questions.length === 0) {
      return { score: null, answered: 0, inProfile: 0, overall: domain && Array.isArray(domain.questions) ? domain.questions.length : 0 };
    }
    var resp = responsesOf(responses);
    var sum = 0;
    var count = 0;
    var inProfile = 0;
    for (var i = 0; i < domain.questions.length; i++) {
      var q = domain.questions[i] || {};
      if (!q.id) {
        continue;
      }
      if (wanted && !wanted[q.id]) {
        continue;
      }
      inProfile++;
      var norm;
      if (NIS2.scoring && typeof NIS2.scoring.normalizeResponse === "function") {
        try {
          norm = NIS2.scoring.normalizeResponse(resp[q.id]);
        } catch (err) {
          norm = { score: null, na: false };
        }
      } else if (typeof resp[q.id] === "number" && resp[q.id] >= 0 && resp[q.id] <= 4 && Math.floor(resp[q.id]) === resp[q.id]) {
        norm = { score: resp[q.id], na: false };
      } else if (resp[q.id] && typeof resp[q.id] === "object") {
        var s = resp[q.id].score;
        if (typeof s !== "number" || s < 0 || s > 4 || Math.floor(s) !== s) {
          s = null;
        }
        norm = { score: s, na: resp[q.id].na === true };
      } else {
        norm = { score: null, na: false };
      }
      if (norm.na === true || norm.score === null || norm.score === undefined) {
        continue;
      }
      sum += norm.score;
      count += 1;
    }
    return {
      score: count > 0 ? sum / count : null,
      answered: count,
      inProfile: inProfile,
      overall: domain.questions.length
    };
  }

  function buildViewModel(bank, responses, target, options) {
    var opts = options || {};
    if (bank === null) {
      return null;
    }
    var realBank = getBank(bank);
    if (!realBank) {
      return null;
    }
    var questionIds = Array.isArray(opts.questionIds) ? opts.questionIds : null;
    var wanted = null;
    if (questionIds) {
      wanted = {};
      for (var w = 0; w < questionIds.length; w++) {
        if (typeof questionIds[w] === "string" && questionIds[w]) {
          wanted[questionIds[w]] = true;
        }
      }
    }
    var domains = domainsOf(realBank);
    var kept = [];
    for (var d = 0; d < domains.length; d++) {
      var domain = domains[d] || {};
      var questions = Array.isArray(domain.questions) ? domain.questions : [];
      var hits = 0;
      for (var q = 0; q < questions.length; q++) {
        if (questions[q] && typeof questions[q].id === "string" && (!wanted || wanted[questions[q].id])) {
          hits++;
        }
      }
      if (hits > 0) {
        kept.push(domain);
      }
    }
    var resp = responsesOf(responses);
    var fallback = opts.fallbackTarget !== undefined ? opts.fallbackTarget : 3.0;
    var t = normalizeTarget(target, fallback);
    if (NIS2.scoring && typeof NIS2.scoring.DEFAULT_TARGET === "number") {
      t = normalizeTarget(target, fallback !== undefined ? fallback : NIS2.scoring.DEFAULT_TARGET);
      if (target === undefined || target === null || target === "") {
        var def = NIS2.scoring.DEFAULT_TARGET;
        t = normalizeTarget(def, def);
      }
    }
    var labels = [];
    var keys = [];
    var current = [];
    var targetValues = [];
    var coverage = [];
    for (var i = 0; i < kept.length; i++) {
      var dom = kept[i] || {};
      labels.push(axisLabel(dom, domains.indexOf(dom) === -1 ? i : domains.indexOf(dom)));
      keys.push(typeof dom.id === "string" ? dom.id : "");
      var detail = inScopeDomainScore(dom, resp, wanted);
      current.push(typeof detail.score === "number" && isFinite(detail.score) ? detail.score : null);
      targetValues.push(t);
      coverage.push({
        answered: detail.answered,
        inProfile: detail.inProfile,
        overall: detail.overall,
        text: String(detail.answered) + "/" + String(detail.inProfile) + " in profile · " + String(detail.answered) + "/" + String(detail.overall) + " overall"
      });
    }
    var scored = 0;
    for (var j = 0; j < current.length; j++) {
      if (typeof current[j] === "number") {
        scored += 1;
      }
    }
    var baselineResp = baselineResponsesOf(opts);
    var baseline = null;
    var deltas = null;
    var baselineScored = 0;
    var hasBaseline = false;
    if (baselineResp) {
      baseline = [];
      deltas = [];
      for (var b = 0; b < kept.length; b++) {
        var bDetail = inScopeDomainScore(kept[b] || {}, baselineResp, wanted);
        var bn = typeof bDetail.score === "number" && isFinite(bDetail.score) ? bDetail.score : null;
        baseline.push(bn);
        if (typeof bn === "number") {
          baselineScored += 1;
        }
        deltas.push(null);
      }
      if (baselineScored > 0) {
        hasBaseline = true;
        for (var c = 0; c < current.length; c++) {
          if (typeof current[c] === "number" && typeof baseline[c] === "number") {
            deltas[c] = current[c] - baseline[c];
          } else {
            deltas[c] = null;
          }
        }
      } else {
        for (var z = 0; z < deltas.length; z++) {
          deltas[z] = null;
        }
      }
    }
    var chartType = chartTypeForScope(kept.length);
    var totalChapters = domains.length;
    var subtitle = "";
    if (questionIds) {
      subtitle = "Showing " + String(kept.length) + " of " + String(totalChapters) + " ENISA chapters";
    }
    return {
      labels: labels,
      keys: keys,
      current: current,
      target: targetValues,
      targetValue: t,
      scored: scored,
      total: kept.length,
      baseline: baseline,
      deltas: deltas,
      baselineScored: baselineScored,
      hasBaseline: hasBaseline,
      chartType: chartType,
      inScopeChapters: kept.length,
      totalChapters: totalChapters,
      coverage: coverage,
      scopeSubtitle: subtitle
    };
  }

  function scopeSubtitleText(model) {
    if (!model || typeof model.scopeSubtitle !== "string" || !model.scopeSubtitle) {
      return "";
    }
    return model.scopeSubtitle;
  }

  // Pure horizontal bar fallback for narrow scopes (<3 chapters, prototype
  // spec section 6): one bar per in-scope domain on a shared 0-4 scale with
  // the target alongside. Same vendored Chart.js, no network. Never throws.
  function buildBarConfig(model, options) {
    var safe = model && typeof model === "object" ? model : { labels: [], current: [], target: [] };
    var labels = Array.isArray(safe.labels) ? safe.labels.slice() : [];
    var current = Array.isArray(safe.current) ? safe.current.slice() : [];
    var target = Array.isArray(safe.target) ? safe.target.slice() : [];
    var datasets = [
      {
        label: "Current",
        data: current,
        borderWidth: 1
      },
      {
        label: "Target",
        data: target,
        borderWidth: 1,
        borderDash: [6, 4]
      }
    ];
    if (safe.hasBaseline === true && Array.isArray(safe.baseline)) {
      datasets.push({
        label: "Baseline",
        data: safe.baseline.slice(),
        borderWidth: 1,
        borderDash: [2, 3]
      });
    }
    return {
      type: "bar",
      data: {
        labels: labels,
        datasets: datasets
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        animation: false,
        spanGaps: false,
        indexAxis: "y",
        scales: {
          x: {
            min: SCALE_MIN,
            max: SCALE_MAX,
            ticks: {
              stepSize: 1
            }
          }
        },
        plugins: {
          legend: {
            position: "bottom",
            labels: {
              usePointStyle: true
            }
          },
          tooltip: {
            enabled: true
          }
        }
      }
    };
  }

  // Pure Chart.js configuration for a radar model. No Chart dependency;
  // render() passes the result to `new Chart(ctx, config)`.
  // When model.hasBaseline is true (FR-I3) a third "Baseline" polygon is
  // added; otherwise the config stays at Current + Target (backwards
  // compatible with NIS-021 tests).
  // NIS-091: models with chartType "bar" (narrow <3-chapter scopes) return
  // the horizontal bar fallback instead; all other models return radar.
  function buildChartConfig(model, options) {
    var safe = model && typeof model === "object" ? model : { labels: [], current: [], target: [] };
    if (safe.chartType === "bar") {
      return buildBarConfig(safe, options);
    }
    var opts = options || {};
    var labels = Array.isArray(safe.labels) ? safe.labels.slice() : [];
    var current = Array.isArray(safe.current) ? safe.current.slice() : [];
    var target = Array.isArray(safe.target) ? safe.target.slice() : [];
    var datasets = [
      {
        label: "Current",
        data: current,
        fill: true,
        borderWidth: 2,
        pointRadius: 2
      },
      {
        label: "Target",
        data: target,
        fill: false,
        borderWidth: 2,
        borderDash: [6, 4],
        pointRadius: 0
      }
    ];
    if (safe.hasBaseline === true && Array.isArray(safe.baseline)) {
      datasets.push({
        label: "Baseline",
        data: safe.baseline.slice(),
        fill: false,
        borderWidth: 1,
        borderDash: [2, 3],
        pointRadius: 1
      });
    }
    return {
      type: "radar",
      data: {
        labels: labels,
        datasets: datasets
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        animation: false,
        spanGaps: false,
        scales: {
          r: {
            min: SCALE_MIN,
            max: SCALE_MAX,
            ticks: {
              stepSize: 1
            },
            pointLabels: {
              font: {
                size: 11
              }
            }
          }
        },
        plugins: {
          legend: {
            position: "bottom",
            labels: {
              usePointStyle: true
            }
          },
          tooltip: {
            enabled: true
          }
        }
      }
    };
  }

  // One-line live-region summary. Callers assign via textContent (NFR-6).
  // When a baseline overlay is present (FR-I3) the baseline coverage is
  // appended; the current-score prefix stays identical so NIS-021 tests
  // keep matching.
  function statusText(model) {
    if (!model || typeof model !== "object" || !Array.isArray(model.current)) {
      return "No assessment data. Answer questions in Tab 1 to draw the chart.";
    }
    var scored = typeof model.scored === "number" ? model.scored : 0;
    var total = typeof model.total === "number" ? model.total : model.current.length;
    if (total <= 0) {
      return "No assessment data. Answer questions in Tab 1 to draw the chart.";
    }
    var base;
    if (scored <= 0) {
      base = "0 of " + String(total) + " domains scored. Answer questions in Tab 1 to draw the chart.";
    } else if (scored < total) {
      base = String(scored) + " of " + String(total) + " domains scored (target " + String(model.targetValue) + ").";
    } else {
      base = "All " + String(total) + " domains scored (target " + String(model.targetValue) + ").";
    }
    if (model.hasBaseline === true) {
      var bScored = typeof model.baselineScored === "number" ? model.baselineScored : 0;
      base += " Baseline " + String(bScored) + " of " + String(total) + " domains.";
    }
    return base;
  }

  function ariaLabelText(model) {
    if (!model || !Array.isArray(model.labels)) {
      return "Maturity radar chart: no data.";
    }
    var kind = model.chartType === "bar" ? "bar" : "radar";
    var kindNoun = kind === "bar" ? "Maturity bar chart" : "Maturity radar chart";
    var withBaseline = model.hasBaseline === true && Array.isArray(model.baseline);
    var parts = [];
    for (var i = 0; i < model.labels.length; i++) {
      var c = model.current && typeof model.current[i] === "number" ? String(model.current[i]) : "no data";
      var piece = String(model.labels[i]) + ": current " + c;
      if (model.coverage && model.coverage[i] && typeof model.coverage[i].text === "string") {
        piece += " (" + model.coverage[i].text + ")";
      }
      if (withBaseline) {
        var b = typeof model.baseline[i] === "number" ? String(model.baseline[i]) : "no data";
        piece += ", baseline " + b;
        if (model.deltas && typeof model.deltas[i] === "number") {
          piece += ", change " + String(model.deltas[i]);
        }
      }
      piece += ", target " + String(model.targetValue);
      parts.push(piece);
    }
    return kindNoun + ", " + String(model.labels.length) + " domains. " + parts.join("; ") + ".";
  }

  function setText(el, text) {
    el.textContent = text == null ? "" : String(text);
  }

  // One-decimal cell text for the accessible data table. Null/unscored
  // domains read as "No data" so screen readers announce something
  // meaningful instead of an em dash. Callers assign via textContent.
  function formatTableScore(value) {
    if (typeof value !== "number" || !isFinite(value)) {
      return "No data";
    }
    var rounded = Math.round(value * 10) / 10;
    return rounded.toFixed(1);
  }

  // Signed one-decimal change text (current minus baseline) for FR-I3.
  // Null (either side unscored) reads as "No data". Positive changes carry
  // an explicit "+" so improvements scan at a glance. textContent only.
  function formatDelta(value) {
    if (typeof value !== "number" || !isFinite(value)) {
      return "No data";
    }
    var rounded = Math.round(value * 10) / 10;
    var text = rounded.toFixed(1);
    if (rounded > 0) {
      return "+" + text;
    }
    return text;
  }

  // Pure rows for the accessible data table alternative (NIS-023, FR-S4).
  // One row per chart axis in bank order. Rows always carry baseline/delta
  // fields (null when no baseline overlay); the table renders the extra
  // columns only when model.hasBaseline is true. Never throws.
  function buildDataRows(model) {
    if (!model || !Array.isArray(model.labels) || model.labels.length === 0) {
      return [];
    }
    var withBaseline = model.hasBaseline === true && Array.isArray(model.baseline);
    var rows = [];
    for (var i = 0; i < model.labels.length; i++) {
      var current = model.current && i < model.current.length ? model.current[i] : null;
      var target = model.target && i < model.target.length ? model.target[i] : null;
      if ((typeof target !== "number" || !isFinite(target)) && typeof model.targetValue === "number") {
        target = model.targetValue;
      }
      var baseline = withBaseline && i < model.baseline.length ? model.baseline[i] : null;
      if (typeof baseline !== "number" || !isFinite(baseline)) {
        baseline = null;
      }
      var delta = null;
      if (withBaseline && model.deltas && i < model.deltas.length && typeof model.deltas[i] === "number" && isFinite(model.deltas[i])) {
        delta = model.deltas[i];
      }
      // NIS-091: partial-chapter coverage rides on the axis when the model
      // carries it (profile views); otherwise plain labels (backwards
      // compatible with NIS-023 tests).
      var coverageText = "";
      if (model.coverage && model.coverage[i] && typeof model.coverage[i].text === "string") {
        coverageText = model.coverage[i].text;
      }
      rows.push({
        key: model.keys && i < model.keys.length ? String(model.keys[i]) : "",
        label: String(model.labels[i]),
        domainText: coverageText ? String(model.labels[i]) + " (" + coverageText + ")" : String(model.labels[i]),
        coverageText: coverageText,
        current: typeof current === "number" && isFinite(current) ? current : null,
        currentText: formatTableScore(current),
        baseline: baseline,
        baselineText: withBaseline ? formatTableScore(baseline) : "No data",
        delta: delta,
        deltaText: withBaseline ? formatDelta(delta) : "No data",
        target: typeof target === "number" && isFinite(target) ? target : null,
        targetText: typeof target === "number" && isFinite(target) ? formatTableScore(target) : "No data"
      });
    }
    return rows;
  }

  // Build the <details> + <table> chart alternative for one radar model.
  // The table carries a caption, column headers with scope="col" and row
  // headers with scope="row" so it passes axe table rules and reads well in
  // screen readers. With a baseline overlay (FR-I3) the columns are Domain,
  // Current, Baseline, Change, Target; otherwise Domain, Current, Target
  // (backwards compatible with NIS-023 tests). All text is set via
  // textContent by the caller chain (NFR-6).
  // Returns { details, table, currentCells, targetCells, baselineCells, deltaCells }.
  function buildDataTable(doc, model) {
    var withBaseline = !!(model && model.hasBaseline === true && Array.isArray(model.baseline));
    var isBar = !!(model && model.chartType === "bar");
    var hasCoverage = !!(model && Array.isArray(model.coverage) && model.coverage.length > 0);
    var details = makeEl(doc, "details", DATA_DETAILS_CLASS);
    var summary = doc.createElement("summary");
    setText(summary, "Chart data table (text alternative)");
    details.appendChild(summary);
    var table = doc.createElement("table");
    table.setAttribute("id", TABLE_ID);
    table.setAttribute("class", DATA_TABLE_CLASS);
    var caption = doc.createElement("caption");
    if (withBaseline) {
      setText(caption, "Maturity scores by domain: current score, previous baseline, change (current minus baseline) and target on a 0 to 4 scale. Matches the " + (isBar ? "bar chart" : "radar chart") + " above." + (hasCoverage ? " Domain names carry partial-chapter coverage (answered/in-profile · answered/overall)." : ""));
    } else {
      setText(caption, "Maturity scores by domain: current score and target on a 0 to 4 scale. Matches the " + (isBar ? "bar chart" : "radar chart") + " above." + (hasCoverage ? " Domain names carry partial-chapter coverage (answered/in-profile · answered/overall)." : ""));
    }
    table.appendChild(caption);
    var thead = doc.createElement("thead");
    var headRow = doc.createElement("tr");
    var headers = withBaseline
      ? ["Domain", "Current", "Baseline", "Change", "Target"]
      : ["Domain", "Current", "Target"];
    for (var h = 0; h < headers.length; h++) {
      var th = doc.createElement("th");
      th.setAttribute("scope", "col");
      setText(th, headers[h]);
      headRow.appendChild(th);
    }
    thead.appendChild(headRow);
    table.appendChild(thead);
    var tbody = doc.createElement("tbody");
    var currentCells = [];
    var targetCells = [];
    var baselineCells = [];
    var deltaCells = [];
    var rows = buildDataRows(model);
    for (var r = 0; r < rows.length; r++) {
      (function (row) {
        var tr = doc.createElement("tr");
        var domainCell = doc.createElement("th");
        domainCell.setAttribute("scope", "row");
        setText(domainCell, row.domainText || row.label);
        tr.appendChild(domainCell);
        var currentCell = doc.createElement("td");
        setText(currentCell, row.currentText);
        tr.appendChild(currentCell);
        var withBaseline = !!(model && model.hasBaseline === true && Array.isArray(model.baseline));
        var baselineCell = null;
        var deltaCell = null;
        if (withBaseline) {
          baselineCell = doc.createElement("td");
          setText(baselineCell, row.baselineText);
          tr.appendChild(baselineCell);
          deltaCell = doc.createElement("td");
          setText(deltaCell, row.deltaText);
          tr.appendChild(deltaCell);
        }
        var targetCell = doc.createElement("td");
        setText(targetCell, row.targetText);
        tr.appendChild(targetCell);
        tbody.appendChild(tr);
        currentCells.push(currentCell);
        if (withBaseline) {
          baselineCells.push(baselineCell);
          deltaCells.push(deltaCell);
        }
        targetCells.push(targetCell);
      })(rows[r]);
    }
    table.appendChild(tbody);
    details.appendChild(table);
    return { details: details, table: table, tbody: tbody, currentCells: currentCells, targetCells: targetCells, baselineCells: baselineCells, deltaCells: deltaCells };
  }

  // Push one radar model into an existing data table built by
  // buildDataTable(). Updates cell text in place so the <details> open
  // state and focus are preserved across live updates. Handles tables with
  // and without the FR-I3 baseline columns: when the column layout changed
  // (baseline added or removed) it returns false so the caller re-renders.
  function syncDataTable(record, model) {
    if (!record || !Array.isArray(record.dataCurrentCells) || !Array.isArray(record.dataTargetCells)) {
      return false;
    }
    var wantBaseline = !!(model && model.hasBaseline === true && Array.isArray(model.baseline));
    var haveBaseline = Array.isArray(record.dataBaselineCells) && record.dataBaselineCells.length > 0;
    if (wantBaseline !== haveBaseline) {
      return false;
    }
    var rows = buildDataRows(model);
    if (rows.length !== record.dataCurrentCells.length) {
      return false;
    }
    for (var i = 0; i < rows.length; i++) {
      setText(record.dataCurrentCells[i], rows[i].currentText);
      setText(record.dataTargetCells[i], rows[i].targetText);
    }
    if (wantBaseline) {
      if (!Array.isArray(record.dataDeltaCells) || record.dataDeltaCells.length !== rows.length) {
        return false;
      }
      for (var j = 0; j < rows.length; j++) {
        setText(record.dataBaselineCells[j], rows[j].baselineText);
        setText(record.dataDeltaCells[j], rows[j].deltaText);
      }
    }
    return true;
  }

  function makeEl(doc, tag, className) {
    var el = doc.createElement(tag);
    if (className) {
      el.setAttribute("class", className);
    }
    return el;
  }

  function resolveChartCtor(options) {
    if (options && options.Chart) {
      return options.Chart;
    }
    var ctor = root.Chart;
    return typeof ctor === "function" ? ctor : null;
  }

  function getCanvasContext(canvas) {
    if (!canvas || typeof canvas.getContext !== "function") {
      return null;
    }
    try {
      return canvas.getContext("2d");
    } catch (err) {
      return null;
    }
  }

  function destroyChart(host) {
    if (!host || !host._nis2Radar) {
      return;
    }
    var prev = host._nis2Radar.chart;
    if (prev && typeof prev.destroy === "function") {
      try {
        prev.destroy();
      } catch (err) {
        // Ignore teardown errors; the container is rebuilt anyway.
      }
    }
    host._nis2Radar.chart = null;
  }

  // Render the radar chart into host (Tab 2 #overview-root).
  // Options: { bank, responses, target, fallbackTarget, baselineResponses,
  // profileQuestionIds (NIS-091: in-scope filter), scopeSubtitle, doc, Chart }.
  // NIS-091: with profileQuestionIds the model is the profile-scoped view
  // (dynamic in-scope axes, bar fallback for <3 chapters) plus a scope
  // subtitle; without it the full 13-axis radar renders unchanged.
  // Creates a canvas + live-region status + an accessible data-table
  // alternative (NIS-023, FR-S4), then instantiates Chart.js when
  // available. Stores { model, config, chart, canvas, status, dataTable }
  // on host._nis2Radar for refresh(). Returns the stored record, or null
  // when the bank is missing. Never throws on a missing Chart library.
  function render(host, options) {
    if (!host) {
      return null;
    }
    var opts = options || {};
    var doc = opts.doc || host.ownerDocument || (typeof document !== "undefined" ? document : null);
    if (!doc || typeof doc.createElement !== "function") {
      return null;
    }
    // An explicit null bank means "no bank" even with a global loaded.
    if (opts.bank === null) {
      return null;
    }
    var bank = getBank(opts.bank);
    if (!bank) {
      return null;
    }
    var model = null;
    if (Array.isArray(opts.profileQuestionIds)) {
      model = buildViewModel(bank, opts.responses, opts.target, {
        fallbackTarget: opts.fallbackTarget,
        baselineResponses: opts.baselineResponses,
        questionIds: opts.profileQuestionIds
      });
    } else {
      model = buildRadarModel(bank, opts.responses, opts.target, {
        fallbackTarget: opts.fallbackTarget,
        baselineResponses: opts.baselineResponses
      });
    }
    if (!model) {
      return null;
    }
    var config = buildChartConfig(model, opts);

    while (host.firstChild) {
      host.removeChild(host.firstChild);
    }
    destroyChart(host);

    var wrap = makeEl(doc, "div", "nis2-radar");
    var heading = makeEl(doc, "h3", "nis2-radar-heading");
    setText(heading, "Maturity by domain (0\u20134)");
    wrap.appendChild(heading);
    if (typeof model.scopeSubtitle === "string" && model.scopeSubtitle) {
      var scopeLine = makeEl(doc, "p", "nis2-radar-scope");
      setText(scopeLine, model.scopeSubtitle);
      wrap.appendChild(scopeLine);
    } else if (typeof opts.scopeSubtitle === "string" && opts.scopeSubtitle) {
      var explicitScope = makeEl(doc, "p", "nis2-radar-scope");
      setText(explicitScope, opts.scopeSubtitle);
      wrap.appendChild(explicitScope);
    }

    var canvasHolder = makeEl(doc, "div", "nis2-radar-canvas-holder");
    var canvas = doc.createElement("canvas");
    canvas.setAttribute("id", CANVAS_ID);
    canvas.setAttribute("role", "img");
    // Keyboard-reachable so screen-reader and keyboard users can land on
    // the chart and hear its accessible name (NFR-3). aria-describedby
    // points at the data table + live status below (created just after).
    canvas.setAttribute("tabindex", "0");
    try {
      canvas.height = 320;
    } catch (err) {
      // Fake DOM without a height property: ignore.
    }
    canvas.setAttribute("aria-label", ariaLabelText(model));
    canvas.setAttribute("aria-describedby", TABLE_ID + " " + STATUS_ID);
    canvasHolder.appendChild(canvas);
    wrap.appendChild(canvasHolder);

    var built = buildDataTable(doc, model);
    wrap.appendChild(built.details);

    var status = makeEl(doc, "p", "nis2-radar-status");
    status.setAttribute("id", STATUS_ID);
    status.setAttribute("aria-live", "polite");
    setText(status, statusText(model));
    wrap.appendChild(status);

    host.appendChild(wrap);

    var chart = null;
    var ChartCtor = resolveChartCtor(opts);
    var ctx = getCanvasContext(canvas);
    if (ChartCtor && ctx) {
      try {
        chart = new ChartCtor(ctx, config);
      } catch (err) {
        chart = null;
      }
    } else if (ChartCtor && !ctx && typeof canvas !== "undefined") {
      // Minimal fake DOM in node --test has no 2d context: still
      // instantiate with the canvas element so live-update behaviour is
      // exercised without a real browser.
      try {
        chart = new ChartCtor(canvas, config);
      } catch (err2) {
        chart = null;
      }
    }
    if (!ChartCtor) {
      var note = makeEl(doc, "p", "nis2-radar-note");
      setText(note, "Chart library not loaded. Scores are listed in the status line above.");
      wrap.appendChild(note);
    }

    var record = {
      model: JSON.parse(JSON.stringify(model)),
      config: config,
      chart: chart,
      canvas: canvas,
      status: status,
      dataTable: built.table,
      dataDetails: built.details,
      dataCurrentCells: built.currentCells,
      dataTargetCells: built.targetCells,
      dataBaselineCells: built.baselineCells,
      dataDeltaCells: built.deltaCells
    };
    try {
      host._nis2Radar = record;
    } catch (err) {
      // Ignore when expandos are unsupported.
    }
    return record;
  }

  // Live update: recompute the model and push it into the existing Chart
  // instance (no rebuild, so focus and tab state are preserved). Updates the
  // canvas aria-label, the live-region status and the accessible data
  // table (NIS-023) in place. Accepts options.baselineResponses (FR-I3)
  // and options.profileQuestionIds (NIS-091 scope filter); when the
  // baseline column layout or the chart type/axis set changes the table is
  // rebuilt via render so columns stay correct. Returns the new model, or
  // null when the host was never rendered or the bank is missing.
  function refresh(host, bank, responses, target, options) {
    if (!host || !host._nis2Radar) {
      return null;
    }
    if (bank === null) {
      return null;
    }
    var opts = options || {};
    var realBank = getBank(bank);
    if (!realBank) {
      return null;
    }
    var record = host._nis2Radar;
    var model = null;
    if (Array.isArray(opts.profileQuestionIds)) {
      model = buildViewModel(realBank, responses, target, {
        fallbackTarget: opts.fallbackTarget,
        baselineResponses: opts.baselineResponses,
        questionIds: opts.profileQuestionIds
      });
    } else {
      model = buildRadarModel(realBank, responses, target, {
        fallbackTarget: opts.fallbackTarget,
        baselineResponses: opts.baselineResponses
      });
    }
    if (!model) {
      return null;
    }
    var wantBaseline = model.hasBaseline === true;
    var hadBaseline = !!(record.model && record.model.hasBaseline === true);
    var wantType = model.chartType || "radar";
    var hadType = (record.model && record.model.chartType) || "radar";
    var wantLabels = Array.isArray(model.labels) ? model.labels.join("|") : "";
    var hadLabels = (record.model && Array.isArray(record.model.labels)) ? record.model.labels.join("|") : "";
    if (wantBaseline !== hadBaseline || wantType !== hadType || wantLabels !== hadLabels) {
      // Column/layout or axis-set change: rebuild through render so
      // the canvas, table columns and Chart datasets stay consistent.
      // Preserve focus best-effort: render() rebuilds nodes, which is the
      // only correct path when columns change.
      var doc = null;
      try {
        doc = record.canvas ? record.canvas.ownerDocument : null;
      } catch (errDoc) {
        doc = null;
      }
      if (!doc && typeof document !== "undefined") {
        doc = document;
      }
      var chartCtor = null;
      try {
        chartCtor = record.chart ? record.chart.constructor : null;
      } catch (errCtor) {
        chartCtor = null;
      }
      return render(host, {
        bank: realBank,
        responses: responses,
        target: target,
        fallbackTarget: opts.fallbackTarget,
        baselineResponses: opts.baselineResponses,
        profileQuestionIds: opts.profileQuestionIds,
        scopeSubtitle: opts.scopeSubtitle,
        doc: doc,
        Chart: chartCtor
      }) ? JSON.parse(JSON.stringify(model)) : null;
    }
    record.model = JSON.parse(JSON.stringify(model));
    if (record.chart && record.chart.data) {
      try {
        if (record.chart.data.labels) {
          record.chart.data.labels = model.labels.slice();
        } else {
          record.chart.data.labels = model.labels.slice();
        }
      } catch (err) {
        // Keep going: datasets matter more than labels.
      }
      try {
        var datasets = record.chart.data.datasets;
        if (Array.isArray(datasets) && datasets.length >= 2) {
          datasets[0].data = model.current.slice();
          datasets[1].data = model.target.slice();
          if (model.hasBaseline === true && Array.isArray(model.baseline)) {
            if (datasets.length >= 3) {
              datasets[2].data = model.baseline.slice();
            } else {
              datasets.push({
                label: "Baseline",
                data: model.baseline.slice(),
                fill: false,
                borderWidth: 1,
                borderDash: [2, 3],
                pointRadius: 1
              });
            }
          } else if (datasets.length >= 3) {
            datasets.length = 2;
          }
        } else if (record.config && record.config.data && Array.isArray(record.config.data.datasets)) {
          record.config.data.datasets[0].data = model.current.slice();
          record.config.data.datasets[1].data = model.target.slice();
        }
      } catch (err2) {
        // Ignore; status text below still reflects the new model.
      }
      if (typeof record.chart.update === "function") {
        try {
          record.chart.update();
        } catch (err3) {
          // A failed paint must not break scoring or progress.
        }
      }
    }
    if (record.config && record.config.data) {
      try {
        record.config.data.labels = model.labels.slice();
        if (Array.isArray(record.config.data.datasets) && record.config.data.datasets.length >= 2) {
          record.config.data.datasets[0].data = model.current.slice();
          record.config.data.datasets[1].data = model.target.slice();
          if (model.hasBaseline === true && Array.isArray(model.baseline)) {
            if (record.config.data.datasets.length >= 3) {
              record.config.data.datasets[2].data = model.baseline.slice();
            } else {
              record.config.data.datasets.push({
                label: "Baseline",
                data: model.baseline.slice(),
                fill: false,
                borderWidth: 1,
                borderDash: [2, 3],
                pointRadius: 1
              });
            }
          } else if (record.config.data.datasets.length >= 3) {
            record.config.data.datasets.length = 2;
          }
        }
      } catch (err4) {
        // Ignore config-sync errors.
      }
    }
    if (record.canvas && typeof record.canvas.setAttribute === "function") {
      try {
        record.canvas.setAttribute("aria-label", ariaLabelText(model));
        record.canvas.setAttribute("aria-describedby", TABLE_ID + " " + STATUS_ID);
      } catch (err5) {
        // Ignore when unsupported.
      }
    }
    if (record.status) {
      setText(record.status, statusText(model));
    }
    try {
      syncDataTable(record, model);
    } catch (err6) {
      // A stale table must never break scoring or the chart.
    }
    return JSON.parse(JSON.stringify(model));
  }

  function destroy(host) {
    if (!host) {
      return false;
    }
    destroyChart(host);
    try {
      host._nis2Radar = null;
    } catch (err) {
      // Ignore when unsupported.
    }
    return true;
  }

  NIS2.radar = {
    DOMAIN_COUNT: DOMAIN_COUNT,
    SCALE_MIN: SCALE_MIN,
    SCALE_MAX: SCALE_MAX,
    CANVAS_ID: CANVAS_ID,
    STATUS_ID: STATUS_ID,
    TABLE_ID: TABLE_ID,
    getBank: function () {
      return getBank();
    },
    getBankFrom: getBank,
    normalizeTarget: normalizeTarget,
    axisLabel: axisLabel,
    buildRadarModel: buildRadarModel,
    buildViewModel: buildViewModel,
    chartTypeForScope: chartTypeForScope,
    scopeSubtitleText: scopeSubtitleText,
    buildChartConfig: buildChartConfig,
    buildBarConfig: buildBarConfig,
    statusText: statusText,
    ariaLabelText: ariaLabelText,
    formatTableScore: formatTableScore,
    formatDelta: formatDelta,
    buildDataRows: buildDataRows,
    buildDataTable: buildDataTable,
    syncDataTable: syncDataTable,
    render: render,
    refresh: refresh,
    destroy: destroy
  };
})(typeof window !== "undefined" ? window : globalThis);

if (typeof module !== "undefined") {
  module.exports = (typeof window !== "undefined" ? window : globalThis).NIS2;
}
