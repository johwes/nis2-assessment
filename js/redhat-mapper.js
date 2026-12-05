/* redhat-mapper.js: Tab 3 pure mapping logic (NIS-042, SPEC 6, FR-R2 + FR-R3). */
/* Classic script (SPEC 2.5): exposes window.NIS2.redhatMapper, no fetch, no ES modules. */
/* All functions are pure: no DOM, no storage, no network. User text is never */
/* rendered here; callers must use textContent only (NFR-6). */
(function (root) {
  "use strict";

  var NIS2 = root.NIS2 || (root.NIS2 = {});

  var DEFAULT_TARGET = 3.0;
  var VALID_COVERAGE = {
    redhat_core: true,
    redhat_plus_ecosystem: true,
    ecosystem_only: true,
    out_of_scope: true
  };

  function isPlainObject(value) {
    return value !== null && typeof value === "object" && !Array.isArray(value);
  }

  // Response normaliser (mirrors scoring.js/state.js so this module stays
  // dependency-free). N/A entries keep their score so unchecking restores it;
  // gap detection ignores the score while na is true (FR-A6, FR-R2).
  function normalizeResponse(entry) {
    if (typeof entry === "number" && entry >= 0 && entry <= 4 && Math.floor(entry) === entry) {
      return { score: entry, notes: "", na: false, naJustification: "" };
    }
    if (!isPlainObject(entry)) {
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

  function isApplicable(entry) {
    return normalizeResponse(entry).na !== true;
  }

  function isAnswered(entry) {
    var norm = normalizeResponse(entry);
    return norm.na !== true && norm.score !== null && norm.score !== undefined;
  }

  function scoreOf(entry) {
    var norm = normalizeResponse(entry);
    if (norm.na === true) {
      return null;
    }
    return norm.score;
  }

  // Targets are 0-4 floats (2.5 / 3.0 defaults). Anything else falls back.
  function normalizeTarget(value, fallback) {
    var num = typeof value === "number" ? value : Number(value);
    if (typeof num === "number" && isFinite(num) && num >= 0 && num <= 4) {
      return num;
    }
    var fb = typeof fallback === "number" ? fallback : Number(fallback);
    if (typeof fb === "number" && isFinite(fb) && fb >= 0 && fb <= 4) {
      return fb;
    }
    return DEFAULT_TARGET;
  }

  function domainsOf(bank) {
    if (!bank || !Array.isArray(bank.domains)) {
      return [];
    }
    return bank.domains;
  }

  function mappingsOf(catalogue) {
    if (!catalogue || !Array.isArray(catalogue.questionMappings)) {
      return [];
    }
    return catalogue.questionMappings;
  }

  function solutionsOf(catalogue) {
    if (!catalogue || !isPlainObject(catalogue.solutions)) {
      return {};
    }
    return catalogue.solutions;
  }

  // Accept either a bare responses map ({ qid: { score } }) or a report/state
  // wrapper ({ responses: {...} }). Anything else yields {}. `computed` is
  // always ignored: callers must recompute from `responses` (SPEC 3.2).
  function extractResponses(input) {
    if (!input) {
      return {};
    }
    if (isPlainObject(input.responses)) {
      return input.responses;
    }
    if (isPlainObject(input)) {
      // Heuristic: a bare responses map has no `exportVersion`/`metadata`
      // marker. Export/state wrappers without `responses` hold no answers.
      if (Object.prototype.hasOwnProperty.call(input, "exportVersion") ||
          Object.prototype.hasOwnProperty.call(input, "metadata") ||
          Object.prototype.hasOwnProperty.call(input, "computed")) {
        return {};
      }
      return input;
    }
    return {};
  }

  // questionId -> mapping. First entry wins on duplicates; duplicates are a
  // data error surfaced via analyze().warnings, never an exception.
  function mappingById(catalogue) {
    var out = {};
    var mappings = mappingsOf(catalogue);
    for (var i = 0; i < mappings.length; i++) {
      var mapping = mappings[i];
      if (!isPlainObject(mapping) || typeof mapping.questionId !== "string" || !mapping.questionId) {
        continue;
      }
      if (!Object.prototype.hasOwnProperty.call(out, mapping.questionId)) {
        out[mapping.questionId] = mapping;
      }
    }
    return out;
  }

  function normalizeSolutionIds(mapping, knownSolutions) {
    var ids = mapping && Array.isArray(mapping.solutionIds) ? mapping.solutionIds : [];
    var out = [];
    var seen = {};
    for (var i = 0; i < ids.length; i++) {
      var id = ids[i];
      if (typeof id !== "string" || !id) {
        continue;
      }
      if (seen[id]) {
        continue;
      }
      seen[id] = true;
      // Unknown solution ids are dropped here and reported via warnings.
      if (knownSolutions && !Object.prototype.hasOwnProperty.call(knownSolutions, id)) {
        continue;
      }
      out.push(id);
    }
    return out;
  }

  function coverageOf(mapping) {
    if (mapping && typeof mapping.coverage === "string" && VALID_COVERAGE[mapping.coverage]) {
      return mapping.coverage;
    }
    return "unmapped";
  }

  // FR-R2: a gap is any applicable, answered question with score < target.
  // Returns one row per gap, sorted by gap descending with a stable
  // questionId tie-break (mirrors scoring.compareGaps). Unanswered, N/A and
  // at/above-target questions are excluded. Unknown response ids are ignored.
  // Never throws on malformed input.
  function findGaps(bank, catalogue, responsesInput, target) {
    var out = [];
    try {
      var domains = domainsOf(bank);
      if (domains.length === 0) {
        return out;
      }
      var responses = extractResponses(responsesInput);
      if (!isPlainObject(responses)) {
        return out;
      }
      var t = normalizeTarget(target, DEFAULT_TARGET);
      var solutions = solutionsOf(catalogue);
      var hasSolutions = catalogue && isPlainObject(catalogue.solutions);
      var byMapping = mappingById(catalogue);
      // Known bank ids, for ignoring unknown response ids (SPEC 3.2).
      var known = {};
      for (var d = 0; d < domains.length; d++) {
        var domain = domains[d] || {};
        var questions = Array.isArray(domain.questions) ? domain.questions : [];
        for (var qi = 0; qi < questions.length; qi++) {
          var q = questions[qi] || {};
          if (q.id) {
            known[String(q.id)] = true;
          }
        }
      }
      for (var d2 = 0; d2 < domains.length; d2++) {
        var dom = domains[d2] || {};
        var qs = Array.isArray(dom.questions) ? dom.questions : [];
        for (var i = 0; i < qs.length; i++) {
          var question = qs[i] || {};
          if (!question.id) {
            continue;
          }
          var qid = String(question.id);
          var entry = responses[qid];
          if (!isAnswered(entry)) {
            continue;
          }
          var score = scoreOf(entry);
          if (typeof score !== "number" || !isFinite(score)) {
            continue;
          }
          var gap = t - score;
          if (!(gap > 0)) {
            continue;
          }
          var mapping = Object.prototype.hasOwnProperty.call(byMapping, qid) ? byMapping[qid] : null;
          var solutionIds = normalizeSolutionIds(mapping, hasSolutions ? solutions : null);
          out.push({
            questionId: qid,
            domainId: dom.id ? String(dom.id) : "",
            prompt: typeof question.prompt === "string" ? question.prompt : "",
            score: score,
            target: t,
            gap: gap,
            coverage: coverageOf(mapping),
            solutionIds: solutionIds,
            howItHelps: mapping && typeof mapping.howItHelps === "string" ? mapping.howItHelps : "",
            confidence: mapping && typeof mapping.confidence === "string" ? mapping.confidence : "",
            status: mapping && typeof mapping.status === "string" ? mapping.status : ""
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
      void known;
    } catch (err) {
      return [];
    }
    return out;
  }

  function compareProducts(a, b) {
    // SPEC 6 productRank(p): (count of gaps closed, sum of gap severity),
    // sorted descending and lexicographic. Ties break by solutionId so the
    // order is stable across runs.
    if (b.gapCount !== a.gapCount) {
      return b.gapCount - a.gapCount;
    }
    if (b.totalGap !== a.totalGap) {
      return b.totalGap - a.totalGap;
    }
    if (a.solutionId < b.solutionId) {
      return -1;
    }
    if (a.solutionId > b.solutionId) {
      return 1;
    }
    return 0;
  }

  function copyStrings(list) {
    var out = [];
    if (!Array.isArray(list)) {
      return out;
    }
    for (var i = 0; i < list.length; i++) {
      if (typeof list[i] === "string") {
        out.push(list[i]);
      }
    }
    return out;
  }

  // FR-R3: ranked Reference Stack. Products are sorted by the number of gaps
  // they close, then by the sum of gap severity. Each entry carries its
  // capabilities and the evidence it generates. Gaps without solutionIds
  // (ecosystem_only, out_of_scope, unmapped) never rank a product.
  // `gaps` is the output of findGaps(); `catalogue` supplies solution detail.
  // Never throws; malformed input yields [].
  function rankProducts(gaps, catalogue) {
    try {
      if (!Array.isArray(gaps) || gaps.length === 0) {
        return [];
      }
      var solutions = solutionsOf(catalogue);
      var buckets = {};
      for (var i = 0; i < gaps.length; i++) {
        var gap = gaps[i];
        if (!isPlainObject(gap) || typeof gap.questionId !== "string") {
          continue;
        }
        var ids = Array.isArray(gap.solutionIds) ? gap.solutionIds : [];
        for (var s = 0; s < ids.length; s++) {
          var id = ids[s];
          if (typeof id !== "string" || !id) {
            continue;
          }
          // Drop references to unknown solutions; they are reported via
          // analyze().warnings instead of ranking a phantom product.
          if (!Object.prototype.hasOwnProperty.call(solutions, id)) {
            continue;
          }
          if (!Object.prototype.hasOwnProperty.call(buckets, id)) {
            buckets[id] = { solutionId: id, gaps: [], totalGap: 0 };
          }
          var gapValue = typeof gap.gap === "number" && isFinite(gap.gap) ? gap.gap : 0;
          buckets[id].gaps.push({
            questionId: String(gap.questionId),
            domainId: typeof gap.domainId === "string" ? gap.domainId : "",
            gap: gapValue,
            score: typeof gap.score === "number" ? gap.score : null,
            coverage: typeof gap.coverage === "string" ? gap.coverage : ""
          });
          buckets[id].totalGap += gapValue;
        }
      }
      var out = [];
      for (var key in buckets) {
        if (!Object.prototype.hasOwnProperty.call(buckets, key)) {
          continue;
        }
        var bucket = buckets[key];
        var detail = solutions[key] || {};
        bucket.gaps.sort(function (a, b) {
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
        out.push({
          solutionId: String(bucket.solutionId),
          name: typeof detail.name === "string" ? detail.name : String(bucket.solutionId),
          layer: typeof detail.layer === "string" ? detail.layer : "",
          tagline: typeof detail.tagline === "string" ? detail.tagline : "",
          capabilities: copyStrings(detail.capabilities),
          evidenceGenerated: copyStrings(detail.evidenceGenerated),
          ecosystemIntegrations: copyStrings(detail.ecosystemIntegrations),
          lifecycle: typeof detail.lifecycle === "string" ? detail.lifecycle : "",
          status: typeof detail.status === "string" ? detail.status : "",
          gapCount: bucket.gaps.length,
          totalGap: bucket.totalGap,
          gaps: bucket.gaps
        });
      }
      out.sort(compareProducts);
      return out;
    } catch (err) {
      return [];
    }
  }

  // Convenience bundle for Tab 3 (FR-R2 + FR-R3): gaps plus the ranked
  // stack, with data-quality warnings (unknown solutions, duplicate or
  // missing mappings). Pure and never throws.
  function analyze(bank, catalogue, responsesInput, target) {
    var empty = {
      gaps: [],
      rankedProducts: [],
      target: normalizeTarget(target, DEFAULT_TARGET),
      totalGaps: 0,
      warnings: [],
      unmappedQuestionIds: []
    };
    try {
      var t = normalizeTarget(target, DEFAULT_TARGET);
      empty.target = t;
      var gaps = findGaps(bank, catalogue, responsesInput, t);
      var ranked = rankProducts(gaps, catalogue);
      var warnings = [];
      var unmapped = [];
      var solutions = solutionsOf(catalogue);
      var hasSolutions = catalogue && isPlainObject(catalogue.solutions);
      // Unknown solution references (dropped from gaps/ranking).
      var mappings = mappingsOf(catalogue);
      for (var i = 0; i < mappings.length; i++) {
        var mapping = mappings[i];
        if (!isPlainObject(mapping) || !Array.isArray(mapping.solutionIds)) {
          continue;
        }
        for (var s = 0; s < mapping.solutionIds.length; s++) {
          var id = mapping.solutionIds[s];
          if (typeof id === "string" && id && hasSolutions &&
              !Object.prototype.hasOwnProperty.call(solutions, id)) {
            warnings.push("Unknown solution \"" + id + "\" mapped from \"" +
              String(mapping.questionId) + "\" was ignored.");
          }
        }
      }
      // Duplicate mappings for the same question.
      var seen = {};
      for (var d = 0; d < mappings.length; d++) {
        var m = mappings[d];
        if (!isPlainObject(m) || typeof m.questionId !== "string" || !m.questionId) {
          continue;
        }
        if (seen[m.questionId]) {
          warnings.push("Duplicate mapping for \"" + String(m.questionId) + "\"; the first entry was used.");
        } else {
          seen[m.questionId] = true;
        }
      }
      // Bank questions with no mapping at all.
      var domains = domainsOf(bank);
      var byMapping = mappingById(catalogue);
      for (var d2 = 0; d2 < domains.length; d2++) {
        var questions = (domains[d2] && Array.isArray(domains[d2].questions)) ? domains[d2].questions : [];
        for (var q = 0; q < questions.length; q++) {
          var qid = questions[q] && questions[q].id ? String(questions[q].id) : "";
          if (!qid) {
            continue;
          }
          if (!Object.prototype.hasOwnProperty.call(byMapping, qid)) {
            unmapped.push(qid);
          }
        }
      }
      if (unmapped.length > 0) {
        warnings.push(unmapped.length + " question(s) have no mapping and were treated as unmapped.");
      }
      return {
        gaps: gaps,
        rankedProducts: ranked,
        target: t,
        totalGaps: gaps.length,
        warnings: warnings,
        unmappedQuestionIds: unmapped
      };
    } catch (err) {
      return empty;
    }
  }

  // --- NIS-043 Tab 3 UI (FR-R1, FR-R3, FR-R4) -----------------------------
  // Renders into a dedicated host only and never touches Tabs 1-2, FR-R8.
  // All user text via textContent, NFR-6; classic script, SPEC 2.5 compliant.

  var MAX_UPLOAD_BYTES = 2 * 1024 * 1024;
  var REDHAT_ATTR = "data-redhat";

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

  function getCatalogue(explicitCatalogue) {
    if (explicitCatalogue && typeof explicitCatalogue === "object" &&
        isPlainObject(explicitCatalogue.solutions) && Array.isArray(explicitCatalogue.questionMappings)) {
      return explicitCatalogue;
    }
    var globalCat = root.NIS2_SOLUTIONS;
    if (globalCat && typeof globalCat === "object" &&
        isPlainObject(globalCat.solutions) && Array.isArray(globalCat.questionMappings)) {
      return globalCat;
    }
    return null;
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

  function mark(el, value) {
    try {
      el.setAttribute(REDHAT_ATTR, value);
    } catch (err) {
      // Marker is best-effort only.
    }
  }

  // One decimal for real scores ("2.0"), em dash for missing (mirrors overview).
  function formatScore(value) {
    if (typeof value !== "number" || !isFinite(value)) {
      return "\u2014";
    }
    var rounded = Math.round(value * 10) / 10;
    return rounded.toFixed(1);
  }

  function questionLookup(bank) {
    var out = {};
    var domains = domainsOf(bank);
    for (var d = 0; d < domains.length; d++) {
      var domain = domains[d] || {};
      var questions = Array.isArray(domain.questions) ? domain.questions : [];
      for (var i = 0; i < questions.length; i++) {
        var q = questions[i] || {};
        if (!q.id) {
          continue;
        }
        out[String(q.id)] = { domain: domain, question: q };
      }
    }
    return out;
  }

  function domainLabel(domain, fallback) {
    var chapter = domain && domain.chapter !== undefined && domain.chapter !== null && domain.chapter !== ""
      ? String(domain.chapter) : String(fallback || "");
    var title = domain && typeof domain.title === "string" ? domain.title : "";
    if (chapter && title) {
      return "Ch " + chapter + ": " + title;
    }
    if (title) {
      return title;
    }
    if (domain && typeof domain.id === "string" && domain.id) {
      return "Ch " + chapter + ": " + domain.id;
    }
    return "Ch " + chapter;
  }

  function countAnswered(bank, responses) {
    var lookup = questionLookup(bank);
    var count = 0;
    for (var qid in lookup) {
      if (!Object.prototype.hasOwnProperty.call(lookup, qid)) {
        continue;
      }
      if (isAnswered((responses || {})[qid])) {
        count += 1;
      }
    }
    return count;
  }

  // FR-R1 source line. Never throws. Callers assign via textContent.
  function sourceText(options) {
    var opts = isPlainObject(options) ? options : {};
    var sourceName = typeof opts.sourceName === "string" && opts.sourceName ? opts.sourceName : "current session";
    var exportedAt = typeof opts.exportedAt === "string" && opts.exportedAt ? opts.exportedAt : "";
    var metadata = isPlainObject(opts.metadata) ? opts.metadata : {};
    var org = typeof metadata.organization === "string" && metadata.organization ? metadata.organization : "";
    var classification = metadata.entityClassification === "important" || metadata.entityClassification === "essential"
      ? metadata.entityClassification : "";
    var target = normalizeTarget(opts.target, DEFAULT_TARGET);
    var gapCount = typeof opts.gapCount === "number" ? opts.gapCount : null;
    var head = "Source: " + sourceName;
    if (exportedAt) {
      head += " (exported " + exportedAt + ")";
    }
    var details = [];
    if (org) {
      details.push(org);
    }
    if (classification) {
      details.push(classification);
    }
    details.push("target " + formatScore(target));
    if (gapCount !== null) {
      details.push(String(gapCount) + (gapCount === 1 ? " gap" : " gaps"));
    }
    if (details.length > 0) {
      head += " \u2014 " + details.join(", ");
    }
    head += ".";
    return head;
  }

  // Minimal upload parse when NIS2.state is absent (tests, unusual load
  // order). Prefers NIS2.state.importFromText so SPEC 3.2 validation,
  // version warnings and unknown-ID handling match Tab 1 imports.
  function parseUploadText(text, bank) {
    if (typeof text !== "string" || !text.replace(/^\s+|\s+$/g, "")) {
      return { ok: false, error: "File is empty. Current view was left unchanged." };
    }
    try {
      if (NIS2.state && typeof NIS2.state.importFromText === "function") {
        var result = NIS2.state.importFromText(text, bank || null, {});
        if (!result || result.ok !== true) {
          var failures = (result && result.errors) || ["could not read the report"];
          return { ok: false, error: "Import failed: " + String(failures[0]) + " Current view was left unchanged.", result: result };
        }
        return {
          ok: true,
          state: result.state,
          doc: result.doc,
          warnings: Array.isArray(result.warnings) ? result.warnings : []
        };
      }
    } catch (err) {
      return { ok: false, error: "Import failed: could not read the report. Current view was left unchanged." };
    }
    var parsed = null;
    try {
      parsed = JSON.parse(text);
    } catch (err2) {
      return { ok: false, error: "File is not valid JSON. Current view was left unchanged." };
    }
    if (!isPlainObject(parsed) || !isPlainObject(parsed.responses)) {
      return { ok: false, error: "Report must be a JSON object with a responses map. Current view was left unchanged." };
    }
    var metadata = isPlainObject(parsed.metadata) ? parsed.metadata : {};
    var responses = {};
    for (var key in parsed.responses) {
      if (Object.prototype.hasOwnProperty.call(parsed.responses, key)) {
        responses[String(key)] = parsed.responses[key];
      }
    }
    return {
      ok: true,
      state: { metadata: metadata, responses: responses },
      doc: parsed,
      warnings: []
    };
  }

  // Upload controls for standalone Tab 3 use (FR-R1). Options:
  // { doc, getBank, onUpload, onUseLive, readFile, FileReaderImpl, showLiveButton }.
  // `onUpload(uploadedState, result)` runs only for valid files, where
  // uploadedState is { metadata, responses, exportedAt, sourceName }.
  // Never touches Tabs 1-2 and never mutates the live answers.
  function renderUploadControls(host, options) {
    if (!host) {
      return null;
    }
    var opts = isPlainObject(options) ? options : {};
    var doc = resolveDoc(host, opts.doc);
    if (!doc || typeof doc.createElement !== "function") {
      return null;
    }
    var wrap = makeEl(doc, "div", "nis2-redhat-upload");
    mark(wrap, "upload");

    var label = doc.createElement("label");
    label.setAttribute("for", "nis2-redhat-file");
    setText(label, "Upload maturity report (JSON)");
    wrap.appendChild(label);

    var input = doc.createElement("input");
    input.setAttribute("type", "file");
    input.setAttribute("id", "nis2-redhat-file");
    input.setAttribute("name", "nis2-redhat-file");
    input.setAttribute("accept", ".json,application/json");
    wrap.appendChild(input);

    var liveButton = null;
    if (opts.showLiveButton !== false) {
      liveButton = doc.createElement("button");
      liveButton.setAttribute("type", "button");
      liveButton.setAttribute("id", "nis2-redhat-live");
      setText(liveButton, "Use current session");
      if (typeof liveButton.addEventListener === "function") {
        liveButton.addEventListener("click", function () {
          setText(status, uploadDefaultStatusText());
          if (typeof opts.onUseLive === "function") {
            try {
              opts.onUseLive();
            } catch (err) {
              // Status already reset; never throw.
            }
          }
        });
      }
      wrap.appendChild(liveButton);
    }

    var status = makeEl(doc, "p", "nis2-redhat-upload-status");
    status.setAttribute("aria-live", "polite");
    status.setAttribute("id", "nis2-redhat-upload-status");
    setText(status, uploadDefaultStatusText());
    wrap.appendChild(status);

    function show(message) {
      setText(status, message);
    }

    function currentBank() {
      try {
        if (typeof opts.getBank === "function") {
          return opts.getBank();
        }
      } catch (errBank) {
        // Fall through to the global bank.
      }
      return getBank(null);
    }

    function handleText(text, fileName) {
      var parsed = null;
      try {
        parsed = parseUploadText(text, currentBank());
      } catch (err) {
        show("Import failed: could not read the report. Current view was left unchanged.");
        return;
      }
      if (!parsed || parsed.ok !== true) {
        show((parsed && parsed.error) || "Import failed: could not read the report. Current view was left unchanged.");
        return;
      }
      var uploadState = {
        metadata: parsed.state.metadata,
        responses: parsed.state.responses,
        exportedAt: parsed.doc && typeof parsed.doc.exportedAt === "string" ? parsed.doc.exportedAt : null,
        sourceName: fileName ? String(fileName) : "uploaded report"
      };
      var warnSuffix = parsed.warnings && parsed.warnings.length > 0 ? " Warnings: " + parsed.warnings.join(" ") : "";
      var answerCount = 0;
      try {
        answerCount = Object.keys(uploadState.responses).length;
      } catch (errCount) {
        answerCount = 0;
      }
      show("Loaded " + uploadState.sourceName + ": " + String(answerCount) + " answers." + warnSuffix);
      if (typeof opts.onUpload === "function") {
        try {
          opts.onUpload(uploadState, parsed);
        } catch (errCb) {
          // Status already reflects the upload; never throw.
        }
      }
      try {
        input.value = "";
      } catch (errReset) {
        // Ignore when unsupported.
      }
    }

    function handleFile(file) {
      if (!file) {
        return;
      }
      var size = (file && typeof file.size === "number") ? file.size : null;
      if (size !== null && size > MAX_UPLOAD_BYTES) {
        show("Import failed: file is larger than 2 MB (" + String(size) + " bytes); import rejected. Current view was left unchanged.");
        return;
      }
      var name = (file && typeof file.name === "string" && file.name) ? file.name : "uploaded report";
      if (typeof opts.readFile === "function") {
        try {
          opts.readFile(file, function (err, text) {
            if (err) {
              show("Import failed: could not read the file. Current view was left unchanged.");
              return;
            }
            handleText(text, name);
          });
        } catch (errRead) {
          show("Import failed: could not read the file. Current view was left unchanged.");
        }
        return;
      }
      var ReaderImpl = opts.FileReaderImpl || root.FileReader || (typeof FileReader !== "undefined" ? FileReader : null);
      if (!ReaderImpl) {
        show("Import failed: file reading is not supported in this browser. Current view was left unchanged.");
        return;
      }
      try {
        var reader = new ReaderImpl();
        reader.onload = function (event) {
          var text = null;
          try {
            text = event && event.target ? event.target.result : null;
          } catch (errEvent) {
            text = null;
          }
          if (typeof text !== "string") {
            try {
              text = reader.result;
            } catch (errResult) {
              text = null;
            }
          }
          if (typeof text !== "string") {
            show("Import failed: could not read the file. Current view was left unchanged.");
            return;
          }
          handleText(text, name);
        };
        reader.onerror = function () {
          show("Import failed: could not read the file. Current view was left unchanged.");
        };
        reader.readAsText(file);
      } catch (errNew) {
        show("Import failed: could not read the file. Current view was left unchanged.");
      }
    }

    if (typeof input.addEventListener === "function") {
      input.addEventListener("change", function () {
        var file = null;
        try {
          if (input.files && input.files.length > 0) {
            file = input.files[0];
          }
        } catch (errFiles) {
          file = null;
        }
        if (!file && opts.testFile) {
          file = opts.testFile;
        }
        handleFile(file);
      });
    }
    host.appendChild(wrap);
    return { element: wrap, input: input, liveButton: liveButton, statusEl: status };
  }

  function uploadDefaultStatusText() {
    return "Tab 3 works standalone: upload an exported maturity report, or use the current session from Tab 1.";
  }

  function buildSourceSection(doc, info) {
    var section = makeEl(doc, "div", "nis2-redhat-source-wrap");
    mark(section, "source");
    var line = makeEl(doc, "p", "nis2-redhat-source");
    line.setAttribute("aria-live", "polite");
    line.setAttribute("id", "nis2-redhat-source");
    setText(line, sourceText(info));
    section.appendChild(line);
    return section;
  }

  function buildStackSection(doc, rankedProducts) {
    var section = makeEl(doc, "section", "nis2-redhat-stack");
    mark(section, "stack");
    var heading = makeEl(doc, "h3", "nis2-redhat-heading");
    setText(heading, "Ranked reference stack");
    section.appendChild(heading);
    var hint = makeEl(doc, "p", "nis2-redhat-hint");
    setText(hint, "Products are ranked by the number of gaps they help close, then by total gap severity. Each product shows its capabilities and the evidence it generates.");
    section.appendChild(hint);
    if (!rankedProducts || rankedProducts.length === 0) {
      var empty = makeEl(doc, "p", "nis2-redhat-empty");
      setText(empty, "No Red Hat-mapped gaps in this report, so the reference stack is empty. Per-gap details below still explain each gap.");
      section.appendChild(empty);
      return section;
    }
    var list = doc.createElement("ol");
    list.setAttribute("class", "nis2-redhat-stack-list");
    for (var i = 0; i < rankedProducts.length; i++) {
      (function (entry, rank) {
        var li = doc.createElement("li");
        li.setAttribute("class", "nis2-redhat-stack-item");
        li.setAttribute("data-solution", entry.solutionId);
        var head = makeEl(doc, "p", "nis2-redhat-stack-head");
        setText(head, String(rank + 1) + ". " + entry.name + " \u2014 closes " +
          String(entry.gapCount) + (entry.gapCount === 1 ? " gap" : " gaps") +
          " (total gap " + formatScore(entry.totalGap) + ")");
        li.appendChild(head);
        if (entry.layer) {
          var layer = makeEl(doc, "p", "nis2-redhat-layer");
          setText(layer, entry.layer + (entry.tagline ? " \u00B7 " + entry.tagline : ""));
          li.appendChild(layer);
        } else if (entry.tagline) {
          var tag = makeEl(doc, "p", "nis2-redhat-layer");
          setText(tag, entry.tagline);
          li.appendChild(tag);
        }
        var meta = makeEl(doc, "p", "nis2-redhat-meta");
        var lifecycle = entry.lifecycle ? "Lifecycle: " + entry.lifecycle : "Lifecycle: \u2014";
        var status = entry.status ? "Status: " + entry.status : "Status: \u2014";
        setText(meta, lifecycle + " \u00B7 " + status);
        li.appendChild(meta);
        if (Array.isArray(entry.capabilities) && entry.capabilities.length > 0) {
          var capTitle = makeEl(doc, "p", "nis2-redhat-subhead");
          setText(capTitle, "Capabilities:");
          li.appendChild(capTitle);
          var capList = doc.createElement("ul");
          capList.setAttribute("class", "nis2-redhat-caps");
          for (var c = 0; c < entry.capabilities.length; c++) {
            var capItem = doc.createElement("li");
            setText(capItem, entry.capabilities[c]);
            capList.appendChild(capItem);
          }
          li.appendChild(capList);
        }
        if (Array.isArray(entry.evidenceGenerated) && entry.evidenceGenerated.length > 0) {
          var evTitle = makeEl(doc, "p", "nis2-redhat-subhead");
          setText(evTitle, "Evidence it generates:");
          li.appendChild(evTitle);
          var evList = doc.createElement("ul");
          evList.setAttribute("class", "nis2-redhat-evidence");
          for (var e = 0; e < entry.evidenceGenerated.length; e++) {
            var evItem = doc.createElement("li");
            setText(evItem, entry.evidenceGenerated[e]);
            evList.appendChild(evItem);
          }
          li.appendChild(evList);
        }
        if (Array.isArray(entry.gaps) && entry.gaps.length > 0) {
          var gapsLine = makeEl(doc, "p", "nis2-redhat-closes");
          var ids = [];
          for (var g = 0; g < entry.gaps.length; g++) {
            if (entry.gaps[g] && entry.gaps[g].questionId) {
              ids.push(String(entry.gaps[g].questionId));
            }
          }
          setText(gapsLine, "Closes: " + ids.join(", "));
          li.appendChild(gapsLine);
        }
        list.appendChild(li);
      })(rankedProducts[i], i);
    }
    section.appendChild(list);
    return section;
  }

  function buildGapsSection(doc, gaps, catalogue, bank) {
    var section = makeEl(doc, "section", "nis2-redhat-gaps");
    mark(section, "gaps");
    var heading = makeEl(doc, "h3", "nis2-redhat-heading");
    setText(heading, "Per-gap solutions");
    section.appendChild(heading);
    var hint = makeEl(doc, "p", "nis2-redhat-hint");
    setText(hint, "One card per gap (score below target). Each card shows the question, score versus target, and the mapped solution cards with an explanation of how each helps.");
    section.appendChild(hint);
    if (!gaps || gaps.length === 0) {
      var empty = makeEl(doc, "p", "nis2-redhat-empty");
      setText(empty, "No gaps in this report: every answered question meets the target.");
      section.appendChild(empty);
      return section;
    }
    var lookup = questionLookup(bank);
    var solutions = solutionsOf(catalogue);
    var list = doc.createElement("ol");
    list.setAttribute("class", "nis2-redhat-gap-list");
    for (var i = 0; i < gaps.length; i++) {
      (function (gap, rank) {
        var li = doc.createElement("li");
        li.setAttribute("class", "nis2-redhat-gap-item");
        li.setAttribute("data-gap", gap.questionId);
        var rankEl = makeEl(doc, "p", "nis2-redhat-gap-rank");
        setText(rankEl, String(rank + 1) + ". Gap " + formatScore(gap.gap) +
          " \u2014 score " + formatScore(gap.score) + ", target " + formatScore(gap.target));
        li.appendChild(rankEl);
        var promptEl = makeEl(doc, "p", "nis2-redhat-gap-prompt");
        setText(promptEl, gap.prompt || gap.questionId);
        li.appendChild(promptEl);
        var entry = lookup[gap.questionId] || {};
        var domain = entry.domain || null;
        var question = entry.question || {};
        var metaParts = [];
        if (domain) {
          metaParts.push(domainLabel(domain, ""));
        } else if (gap.domainId) {
          metaParts.push(gap.domainId);
        }
        if (question && question.enisaRef) {
          metaParts.push(String(question.enisaRef));
        }
        metaParts.push(gap.questionId);
        var metaEl = makeEl(doc, "p", "nis2-redhat-meta");
        setText(metaEl, metaParts.join(" \u00B7 "));
        li.appendChild(metaEl);
        if (gap.howItHelps) {
          var help = makeEl(doc, "p", "nis2-redhat-how");
          setText(help, gap.howItHelps);
          li.appendChild(help);
        }
        var ids = Array.isArray(gap.solutionIds) ? gap.solutionIds : [];
        if (ids.length > 0) {
          var cardsTitle = makeEl(doc, "p", "nis2-redhat-subhead");
          setText(cardsTitle, ids.length === 1 ? "Mapped solution:" : "Mapped solutions:");
          li.appendChild(cardsTitle);
          var cards = doc.createElement("ul");
          cards.setAttribute("class", "nis2-redhat-cards");
          for (var s = 0; s < ids.length; s++) {
            (function (solutionId) {
              var detail = (solutions && solutions[solutionId]) || {};
              var card = doc.createElement("li");
              card.setAttribute("class", "nis2-redhat-card");
              card.setAttribute("data-solution", solutionId);
              var nameEl = makeEl(doc, "p", "nis2-redhat-card-name");
              setText(nameEl, (typeof detail.name === "string" && detail.name) ? detail.name : solutionId);
              card.appendChild(nameEl);
              if (typeof detail.tagline === "string" && detail.tagline) {
                var tagEl = makeEl(doc, "p", "nis2-redhat-card-tagline");
                setText(tagEl, detail.tagline);
                card.appendChild(tagEl);
              }
              if (Array.isArray(detail.capabilities) && detail.capabilities.length > 0) {
                var capList = doc.createElement("ul");
                capList.setAttribute("class", "nis2-redhat-card-caps");
                for (var c = 0; c < detail.capabilities.length; c++) {
                  var capItem = doc.createElement("li");
                  setText(capItem, detail.capabilities[c]);
                  capList.appendChild(capItem);
                }
                card.appendChild(capList);
              }
              cards.appendChild(card);
            })(ids[s]);
          }
          li.appendChild(cards);
        } else {
          var noMap = makeEl(doc, "p", "nis2-redhat-nomap");
          var coverage = typeof gap.coverage === "string" && gap.coverage ? gap.coverage : "unmapped";
          setText(noMap, "No Red Hat product maps to this gap (" + coverage + "). See the ecosystem and governance panels for next steps.");
          li.appendChild(noMap);
        }
        list.appendChild(li);
      })(gaps[i], i);
    }
    section.appendChild(list);
    return section;
  }

  function buildWarningsSection(doc, warnings) {
    if (!Array.isArray(warnings) || warnings.length === 0) {
      return null;
    }
    var section = makeEl(doc, "div", "nis2-redhat-warnings");
    mark(section, "warnings");
    var heading = makeEl(doc, "h3", "nis2-redhat-heading");
    setText(heading, "Mapping notes");
    section.appendChild(heading);
    var list = doc.createElement("ul");
    list.setAttribute("class", "nis2-redhat-warnings-list");
    for (var i = 0; i < warnings.length; i++) {
      var item = doc.createElement("li");
      setText(item, warnings[i]);
      list.appendChild(item);
    }
    section.appendChild(list);
    return section;
  }

  function clearHost(host) {
    while (host.firstChild) {
      try {
        host.removeChild(host.firstChild);
      } catch (err) {
        break;
      }
    }
  }

  // FR-R1: input is the live session or an uploaded export; the source and
  // date are shown. FR-R3: ranked stack. FR-R4: per-gap cards.
  // Works standalone through upload and only touches `host` (FR-R8).
  // Options: { bank, catalogue, responses, target, metadata, exportedAt,
  //   sourceName, doc, onUpload, onUseLive, readFile, FileReaderImpl,
  //   testFile, extraWarnings }.
  // Returns { gaps, rankedProducts, target, sourceName, warnings } or null.
  function render(host, options) {
    if (!host) {
      return null;
    }
    var opts = isPlainObject(options) ? options : {};
    if (opts.bank === null || opts.catalogue === null) {
      return null;
    }
    var bank = getBank(opts.bank);
    var catalogue = getCatalogue(opts.catalogue);
    if (!bank || !catalogue) {
      return null;
    }
    var doc = resolveDoc(host, opts.doc);
    if (!doc || typeof doc.createElement !== "function") {
      return null;
    }
    var responses = isPlainObject(opts.responses) ? opts.responses : {};
    // Bare-number maps are accepted (mirrors findGaps); export wrappers are
    // unwrapped via extractResponses so `computed` is ignored (SPEC 3.2).
    if (!isPlainObject(opts.responses) || Object.prototype.hasOwnProperty.call(responses, "responses")) {
      try {
        responses = extractResponses(opts.responses) || {};
      } catch (errExtract) {
        responses = {};
      }
    }
    var metadata = isPlainObject(opts.metadata) ? opts.metadata : {};
    var target = normalizeTarget(opts.target, DEFAULT_TARGET);
    // A metadata targetBaseline overrides an absent explicit target; an
    // explicit finite target always wins so tests stay deterministic.
    if (opts.target === undefined || opts.target === null || opts.target === "") {
      if (typeof metadata.targetBaseline === "number" && isFinite(metadata.targetBaseline)) {
        target = normalizeTarget(metadata.targetBaseline, DEFAULT_TARGET);
      }
    }
    var sourceName = typeof opts.sourceName === "string" && opts.sourceName ? opts.sourceName : "current session";
    var exportedAt = typeof opts.exportedAt === "string" ? opts.exportedAt : null;

    var result = null;
    try {
      result = analyze(bank, catalogue, responses, target);
    } catch (err) {
      result = { gaps: [], rankedProducts: [], target: target, totalGaps: 0, warnings: [], unmappedQuestionIds: [] };
    }
    var gaps = Array.isArray(result.gaps) ? result.gaps : [];
    var ranked = Array.isArray(result.rankedProducts) ? result.rankedProducts : [];
    var warnings = Array.isArray(result.warnings) ? result.warnings.slice() : [];
    if (Array.isArray(opts.extraWarnings)) {
      for (var w = 0; w < opts.extraWarnings.length; w++) {
        if (typeof opts.extraWarnings[w] === "string" && opts.extraWarnings[w]) {
          warnings.push(opts.extraWarnings[w]);
        }
      }
    }

    clearHost(host);

    var wrap = makeEl(doc, "div", "nis2-redhat");
    mark(wrap, "root");

    var uploadHost = makeEl(doc, "div", "nis2-redhat-upload-host");
    mark(uploadHost, "upload-host");
    wrap.appendChild(uploadHost);
    try {
      renderUploadControls(uploadHost, {
        doc: doc,
        getBank: function () { return bank; },
        onUpload: opts.onUpload,
        onUseLive: opts.onUseLive,
        readFile: opts.readFile,
        FileReaderImpl: opts.FileReaderImpl,
        testFile: opts.testFile
      });
    } catch (errUpload) {
      // Upload controls are progressive enhancement; analysis below still renders.
    }

    wrap.appendChild(buildSourceSection(doc, {
      sourceName: sourceName,
      exportedAt: exportedAt,
      metadata: metadata,
      target: target,
      gapCount: gaps.length
    }));

    var answered = 0;
    try {
      answered = countAnswered(bank, responses);
    } catch (errCount) {
      answered = gaps.length > 0 ? gaps.length : 0;
    }
    if (answered === 0) {
      var empty = makeEl(doc, "p", "nis2-redhat-empty");
      mark(empty, "empty");
      setText(empty, "No answers yet. Answer questions in Tab 1, or upload a maturity report above to see the ranked reference stack.");
      wrap.appendChild(empty);
      var warnOnly = buildWarningsSection(doc, warnings);
      if (warnOnly) {
        wrap.appendChild(warnOnly);
      }
      host.appendChild(wrap);
      return { gaps: [], rankedProducts: [], target: target, sourceName: sourceName, exportedAt: exportedAt, warnings: warnings, answered: 0 };
    }

    wrap.appendChild(buildStackSection(doc, ranked));
    wrap.appendChild(buildGapsSection(doc, gaps, catalogue, bank));
    var warnSection = buildWarningsSection(doc, warnings);
    if (warnSection) {
      wrap.appendChild(warnSection);
    }

    host.appendChild(wrap);
    return { gaps: JSON.parse(JSON.stringify(gaps)), rankedProducts: JSON.parse(JSON.stringify(ranked)), target: target, sourceName: sourceName, exportedAt: exportedAt, warnings: warnings, answered: answered };
  }

  // Live update: re-renders from scratch (focus-safe: no canvas to preserve,
  // unlike the radar). Returns the new model or null.
  function refresh(host, bank, catalogue, responses, target, options) {
    if (!host) {
      return null;
    }
    var opts = isPlainObject(options) ? options : {};
    return render(host, {
      bank: bank !== undefined ? bank : null,
      catalogue: catalogue !== undefined ? catalogue : null,
      responses: responses !== undefined ? responses : {},
      target: target !== undefined ? target : opts.target,
      metadata: opts.metadata,
      exportedAt: opts.exportedAt,
      sourceName: opts.sourceName,
      doc: opts.doc,
      onUpload: opts.onUpload,
      onUseLive: opts.onUseLive,
      readFile: opts.readFile,
      FileReaderImpl: opts.FileReaderImpl,
      testFile: opts.testFile,
      extraWarnings: opts.extraWarnings
    });
  }


  NIS2.redhatMapper = {
    DEFAULT_TARGET: DEFAULT_TARGET,
    normalizeResponse: normalizeResponse,
    isApplicable: isApplicable,
    isAnswered: isAnswered,
    scoreOf: scoreOf,
    normalizeTarget: normalizeTarget,
    extractResponses: extractResponses,
    mappingById: mappingById,
    findGaps: findGaps,
    rankProducts: rankProducts,
    analyze: analyze,
    getBank: getBank,
    getCatalogue: getCatalogue,
    formatScore: formatScore,
    sourceText: sourceText,
    renderUploadControls: renderUploadControls,
    render: render,
    refresh: refresh
  };
})(typeof window !== "undefined" ? window : globalThis);

if (typeof module !== "undefined") {
  module.exports = (typeof window !== "undefined" ? window : globalThis).NIS2;
}
