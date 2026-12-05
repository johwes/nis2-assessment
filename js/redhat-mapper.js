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
    analyze: analyze
  };
})(typeof window !== "undefined" ? window : globalThis);

if (typeof module !== "undefined") {
  module.exports = (typeof window !== "undefined" ? window : globalThis).NIS2;
}
