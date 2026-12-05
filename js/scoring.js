/* scoring.js: pure scoring functions (NIS-020, SPEC 6, FR-S1 + FR-S2). */
/* Classic script (SPEC 2.5): exposes window.NIS2.scoring, no fetch, no ES modules. */
/* All functions are pure: no DOM, no storage, no network. */
(function (root) {
  "use strict";

  var NIS2 = root.NIS2 || (root.NIS2 = {});

  var DEFAULT_TARGET = 3.0;

  function mean(values) {
    if (!values || values.length === 0) {
      return null;
    }
    var sum = 0;
    for (var i = 0; i < values.length; i++) {
      sum += values[i];
    }
    return sum / values.length;
  }

  // Normalise a responses entry to { score, notes, na, naJustification }.
  // Accepts the export-contract shape plus a bare 0-4 integer for
  // convenience. Anything else is unanswered. N/A entries keep their score
  // so unchecking restores it; scoring must ignore the score while na is
  // true (FR-A6, SPEC 3.2). Mirrors assessmentUI.normalizeResponse so the
  // scorer stays dependency-free.
  function normalizeResponse(entry) {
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
    var notes = typeof entry.notes === "string" ? entry.notes : "";
    var na = entry.na === true;
    var naJustification = typeof entry.naJustification === "string" ? entry.naJustification : "";
    return { score: score, notes: notes, na: na, naJustification: naJustification };
  }

  // SPEC 6: applicable(q) = response exists AND not N/A.
  function isNotApplicable(entry) {
    return normalizeResponse(entry).na === true;
  }

  function isApplicable(entry) {
    return !isNotApplicable(entry);
  }

  // True when the entry contributes to scoring: applicable with a 0-4 score.
  function isAnswered(entry) {
    var norm = normalizeResponse(entry);
    return norm.na !== true && norm.score !== null && norm.score !== undefined;
  }

  // Numeric 0-4 score, or null when N/A, unanswered or invalid.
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

  // Domain weight defaults to 1.0 when missing or invalid (SPEC 3.1).
  function domainWeight(domain) {
    if (domain && typeof domain.weight === "number" && isFinite(domain.weight) && domain.weight > 0) {
      return domain.weight;
    }
    return 1.0;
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

  // SPEC 6 FR-S1: domain score is the mean of its answered, applicable
  // questions. Null when the domain has none.
  function domainScore(domain, responses) {
    if (!domain || !Array.isArray(domain.questions) || domain.questions.length === 0) {
      return null;
    }
    var resp = responsesOf(responses);
    var scores = [];
    for (var i = 0; i < domain.questions.length; i++) {
      var q = domain.questions[i] || {};
      if (!q.id) {
        continue;
      }
      var s = scoreOf(resp[q.id]);
      if (s !== null && s !== undefined) {
        scores.push(s);
      }
    }
    return mean(scores);
  }

  // { domainId: score|null } in bank order. Missing bank yields {}.
  function computeDomainScores(bank, responses) {
    var out = {};
    var domains = domainsOf(bank);
    var resp = responsesOf(responses);
    for (var i = 0; i < domains.length; i++) {
      var domain = domains[i] || {};
      if (!domain.id) {
        continue;
      }
      out[domain.id] = domainScore(domain, resp);
    }
    return out;
  }

  // SPEC 6: weighted mean of non-null domain scores. Null when none.
  function overallFromDomainScores(domainScores, bank) {
    var scores = domainScores && typeof domainScores === "object" ? domainScores : {};
    var domains = domainsOf(bank);
    // When no bank is given, weight every scored domain equally.
    if (domains.length === 0) {
      var vals = [];
      for (var key in scores) {
        if (Object.prototype.hasOwnProperty.call(scores, key)) {
          var v = scores[key];
          if (typeof v === "number" && isFinite(v)) {
            vals.push(v);
          }
        }
      }
      return mean(vals);
    }
    var weightedSum = 0;
    var weightSum = 0;
    for (var i = 0; i < domains.length; i++) {
      var domain = domains[i] || {};
      if (!domain.id) {
        continue;
      }
      var s = scores[domain.id];
      if (typeof s !== "number" || !isFinite(s)) {
        continue;
      }
      var w = domainWeight(domain);
      weightedSum += w * s;
      weightSum += w;
    }
    if (weightSum === 0) {
      return null;
    }
    return weightedSum / weightSum;
  }

  // Weighted overall directly from a bank + responses pair.
  function computeOverall(bank, responses) {
    return overallFromDomainScores(computeDomainScores(bank, responses), bank);
  }

  // SPEC 6 FR-S2: gap = max(0, target - score). Null when the score is
  // missing (unanswered or N/A) so unanswered questions never rank.
  function gapForScore(score, target) {
    if (typeof score !== "number" || !isFinite(score)) {
      return null;
    }
    var t = normalizeTarget(target, DEFAULT_TARGET);
    var gap = t - score;
    return gap > 0 ? gap : 0;
  }

  function questionGap(entry, target) {
    return gapForScore(scoreOf(entry), target);
  }

  function compareGaps(a, b) {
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

  // FR-S2: one row per answered, applicable question, sorted by gap
  // descending. Ties break by questionId for a stable order. Unanswered
  // and N/A questions are excluded (FR-A5/FR-A6).
  function computeGaps(bank, responses, target) {
    var out = [];
    var domains = domainsOf(bank);
    var resp = responsesOf(responses);
    var t = normalizeTarget(target, DEFAULT_TARGET);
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
          prompt: typeof q.prompt === "string" ? q.prompt : "",
          score: s,
          target: t,
          gap: gapForScore(s, t)
        });
      }
    }
    out.sort(compareGaps);
    return out;
  }

  // Convenience summary for Tab 2: scores plus the ranked gap list and
  // answer counts. Pure and never throws on malformed input.
  function summarize(bank, responses, target) {
    var domains = domainsOf(bank);
    var resp = responsesOf(responses);
    var t = normalizeTarget(target, DEFAULT_TARGET);
    var domainScores = computeDomainScores(bank, resp);
    var overall = overallFromDomainScores(domainScores, bank);
    var gaps = computeGaps(bank, resp, t);
    var total = 0;
    var answered = 0;
    var notApplicable = 0;
    for (var d = 0; d < domains.length; d++) {
      var questions = (domains[d] && Array.isArray(domains[d].questions)) ? domains[d].questions : [];
      for (var i = 0; i < questions.length; i++) {
        var q = questions[i] || {};
        if (!q.id) {
          continue;
        }
        total += 1;
        var entry = resp[q.id];
        var norm = normalizeResponse(entry);
        if (norm.na === true) {
          notApplicable += 1;
        } else if (norm.score !== null) {
          answered += 1;
        }
      }
    }
    return {
      domainScores: domainScores,
      overall: overall,
      gaps: gaps,
      target: t,
      total: total,
      answered: answered,
      notApplicable: notApplicable,
      unanswered: total - answered - notApplicable
    };
  }

  NIS2.scoring = {
    DEFAULT_TARGET: DEFAULT_TARGET,
    mean: mean,
    normalizeResponse: normalizeResponse,
    isNotApplicable: isNotApplicable,
    isApplicable: isApplicable,
    isAnswered: isAnswered,
    scoreOf: scoreOf,
    normalizeTarget: normalizeTarget,
    domainWeight: domainWeight,
    domainScore: domainScore,
    computeDomainScores: computeDomainScores,
    overallFromDomainScores: overallFromDomainScores,
    computeOverall: computeOverall,
    gapForScore: gapForScore,
    questionGap: questionGap,
    computeGaps: computeGaps,
    summarize: summarize
  };
})(typeof window !== "undefined" ? window : globalThis);

if (typeof module !== "undefined") {
  module.exports = (typeof window !== "undefined" ? window : globalThis).NIS2;
}
