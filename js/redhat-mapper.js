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

  // --- NIS-044 coverage summary + ecosystem/out-of-scope panels (FR-R5 + FR-R6) ---
  // Groups gaps by their mapping coverage. Pure and never throws: malformed
  // input yields empty groups. `redhat` holds redhat_core and
  // redhat_plus_ecosystem gaps (addressable by Red Hat, alone or with an
  // ecosystem partner). Anything without a known coverage lands in unmapped.
  function partitionGaps(gaps) {
    var empty = { redhat: [], ecosystemOnly: [], outOfScope: [], unmapped: [] };
    try {
      if (!Array.isArray(gaps)) {
        return empty;
      }
      var out = { redhat: [], ecosystemOnly: [], outOfScope: [], unmapped: [] };
      for (var i = 0; i < gaps.length; i++) {
        var gap = gaps[i];
        if (!gap || typeof gap !== "object") {
          continue;
        }
        var coverage = typeof gap.coverage === "string" ? gap.coverage : "unmapped";
        if (coverage === "redhat_core" || coverage === "redhat_plus_ecosystem") {
          out.redhat.push(gap);
        } else if (coverage === "ecosystem_only") {
          out.ecosystemOnly.push(gap);
        } else if (coverage === "out_of_scope") {
          out.outOfScope.push(gap);
        } else {
          out.unmapped.push(gap);
        }
      }
      return out;
    } catch (err) {
      return empty;
    }
  }

  // Counts per coverage for FR-R6. Pure and never throws.
  function summarizeCoverage(gaps) {
    var summary = {
      total: 0,
      redhatAddressable: 0,
      redhatCore: 0,
      redhatPlusEcosystem: 0,
      ecosystemOnly: 0,
      outOfScope: 0,
      unmapped: 0
    };
    try {
      if (!Array.isArray(gaps)) {
        return summary;
      }
      var parts = partitionGaps(gaps);
      var redhatCore = 0;
      var redhatPlus = 0;
      for (var i = 0; i < parts.redhat.length; i++) {
        if (parts.redhat[i] && parts.redhat[i].coverage === "redhat_plus_ecosystem") {
          redhatPlus += 1;
        } else {
          redhatCore += 1;
        }
      }
      summary.total = parts.redhat.length + parts.ecosystemOnly.length +
        parts.outOfScope.length + parts.unmapped.length;
      summary.redhatAddressable = parts.redhat.length;
      summary.redhatCore = redhatCore;
      summary.redhatPlusEcosystem = redhatPlus;
      summary.ecosystemOnly = parts.ecosystemOnly.length;
      summary.outOfScope = parts.outOfScope.length;
      summary.unmapped = parts.unmapped.length;
      return summary;
    } catch (err) {
      return summary;
    }
  }

  // One-line FR-R6 summary. Never throws; always names the addressable
  // count so reports can quote it. Carriers assign via textContent.
  function coverageSummaryText(summary) {
    try {
      var s = summary && typeof summary === "object" ? summary : null;
      var total = s && typeof s.total === "number" && isFinite(s.total) ? s.total : 0;
      var addressable = s && typeof s.redhatAddressable === "number" && isFinite(s.redhatAddressable)
        ? s.redhatAddressable : 0;
      var ecosystem = s && typeof s.ecosystemOnly === "number" && isFinite(s.ecosystemOnly)
        ? s.ecosystemOnly : 0;
      var outOfScope = s && typeof s.outOfScope === "number" && isFinite(s.outOfScope)
        ? s.outOfScope : 0;
      var line = String(addressable) + " of " + String(total) + " gaps addressable by Red Hat.";
      var rest = [];
      if (ecosystem > 0) {
        rest.push(String(ecosystem) + (ecosystem === 1 ? " gap needs" : " gaps need") + " partner or third-party tooling");
      }
      if (outOfScope > 0) {
        rest.push(String(outOfScope) + (outOfScope === 1 ? " gap is" : " gaps are") + " governance/physical (no product claim)");
      }
      if (rest.length > 0) {
        line += " " + rest.join("; ") + ".";
      }
      return line;
    } catch (err) {
      return "0 of 0 gaps addressable by Red Hat.";
    }
  }

  // --- NIS-046 verification badges + lifecycle labels (P1) ---
  // Every mapping and solution carries status "proposed" | "verified".
  // Unverified means proposed: still shown, but labelled. A filter can
  // hide unverified entries so reviewers see verified-only claims.
  // All helpers are pure and never throw.
  function verificationStatusOf(value) {
    try {
      var text = typeof value === "string" ? value.toLowerCase() : "";
      if (text === "verified") {
        return "verified";
      }
    } catch (err) {
      // Fall through to proposed.
    }
    return "proposed";
  }

  function isVerifiedStatus(value) {
    return verificationStatusOf(value) === "verified";
  }

  // Badge text for the mapping/solution review state (SPEC OQ-9).
  function statusBadgeText(status) {
    return isVerifiedStatus(status) ? "Verified" : "Proposed";
  }

  // Human-readable lifecycle label for GA / preview / emerging (schema).
  // Unknown or missing values render as an em dash (mirrors formatScore).
  function lifecycleBadgeText(lifecycle) {
    try {
      var text = typeof lifecycle === "string" ? lifecycle.toLowerCase() : "";
      if (text === "ga") {
        return "GA";
      }
      if (text === "preview") {
        return "Preview";
      }
      if (text === "emerging") {
        return "Emerging";
      }
    } catch (err) {
      // Fall through to the placeholder below.
    }
    return "\u2014";
  }

  // Filter helpers: when hideUnverified is false the input is returned
  // as a shallow copy; when true only verified entries are kept.
  function filterGapsByVerification(gaps, hideUnverified) {
    try {
      if (!Array.isArray(gaps)) {
        return [];
      }
      if (hideUnverified !== true) {
        return gaps.slice();
      }
      var out = [];
      for (var i = 0; i < gaps.length; i++) {
        var gap = gaps[i];
        var status = gap && typeof gap === "object" ? gap.status : "proposed";
        if (isVerifiedStatus(status)) {
          out.push(gap);
        }
      }
      return out;
    } catch (err) {
      return [];
    }
  }

  function filterProductsByVerification(ranked, hideUnverified) {
    try {
      if (!Array.isArray(ranked)) {
        return [];
      }
      if (hideUnverified !== true) {
        return ranked.slice();
      }
      var out = [];
      for (var i = 0; i < ranked.length; i++) {
        var entry = ranked[i];
        var status = entry && typeof entry === "object" ? entry.status : "proposed";
        if (isVerifiedStatus(status)) {
          out.push(entry);
        }
      }
      return out;
    } catch (err) {
      return [];
    }
  }

  // --- NIS-045 catalogue/assessment compatibility check (P1) ---
  // A warning is shown for a catalogue/bank version mismatch and for
  // unmapped questions (SPEC 3.3). Pure and never throws: missing or
  // malformed versions yield a "could not be verified" warning rather than
  // an exception, so Tab 3 stays standalone and usable from file://.
  var SEMVER_RE = /^[0-9]+\.[0-9]+\.[0-9]+$/;
  var COMPAT_RANGE_RE = /^[0-9]+\.(x|X|\*|[0-9]+)(\.([0-9]+|x|X|\*))?$/;

  function parseSemverStrict(version) {
    if (typeof version !== "string") {
      return null;
    }
    var text = version.replace(/^\s+|\s+$/g, "");
    var m = /^(\d+)\.(\d+)\.(\d+)$/.exec(text);
    if (!m) {
      return null;
    }
    return { major: Number(m[1]), minor: Number(m[2]), patch: Number(m[3]) };
  }

  function isWildcardPart(part) {
    return part === "x" || part === "X" || part === "*";
  }

  // True when bankVersion (semver "X.Y.Z") is covered by compatibleRange
  // ("1.x", "1.2", "1.2.0", "1.2.x"). A missing third range part means any
  // patch; an "x" part matches anything in that position and beyond.
  // Anything unparsable returns false so the caller warns. Never throws.
  function isCompatibleAssessment(bankVersion, compatibleRange) {
    try {
      if (typeof bankVersion !== "string" || typeof compatibleRange !== "string") {
        return false;
      }
      var bankText = bankVersion.replace(/^\s+|\s+$/g, "");
      var rangeText = compatibleRange.replace(/^\s+|\s+$/g, "");
      if (!SEMVER_RE.test(bankText) || !COMPAT_RANGE_RE.test(rangeText)) {
        return false;
      }
      var bankParts = bankText.split(".");
      var rangeParts = rangeText.split(".");
      // A two-part range ("1.x", "1.2") covers any patch.
      while (rangeParts.length < 3) {
        rangeParts.push("x");
      }
      for (var i = 0; i < 3; i++) {
        var rangePart = rangeParts[i];
        if (isWildcardPart(rangePart)) {
          return true;
        }
        if (String(Number(rangePart)) !== String(Number(bankParts[i])) ||
            Number(rangePart) !== Number(bankParts[i])) {
          return false;
        }
      }
      return true;
    } catch (err) {
      return false;
    }
  }

  function bankQuestionIds(bank) {
    var out = [];
    var domains = domainsOf(bank);
    for (var d = 0; d < domains.length; d++) {
      var questions = (domains[d] && Array.isArray(domains[d].questions)) ? domains[d].questions : [];
      for (var q = 0; q < questions.length; q++) {
        var qid = questions[q] && questions[q].id ? String(questions[q].id) : "";
        if (qid && out.indexOf(qid) === -1) {
          out.push(qid);
        }
      }
    }
    return out;
  }

  // Full compatibility report for Tab 3. Returns { bankVersion,
  // compatibleRange, catalogVersion, compatible, unmappedQuestionIds,
  // orphanMappingIds, warnings }. `compatible` is true only when both
  // versions are present, well-formed and the bank version falls inside the
  // catalogue range AND every bank question has a mapping AND no mapping
  // points at an unknown bank question. Pure and never throws.
  function checkCatalogueCompatibility(bank, catalogue) {
    var result = {
      bankVersion: null,
      compatibleRange: null,
      catalogVersion: null,
      compatible: true,
      unmappedQuestionIds: [],
      orphanMappingIds: [],
      warnings: []
    };
    try {
      var bankVersion = bank && typeof bank.schemaVersion === "string"
        ? bank.schemaVersion.replace(/^\s+|\s+$/g, "") : null;
      var range = catalogue && typeof catalogue.compatibleAssessmentSchema === "string"
        ? catalogue.compatibleAssessmentSchema.replace(/^\s+|\s+$/g, "") : null;
      var catalogVersion = catalogue && typeof catalogue.catalogVersion === "string"
        ? catalogue.catalogVersion.replace(/^\s+|\s+$/g, "") : null;
      result.bankVersion = bankVersion && bankVersion ? bankVersion : null;
      result.compatibleRange = range && range ? range : null;
      result.catalogVersion = catalogVersion && catalogVersion ? catalogVersion : null;

      var ids = bankQuestionIds(bank);
      var byMapping = mappingById(catalogue);
      var unmapped = [];
      for (var u = 0; u < ids.length; u++) {
        if (!Object.prototype.hasOwnProperty.call(byMapping, ids[u])) {
          unmapped.push(ids[u]);
        }
      }
      result.unmappedQuestionIds = unmapped;

      var known = {};
      for (var k = 0; k < ids.length; k++) {
        known[ids[k]] = true;
      }
      var orphans = [];
      var mappings = mappingsOf(catalogue);
      for (var m = 0; m < mappings.length; m++) {
        var mapping = mappings[m];
        if (!isPlainObject(mapping) || typeof mapping.questionId !== "string" || !mapping.questionId) {
          continue;
        }
        var qid = String(mapping.questionId);
        if (!Object.prototype.hasOwnProperty.call(known, qid) && orphans.indexOf(qid) === -1) {
          // Only flag orphans when the bank actually lists questions; a
          // missing/empty bank cannot judge the catalogue.
          if (ids.length > 0) {
            orphans.push(qid);
          }
        }
      }
      result.orphanMappingIds = orphans;

      var warnings = [];
      var bankOk = typeof result.bankVersion === "string" && SEMVER_RE.test(result.bankVersion);
      var rangeOk = typeof result.compatibleRange === "string" && COMPAT_RANGE_RE.test(result.compatibleRange);
      var versionCompatible = false;
      if (!bankOk) {
        warnings.push("Assessment bank version is missing or invalid; catalogue compatibility could not be verified. " +
          "Mappings may be incomplete; check that the bank carries a semver schemaVersion.");
      } else if (!rangeOk) {
        warnings.push("Catalogue compatibility range is missing or invalid; compatibility with assessment bank version \"" +
          String(result.bankVersion) + "\" could not be verified. Mappings may be incomplete.");
      } else if (!isCompatibleAssessment(result.bankVersion, result.compatibleRange)) {
        var catalogSuffix = result.catalogVersion ? " (catalogue version \"" + String(result.catalogVersion) + "\")" : "";
        warnings.push("Catalogue compatibility warning: assessment bank version \"" + String(result.bankVersion) +
          "\" is not covered by catalogue compatibility range \"" + String(result.compatibleRange) + "\"" +
          catalogSuffix + ". Mappings may be incomplete; update the catalogue or the assessment bank so the versions align.");
      } else {
        versionCompatible = true;
      }
      if (unmapped.length > 0) {
        var shown = unmapped.slice(0, 10).join(", ");
        var more = unmapped.length > 10 ? " (+" + String(unmapped.length - 10) + " more)" : "";
        warnings.push(String(unmapped.length) + " question(s) have no mapping and were treated as unmapped: " +
          shown + more + ".");
      }
      if (orphans.length > 0) {
        var oshown = orphans.slice(0, 10).join(", ");
        var omore = orphans.length > 10 ? " (+" + String(orphans.length - 10) + " more)" : "";
        warnings.push(String(orphans.length) + " mapped question(s) are not in the assessment bank and were ignored: " +
          oshown + omore + ".");
      }
      result.compatible = versionCompatible && unmapped.length === 0 && orphans.length === 0;
      result.warnings = warnings;
      return result;
    } catch (err) {
      return result;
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
      coverage: summarizeCoverage([]),
      warnings: [],
      unmappedQuestionIds: [],
      compatibility: null
    };
    try {
      var t = normalizeTarget(target, DEFAULT_TARGET);
      empty.target = t;
      var gaps = findGaps(bank, catalogue, responsesInput, t);
      var ranked = rankProducts(gaps, catalogue);
      var warnings = [];
      var unmapped = [];
      // NIS-045: version mismatch + unmapped/orphan warnings come from the
      // single compatibility helper so runtime, UI and tests share one rule.
      var compatibility = null;
      try {
        compatibility = checkCatalogueCompatibility(bank, catalogue);
      } catch (errCompat) {
        compatibility = null;
      }
      if (compatibility && Array.isArray(compatibility.warnings)) {
        for (var c = 0; c < compatibility.warnings.length; c++) {
          if (typeof compatibility.warnings[c] === "string" && compatibility.warnings[c]) {
            warnings.push(compatibility.warnings[c]);
          }
        }
      }
      if (compatibility && Array.isArray(compatibility.unmappedQuestionIds)) {
        unmapped = compatibility.unmappedQuestionIds.slice();
      }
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
      return {
        gaps: gaps,
        rankedProducts: ranked,
        target: t,
        totalGaps: gaps.length,
        coverage: summarizeCoverage(gaps),
        warnings: warnings,
        unmappedQuestionIds: unmapped,
        compatibility: compatibility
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

  // --- NIS-046 badges + verification filter (P1) ---
  // Visible "Proposed / Verified" badges and lifecycle ("GA / Preview /
  // Emerging") labels. All text via textContent (NFR-6); badges are plain
  // <span> elements so they work from file:// with no network.
  function buildBadge(doc, text, modifier) {
    var span = makeEl(doc, "span", "nis2-badge" + (modifier ? " " + modifier : ""));
    setText(span, text);
    return span;
  }

  function statusBadgeClass(status) {
    return isVerifiedStatus(status) ? "nis2-badge--verified" : "nis2-badge--proposed";
  }

  function lifecycleBadgeClass(lifecycle) {
    try {
      var text = typeof lifecycle === "string" ? lifecycle.toLowerCase() : "";
      if (text === "ga") {
        return "nis2-badge--lifecycle-ga";
      }
      if (text === "preview") {
        return "nis2-badge--lifecycle-preview";
      }
      if (text === "emerging") {
        return "nis2-badge--lifecycle-emerging";
      }
    } catch (err) {
      // Fall through to the generic class.
    }
    return "nis2-badge--lifecycle-unknown";
  }

  function buildBadgeRow(doc, status, lifecycle) {
    var row = makeEl(doc, "p", "nis2-badges");
    mark(row, "badges");
    row.appendChild(buildBadge(doc, statusBadgeText(status), statusBadgeClass(status)));
    if (typeof lifecycle === "string" && lifecycle) {
      row.appendChild(buildBadge(doc, lifecycleBadgeText(lifecycle), lifecycleBadgeClass(lifecycle)));
    } else if (lifecycle !== null && lifecycle !== undefined && lifecycle !== "") {
      row.appendChild(buildBadge(doc, lifecycleBadgeText(lifecycle), lifecycleBadgeClass(lifecycle)));
    }
    return row;
  }

  // Checkbox filter: "Hide unverified (proposed) mappings". Rendered once
  // per Tab 3 view; onChange(checked) re-renders with the new flag.
  // Never throws outward; keyboard-operable native checkbox (NFR-3).
  function buildVerificationFilter(doc, hideUnverified, onChange) {
    var wrap = makeEl(doc, "div", "nis2-redhat-filter");
    mark(wrap, "verification-filter");
    var label = doc.createElement("label");
    label.setAttribute("class", "nis2-redhat-filter-label");
    label.setAttribute("for", "nis2-redhat-hide-unverified");
    var box = doc.createElement("input");
    box.setAttribute("type", "checkbox");
    box.setAttribute("id", "nis2-redhat-hide-unverified");
    box.setAttribute("name", "nis2-redhat-hide-unverified");
    try {
      box.checked = hideUnverified === true;
    } catch (errChecked) {
      // Ignore when unsupported.
    }
    if (typeof box.addEventListener === "function" && typeof onChange === "function") {
      box.addEventListener("change", function () {
        var checked = false;
        try {
          checked = !!box.checked;
        } catch (errRead) {
          checked = false;
        }
        try {
          onChange(checked);
        } catch (errCb) {
          // Never throw from UI events.
        }
      });
    }
    label.appendChild(box);
    var span = doc.createElement("span");
    setText(span, "Hide unverified (proposed) mappings");
    label.appendChild(span);
    wrap.appendChild(label);
    var hint = makeEl(doc, "p", "nis2-redhat-hint");
    setText(hint, "Unverified mappings are labelled Proposed until a Red Hat owner signs them off. Tick the box to show verified mappings only.");
    wrap.appendChild(hint);
    return { element: wrap, checkbox: box };
  }

  // --- NIS-091 mandatory scope + mergeStrategy banner (prototype spec 7) --
  // Shown on screen and in print/PDF above the Tab 3 analysis so a
  // team-scoped playbook is never mistaken for a full assessment.
  // Pure, never throws, textContent only at the call site.
  var SCOPE_BANNER_ATTR = "data-scope-banner";

  function buildScopeBanner(doc, text) {
    if (!doc || typeof doc.createElement !== "function") {
      return null;
    }
    var banner = makeEl(doc, "p", "nis2-scope-banner");
    try {
      banner.setAttribute(SCOPE_BANNER_ATTR, "true");
    } catch (err) {
      // Marker is best-effort only.
    }
    setText(banner, text == null ? "" : String(text));
    return banner;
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
        li.appendChild(buildBadgeRow(doc, entry.status, entry.lifecycle));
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
        li.appendChild(buildBadgeRow(doc, gap.status, null));
        if (gap.confidence) {
          var confEl = makeEl(doc, "p", "nis2-redhat-meta");
          setText(confEl, "Mapping confidence: " + String(gap.confidence));
          li.appendChild(confEl);
        }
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
              card.appendChild(buildBadgeRow(doc, detail.status, detail.lifecycle));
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

  // --- NIS-044 UI: coverage summary + ecosystem/out-of-scope panels (FR-R5 + FR-R6) ---
  // All builders only touch `doc`/`host`, use textContent, and never throw
  // outward: Tab 3 must stay standalone and never leak into Tabs 1-2 (FR-R8).

  function buildCoverageSection(doc, gaps) {
    var section = makeEl(doc, "section", "nis2-redhat-coverage");
    mark(section, "coverage");
    var heading = makeEl(doc, "h3", "nis2-redhat-heading");
    setText(heading, "Mapping coverage");
    section.appendChild(heading);
    var summary = summarizeCoverage(gaps);
    var line = makeEl(doc, "p", "nis2-redhat-coverage-summary");
    setText(line, coverageSummaryText(summary));
    section.appendChild(line);
    var detail = makeEl(doc, "p", "nis2-redhat-coverage-detail");
    var unmappedSuffix = summary.unmapped > 0 ? " · Unmapped: " + String(summary.unmapped) : "";
    setText(detail, "Red Hat core: " + String(summary.redhatCore) +
      " · With ecosystem: " + String(summary.redhatPlusEcosystem) +
      " · Partner-only: " + String(summary.ecosystemOnly) +
      " · Governance/physical: " + String(summary.outOfScope) + unmappedSuffix);
    section.appendChild(detail);
    var honesty = makeEl(doc, "p", "nis2-redhat-hint");
    setText(honesty, "Red Hat relevance is partial by design: many controls are governance, people or physical and no product closes those gaps.");
    section.appendChild(honesty);
    return section;
  }

  function buildCategoryPanel(doc, gaps, bank, kind) {
    var isEcosystem = kind === "ecosystem";
    var section = makeEl(doc, "section", isEcosystem ? "nis2-redhat-ecosystem" : "nis2-redhat-outofscope");
    mark(section, isEcosystem ? "ecosystem" : "out-of-scope");
    var heading = makeEl(doc, "h3", "nis2-redhat-heading");
    setText(heading, isEcosystem ? "Ecosystem and partner tooling" : "Governance and physical gaps");
    section.appendChild(heading);
    var hint = makeEl(doc, "p", "nis2-redhat-hint");
    setText(hint, isEcosystem
      ? "These gaps need partner or third-party tooling (ecosystem_only). Red Hat can help alongside them but does not close them alone."
      : "These gaps are governance, people or physical (out_of_scope): no product claim. They need process, people and premises work.");
    section.appendChild(hint);
    var wanted = isEcosystem ? "ecosystem_only" : "out_of_scope";
    var listed = [];
    if (Array.isArray(gaps)) {
      for (var i = 0; i < gaps.length; i++) {
        if (gaps[i] && gaps[i].coverage === wanted) {
          listed.push(gaps[i]);
        }
      }
    }
    if (listed.length === 0) {
      var empty = makeEl(doc, "p", "nis2-redhat-empty");
      setText(empty, isEcosystem
        ? "No ecosystem-only gaps in this report."
        : "No governance/physical gaps in this report.");
      section.appendChild(empty);
      return section;
    }
    var lookup = null;
    try {
      lookup = questionLookup(bank);
    } catch (errLookup) {
      lookup = {};
    }
    var list = doc.createElement("ol");
    list.setAttribute("class", isEcosystem ? "nis2-redhat-eco-list" : "nis2-redhat-oos-list");
    for (var l = 0; l < listed.length; l++) {
      (function (gap) {
        var li = doc.createElement("li");
        li.setAttribute("class", isEcosystem ? "nis2-redhat-eco-item" : "nis2-redhat-oos-item");
        li.setAttribute("data-gap", gap.questionId || "");
        var rank = makeEl(doc, "p", "nis2-redhat-gap-rank");
        setText(rank, "Gap " + formatScore(gap.gap) +
          " \u2014 score " + formatScore(gap.score) + ", target " + formatScore(gap.target));
        li.appendChild(rank);
        var prompt = makeEl(doc, "p", "nis2-redhat-gap-prompt");
        setText(prompt, gap.prompt || gap.questionId || "");
        li.appendChild(prompt);
        var entry = (lookup && gap.questionId && lookup[gap.questionId]) || {};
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
        metaParts.push(gap.questionId || "");
        var meta = makeEl(doc, "p", "nis2-redhat-meta");
        setText(meta, metaParts.join(" \u00B7 "));
        li.appendChild(meta);
        if (gap.howItHelps) {
          var help = makeEl(doc, "p", "nis2-redhat-how");
          setText(help, gap.howItHelps);
          li.appendChild(help);
        }
        if (!isEcosystem) {
          var noClaim = makeEl(doc, "p", "nis2-redhat-nomap");
          setText(noClaim, "No product claim: governance/physical responsibility.");
          li.appendChild(noClaim);
        }
        list.appendChild(li);
      })(listed[l]);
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
  //   testFile, extraWarnings, hideUnverified, onFilterChange }.
  // NIS-046: hideUnverified hides proposed (unverified) mappings; onFilterChange
  // receives the new checkbox state. Returns { gaps, rankedProducts, ... } or null.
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
    var hideUnverified = opts.hideUnverified === true;

    function rerenderWithFilter(checked) {
      var next = {};
      for (var key in opts) {
        if (Object.prototype.hasOwnProperty.call(opts, key)) {
          next[key] = opts[key];
        }
      }
      next.hideUnverified = checked === true;
      if (typeof opts.onFilterChange === "function") {
        try {
          opts.onFilterChange(checked === true);
        } catch (errFilter) {
          // Never throw from UI events.
        }
      }
      return render(host, next);
    }

    var result = null;
    try {
      result = analyze(bank, catalogue, responses, target);
    } catch (err) {
      result = { gaps: [], rankedProducts: [], target: target, totalGaps: 0, coverage: summarizeCoverage([]), warnings: [], unmappedQuestionIds: [] };
    }
    var allGaps = Array.isArray(result.gaps) ? result.gaps : [];
    // NIS-046: filter before ranking so counts stay consistent with the view.
    var gaps = filterGapsByVerification(allGaps, hideUnverified);
    var ranked = filterProductsByVerification(rankProducts(gaps, catalogue), hideUnverified);
    var coverage = summarizeCoverage(gaps);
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
      return { gaps: [], rankedProducts: [], target: target, sourceName: sourceName, exportedAt: exportedAt, warnings: warnings, coverage: summarizeCoverage([]), answered: 0, hideUnverified: hideUnverified };
    }

    var filterControls = buildVerificationFilter(doc, hideUnverified, rerenderWithFilter);
    wrap.appendChild(filterControls.element);
    if (hideUnverified === true) {
      var filterNote = makeEl(doc, "p", "nis2-redhat-hint");
      setText(filterNote, "Showing verified mappings only (" + String(gaps.length) + " of " + String(allGaps.length) + " gaps). Untick the box to show proposed mappings.");
      wrap.appendChild(filterNote);
    }

    // NIS-091: mandatory scope + mergeStrategy banner (screen + print/PDF).
    if (typeof opts.scopeText === "string" && opts.scopeText) {
      var scopeBanner = buildScopeBanner(doc, opts.scopeText);
      if (scopeBanner) {
        wrap.appendChild(scopeBanner);
      }
    }

    wrap.appendChild(buildCoverageSection(doc, gaps));
    wrap.appendChild(buildStackSection(doc, ranked));
    wrap.appendChild(buildGapsSection(doc, gaps, catalogue, bank));
    // FR-R5: ecosystem and governance panels are always rendered when answers
    // exist, even when their category is empty (never hidden).
    wrap.appendChild(buildCategoryPanel(doc, gaps, bank, "ecosystem"));
    wrap.appendChild(buildCategoryPanel(doc, gaps, bank, "out_of_scope"));
    var warnSection = buildWarningsSection(doc, warnings);
    if (warnSection) {
      wrap.appendChild(warnSection);
    }
    // NIS-050 FR-R7: playbook download for the current view. The closure
    // rebuilds the Markdown on click so the file always matches the filter
    // state and the live/uploaded answers. Only touches `wrap` (FR-R8).
    try {
      var playbookHost = makeEl(doc, "div", "nis2-playbook-host");
      mark(playbookHost, "playbook-host");
      wrap.appendChild(playbookHost);
      var playbookHeading = makeEl(doc, "h3", "nis2-redhat-heading");
      setText(playbookHeading, "Gap-to-Solution Playbook");
      playbookHost.appendChild(playbookHeading);
      var playbookHint = makeEl(doc, "p", "nis2-redhat-hint");
      setText(playbookHint, "Markdown export of this analysis: weak domains, ranked capabilities, shared-responsibility boundaries and a customer-confirmation note.");
      playbookHost.appendChild(playbookHint);
      renderPlaybookControls(playbookHost, {
        doc: doc,
        bank: bank,
        catalogue: catalogue,
        responses: responses,
        target: target,
        metadata: metadata,
        dateValue: exportedAt,
        getMarkdown: function () {
          var markdown = "";
          try {
            markdown = buildPlaybookMarkdown(bank, catalogue, responses, {
              metadata: metadata,
              target: target,
              sourceName: sourceName,
              exportedAt: exportedAt,
              extraWarnings: warnings,
              hideUnverified: hideUnverified,
              scopeText: (typeof opts.scopeText === "string" ? opts.scopeText : null),
              mergeStrategy: (typeof opts.mergeStrategy === "string" ? opts.mergeStrategy : null)
            });
          } catch (errPlaybook) {
            markdown = "";
          }
          var filename = "";
          try {
            filename = playbookFilename(metadata, exportedAt);
          } catch (errName) {
            filename = "";
          }
          return { markdown: markdown, filename: filename };
        }
      });
    } catch (errPlaybookHost) {
      // Playbook controls are progressive enhancement; analysis above still renders.
    }

    host.appendChild(wrap);
    return { gaps: JSON.parse(JSON.stringify(gaps)), rankedProducts: JSON.parse(JSON.stringify(ranked)), target: target, sourceName: sourceName, exportedAt: exportedAt, warnings: warnings, coverage: JSON.parse(JSON.stringify(coverage)), answered: answered, hideUnverified: hideUnverified };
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
      extraWarnings: opts.extraWarnings,
      hideUnverified: opts.hideUnverified,
      onFilterChange: opts.onFilterChange,
      scopeText: opts.scopeText,
      mergeStrategy: opts.mergeStrategy
    });
  }


  // --- NIS-050 Gap-to-Solution Playbook (Markdown, FR-R7) ---
  // Pure Markdown export of the Tab 3 analysis: weak domains, ranked mapped
  // capabilities, shared-responsibility boundaries and a customer-confirmation
  // note. Classic script, no network, never throws. Callers download the
  // returned string via the Blob API (works from file://, SPEC 2.5) and must
  // insert any preview via textContent only (NFR-6).

  var PLAYBOOK_PREFIX = "nis2-playbook";
  var PLAYBOOK_ORG_FALLBACK = "Unnamed organisation";

  function playbookOneLine(text) {
    return String(text == null ? "" : text).replace(/\s+/g, " ").replace(/^\s+|\s+$/g, "");
  }

  // Escape a table cell: collapse whitespace, escape pipes and backticks so
  // prompts and capability names cannot break the Markdown table.
  function playbookCell(text) {
    var flat = playbookOneLine(text);
    flat = flat.replace(/\\/g, "\\\\").replace(/\|/g, "\\|").replace(/`/g, "'");
    return flat;
  }

  function playbookInline(text) {
    var flat = playbookOneLine(text);
    return flat.replace(/\\/g, "\\\\").replace(/`/g, "'");
  }

  function playbookSlugifyOrganization(name) {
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

  function playbookDatePart(value) {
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
      return new Date().toISOString().slice(0, 10);
    }
  }

  // Filename contract (FR-R7, mirrors FR-I1): nis2-playbook-<org>-<date>.md.
  function playbookFilename(metadata, dateValue) {
    var org = "";
    if (metadata && typeof metadata.organization === "string") {
      org = metadata.organization;
    }
    if (!org.replace(/^\s+|\s+$/g, "")) {
      org = PLAYBOOK_ORG_FALLBACK;
    }
    return PLAYBOOK_PREFIX + "-" + playbookSlugifyOrganization(org) + "-" + playbookDatePart(dateValue) + ".md";
  }

  // ENISA attribution for the playbook (SPEC 7b). Prefers the shared strings
  // module so the README, footer and reports never drift; falls back to a
  // verbatim copy so the playbook always carries attribution even when
  // strings.js loads in a different order.
  function playbookAttributionText() {
    try {
      if (NIS2.strings && typeof NIS2.strings.reportAttribution === "function") {
        var text = NIS2.strings.reportAttribution();
        if (typeof text === "string" && text.replace(/^\s+|\s+$/g, "")) {
          return text;
        }
      }
    } catch (err) {
      // Fall through to the verbatim copy below.
    }
    return "Requirement, guidance and evidence text is adapted from ENISA, " +
      "Technical Implementation Guidance on Commission Implementing Regulation " +
      "(EU) 2024/2690, version 1.0, June 2025 \u00A9 European Union Agency for " +
      "Cybersecurity (ENISA), 2025, licensed under CC BY 4.0 " +
      "(https://creativecommons.org/licenses/by/4.0/). " +
      "Text has been shortened and reformatted. ENISA does not endorse this tool." +
      "\n\n" + playbookApplicabilityText() +
      "\n\nIndicative self-assessment only. National law and authority take precedence." +
      "\n\nThis is an independent, community tool. " +
      "It is not an official Red Hat product and is not endorsed by Red Hat or ENISA. " +
      "Product names are trademarks of their respective owners.";
  }

  // NIS-062: applicability statement (SPEC 1.3a). Prefers the shared strings
  // module so the footer and the reports never drift; verbatim fallback keeps
  // playbooks compliant when strings.js loads separately.
  function playbookApplicabilityText() {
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

  function playbookMean(values) {
    if (!values || values.length === 0) {
      return null;
    }
    var sum = 0;
    for (var i = 0; i < values.length; i++) {
      sum += values[i];
    }
    return sum / values.length;
  }

  function playbookDomainScoreOf(domain, responses) {
    try {
      if (NIS2.scoring && typeof NIS2.scoring.domainScore === "function") {
        return NIS2.scoring.domainScore(domain, responses);
      }
    } catch (err) {
      // Fall through to the local mean below.
    }
    if (!domain || !Array.isArray(domain.questions) || domain.questions.length === 0) {
      return null;
    }
    var resp = isPlainObject(responses) ? responses : {};
    var scores = [];
    for (var i = 0; i < domain.questions.length; i++) {
      var q = domain.questions[i] || {};
      if (!q.id) {
        continue;
      }
      var s = scoreOf(resp[q.id]);
      if (typeof s === "number" && isFinite(s)) {
        scores.push(s);
      }
    }
    return playbookMean(scores);
  }

  // Weak domains, weakest first (FR-R7): every scored domain sorted by gap
  // descending, then score ascending, then domainId for a stable order.
  // Unscored domains sort last. Pure and never throws.
  function buildWeakDomainRows(bank, responses, target) {
    var out = [];
    try {
      var domains = domainsOf(bank);
      var resp = isPlainObject(responses) ? responses : extractResponses(responses);
      var t = normalizeTarget(target, DEFAULT_TARGET);
      for (var i = 0; i < domains.length; i++) {
        var domain = domains[i] || {};
        var questions = Array.isArray(domain.questions) ? domain.questions : [];
        var answered = 0;
        for (var j = 0; j < questions.length; j++) {
          if (questions[j] && questions[j].id && isAnswered(resp[questions[j].id])) {
            answered += 1;
          }
        }
        var score = playbookDomainScoreOf(domain, resp);
        var gap = (typeof score === "number" && isFinite(score))
          ? Math.max(0, t - score) : null;
        out.push({
          domainId: typeof domain.id === "string" ? domain.id : "",
          label: domainLabel(domain, ""),
          score: score,
          target: t,
          gap: gap,
          answered: answered,
          total: questions.length
        });
      }
      out.sort(function (a, b) {
        var ag = typeof a.gap === "number" ? a.gap : -1;
        var bg = typeof b.gap === "number" ? b.gap : -1;
        if (bg !== ag) {
          return bg - ag;
        }
        var as = typeof a.score === "number" ? a.score : 99;
        var bs = typeof b.score === "number" ? b.score : 99;
        if (as !== bs) {
          return as - bs;
        }
        if (a.domainId < b.domainId) {
          return -1;
        }
        if (a.domainId > b.domainId) {
          return 1;
        }
        return 0;
      });
      return out;
    } catch (err) {
      return out;
    }
  }

  function playbookGeneratedAt(options) {
    var opts = isPlainObject(options) ? options : {};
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

  // Pure Markdown builder (FR-R7). Inputs mirror render(): bank, catalogue,
  // responses (bare map or export wrapper; `computed` is ignored), plus
  // options { metadata, target, sourceName, exportedAt, now, extraWarnings,
  // hideUnverified }. Never throws: malformed input yields a short playbook
  // that still carries the attribution and confirmation note.
  function buildPlaybookMarkdown(bank, catalogue, responsesInput, options) {
    var opts = isPlainObject(options) ? options : {};
    try {
      var metadata = isPlainObject(opts.metadata) ? opts.metadata : {};
      var org = typeof metadata.organization === "string" && metadata.organization ? metadata.organization : PLAYBOOK_ORG_FALLBACK;
      var classification = metadata.entityClassification === "important" || metadata.entityClassification === "essential"
        ? metadata.entityClassification : "";
      var target = normalizeTarget(opts.target, DEFAULT_TARGET);
      if ((opts.target === undefined || opts.target === null || opts.target === "") &&
          typeof metadata.targetBaseline === "number" && isFinite(metadata.targetBaseline)) {
        target = normalizeTarget(metadata.targetBaseline, DEFAULT_TARGET);
      }
      var sourceName = typeof opts.sourceName === "string" && opts.sourceName ? opts.sourceName : "current session";
      var exportedAt = typeof opts.exportedAt === "string" ? opts.exportedAt : null;
      var generatedAt = playbookGeneratedAt(opts);
      var hideUnverified = opts.hideUnverified === true;

      var analysis = null;
      try {
        analysis = analyze(bank, catalogue, responsesInput, target);
      } catch (errAnalyze) {
        analysis = null;
      }
      var gaps = analysis && Array.isArray(analysis.gaps) ? analysis.gaps : [];
      var ranked = analysis && Array.isArray(analysis.rankedProducts) ? analysis.rankedProducts : [];
      if (hideUnverified === true) {
        gaps = filterGapsByVerification(gaps, true);
        ranked = filterProductsByVerification(ranked, true);
      }
      var coverage = summarizeCoverage(gaps);
      var warnings = analysis && Array.isArray(analysis.warnings) ? analysis.warnings.slice() : [];
      if (Array.isArray(opts.extraWarnings)) {
        for (var w = 0; w < opts.extraWarnings.length; w++) {
          if (typeof opts.extraWarnings[w] === "string" && opts.extraWarnings[w]) {
            warnings.push(opts.extraWarnings[w]);
          }
        }
      }
      var weakRows = buildWeakDomainRows(bank, responsesInput, target);
      var parts = partitionGaps(gaps);
      var lookup = null;
      try {
        lookup = questionLookup(bank);
      } catch (errLookup) {
        lookup = {};
      }

      var lines = [];
      lines.push("# NIS2 Gap-to-Solution Playbook");
      lines.push("");
      lines.push("Generated: " + (generatedAt || "unknown date") + ".");
      var sourceLine = "Source: " + playbookInline(sourceName);
      if (exportedAt) {
        sourceLine += " (exported " + playbookInline(exportedAt) + ")";
      }
      sourceLine += ".";
      lines.push(sourceLine);
      var contextBits = [playbookInline(org)];
      if (classification) {
        contextBits.push(playbookInline(classification));
      }
      contextBits.push("target " + formatScore(target));
      contextBits.push(String(gaps.length) + (gaps.length === 1 ? " gap" : " gaps"));
      lines.push(contextBits.join(", ") + ".");
      if (hideUnverified === true) {
        lines.push("Showing verified mappings only (" + String(gaps.length) + " gaps). Untick the filter in Tab 3 to review proposed mappings.");
      }
      // NIS-091: mandatory scope + mergeStrategy banner in every playbook.
      var playbookScope = (typeof opts.scopeText === "string" && opts.scopeText) ? opts.scopeText :
        "Viewing: Full assessment · Merge strategy: weakest-link";
      var playbookMerge = (typeof opts.mergeStrategy === "string" && opts.mergeStrategy) ? opts.mergeStrategy : "weakest-link";
      lines.push(playbookScope);
      lines.push("Merge strategy: " + playbookMerge + ".");
      lines.push("");
      lines.push(coverageSummaryText(coverage));
      lines.push("");

      lines.push("## How to use this playbook (customer confirmation)");
      lines.push("");
      lines.push("Review each section with the customer and confirm scope, ownership and priority before acting.");
      lines.push("");
      lines.push("- [ ] Confirm the weak domains below match the customer's priorities and risk appetite.");
      lines.push("- [ ] Confirm each mapped Red Hat capability fits the customer's environment and lifecycle (GA, preview or emerging).");
      lines.push("- [ ] Confirm partner-only gaps with the partner or third-party tool owner; Red Hat does not close these alone.");
      lines.push("- [ ] Confirm governance and physical gaps have a process, people or premises owner; no product claim applies.");
      lines.push("- [ ] Confirm mappings marked Proposed with a Red Hat owner before committing to them; verified mappings are signed off.");
      lines.push("");
      lines.push("Customer-confirmation note: this playbook is an indicative self-assessment aid, not legal advice and not a compliance certificate. " +
        "National law and the competent authority take precedence. Product mappings are advisory until verified by a Red Hat owner for the customer's environment.");
      lines.push("");

      lines.push("## Weak domains (weakest first)");
      lines.push("");
      if (!weakRows || weakRows.length === 0) {
        lines.push("No domains scored yet. Answer questions in Tab 1 or upload a maturity report to populate this playbook.");
        lines.push("");
      } else {
        lines.push("| Domain | Score | Target | Gap | Answered |");
        lines.push("| --- | --- | --- | --- | --- |");
        for (var r = 0; r < weakRows.length; r++) {
          var row = weakRows[r];
          lines.push("| " + playbookCell(row.label || row.domainId) + " | " +
            playbookCell(formatScore(row.score)) + " | " +
            playbookCell(formatScore(row.target)) + " | " +
            playbookCell(row.gap === null || row.gap === undefined ? "\u2014" : formatScore(row.gap)) + " | " +
            playbookCell(String(row.answered) + " of " + String(row.total)) + " |");
        }
        lines.push("");
      }

      lines.push("## Ranked reference stack (mapped Red Hat capabilities)");
      lines.push("");
      lines.push("Products are ranked by the number of gaps they help close, then by total gap severity.");
      lines.push("");
      if (!ranked || ranked.length === 0) {
        lines.push("No Red Hat-mapped gaps in this report, so the reference stack is empty. Per-gap actions below still explain each gap.");
        lines.push("");
      } else {
        for (var p = 0; p < ranked.length; p++) {
          var entry = ranked[p] || {};
          var name = typeof entry.name === "string" && entry.name ? entry.name : String(entry.solutionId || "product");
          lines.push("### " + String(p + 1) + ". " + playbookInline(name) +
            " \u2014 closes " + String(entry.gapCount || 0) +
            ((entry.gapCount === 1) ? " gap" : " gaps") +
            " (total gap " + formatScore(entry.totalGap) + ")");
          lines.push("");
          var subBits = [];
          if (typeof entry.layer === "string" && entry.layer) {
            subBits.push(playbookInline(entry.layer));
          }
          if (typeof entry.tagline === "string" && entry.tagline) {
            subBits.push(playbookInline(entry.tagline));
          }
          if (subBits.length > 0) {
            lines.push(subBits.join(" \u00B7 "));
            lines.push("");
          }
          lines.push("Lifecycle: " + playbookInline(entry.lifecycle || "\u2014") +
            " \u00B7 Status: " + playbookInline(statusBadgeText(entry.status)) + ".");
          lines.push("");
          if (Array.isArray(entry.capabilities) && entry.capabilities.length > 0) {
            lines.push("Capabilities:");
            lines.push("");
            for (var c = 0; c < entry.capabilities.length; c++) {
              lines.push("- " + playbookInline(entry.capabilities[c]));
            }
            lines.push("");
          }
          if (Array.isArray(entry.evidenceGenerated) && entry.evidenceGenerated.length > 0) {
            lines.push("Evidence it generates:");
            lines.push("");
            for (var e = 0; e < entry.evidenceGenerated.length; e++) {
              lines.push("- " + playbookInline(entry.evidenceGenerated[e]));
            }
            lines.push("");
          }
          if (Array.isArray(entry.gaps) && entry.gaps.length > 0) {
            var closedIds = [];
            for (var g = 0; g < entry.gaps.length; g++) {
              if (entry.gaps[g] && entry.gaps[g].questionId) {
                closedIds.push(String(entry.gaps[g].questionId));
              }
            }
            lines.push("Closes: " + playbookInline(closedIds.join(", ")) + ".");
            lines.push("");
          }
        }
      }

      lines.push("## Per-gap actions");
      lines.push("");
      if (!gaps || gaps.length === 0) {
        lines.push("No gaps in this report: every answered question meets the target.");
        lines.push("");
      } else {
        for (var gi = 0; gi < gaps.length; gi++) {
          var gap = gaps[gi] || {};
          var qid = typeof gap.questionId === "string" ? gap.questionId : "";
          var qEntry = (lookup && qid && lookup[qid]) || {};
          var qDomain = qEntry.domain || null;
          var qQuestion = qEntry.question || {};
          lines.push("### " + playbookInline(qid) + " \u2014 gap " + formatScore(gap.gap) +
            " (score " + formatScore(gap.score) + ", target " + formatScore(gap.target) + ")");
          lines.push("");
          var prompt = typeof gap.prompt === "string" && gap.prompt ? gap.prompt : qid;
          lines.push(playbookInline(prompt));
          lines.push("");
          var metaParts = [];
          if (qDomain) {
            metaParts.push(domainLabel(qDomain, ""));
          } else if (gap.domainId) {
            metaParts.push(String(gap.domainId));
          }
          if (qQuestion && qQuestion.enisaRef) {
            metaParts.push(String(qQuestion.enisaRef));
          }
          metaParts.push(qid);
          lines.push(metaParts.map(playbookInline).join(" \u00B7 ") + ".");
          lines.push("");
          lines.push("Coverage: " + playbookInline(gap.coverage || "unmapped") +
            " \u00B7 Mapping confidence: " + playbookInline(gap.confidence || "\u2014") +
            " \u00B7 Status: " + playbookInline(statusBadgeText(gap.status)) + ".");
          lines.push("");
          if (gap.howItHelps) {
            lines.push(playbookInline(gap.howItHelps));
            lines.push("");
          }
          var solutionIds = Array.isArray(gap.solutionIds) ? gap.solutionIds : [];
          if (solutionIds.length > 0) {
            var catalogueSolutions = solutionsOf(catalogue);
            lines.push("Mapped solutions:");
            lines.push("");
            for (var s = 0; s < solutionIds.length; s++) {
              var detail = (catalogueSolutions && catalogueSolutions[solutionIds[s]]) || {};
              var detailName = typeof detail.name === "string" && detail.name ? detail.name : String(solutionIds[s]);
              lines.push("- " + playbookInline(detailName) +
                " (" + playbookInline(lifecycleBadgeText(detail.lifecycle)) +
                ", " + playbookInline(statusBadgeText(detail.status)) + ")");
            }
            lines.push("");
          } else {
            lines.push("No Red Hat product maps to this gap (" + playbookInline(gap.coverage || "unmapped") +
              "). See the shared-responsibility boundaries below for next steps.");
            lines.push("");
          }
        }
      }

      lines.push("## Shared-responsibility boundaries");
      lines.push("");
      lines.push("Red Hat relevance is partial by design: many controls are governance, people or physical and no product closes those gaps.");
      lines.push("");
      lines.push("- Red Hat core: a Red Hat capability directly helps close the gap.");
      lines.push("- Red Hat with ecosystem: a Red Hat capability helps alongside partner or third-party tooling; confirm the partner scope with the customer.");
      lines.push("- Partner-only (ecosystem_only): needs partner or third-party tooling. Red Hat can help alongside it but does not close the gap alone.");
      lines.push("- Governance and physical (out_of_scope): no product claim. These need process, people and premises work owned by the customer.");
      lines.push("");

      lines.push("## Ecosystem and partner tooling gaps");
      lines.push("");
      if (!parts.ecosystemOnly || parts.ecosystemOnly.length === 0) {
        lines.push("No ecosystem-only gaps in this report.");
        lines.push("");
      } else {
        for (var ei = 0; ei < parts.ecosystemOnly.length; ei++) {
          var eco = parts.ecosystemOnly[ei] || {};
          lines.push("- " + playbookInline(eco.questionId || "") + " \u2014 gap " + formatScore(eco.gap) +
            " (score " + formatScore(eco.score) + ", target " + formatScore(eco.target) + "): " +
            playbookInline(eco.prompt || eco.questionId || ""));
          if (eco.howItHelps) {
            lines.push("  " + playbookInline(eco.howItHelps));
          }
        }
        lines.push("");
      }

      lines.push("## Governance and physical gaps (no product claim)");
      lines.push("");
      if (!parts.outOfScope || parts.outOfScope.length === 0) {
        lines.push("No governance/physical gaps in this report.");
        lines.push("");
      } else {
        for (var oi = 0; oi < parts.outOfScope.length; oi++) {
          var oos = parts.outOfScope[oi] || {};
          lines.push("- " + playbookInline(oos.questionId || "") + " \u2014 gap " + formatScore(oos.gap) +
            " (score " + formatScore(oos.score) + ", target " + formatScore(oos.target) + "): " +
            playbookInline(oos.prompt || oos.questionId || ""));
          if (oos.howItHelps) {
            lines.push("  " + playbookInline(oos.howItHelps));
          }
          lines.push("  No product claim: governance/physical responsibility.");
        }
        lines.push("");
      }

      if (warnings.length > 0) {
        lines.push("## Mapping notes");
        lines.push("");
        for (var ni = 0; ni < warnings.length; ni++) {
          lines.push("- " + playbookInline(warnings[ni]));
        }
        lines.push("");
      }

      lines.push("## Applicability");
      lines.push("");
      lines.push(playbookApplicabilityText());
      lines.push("");
      lines.push("## Attribution");
      lines.push("");
      lines.push(playbookAttributionText());
      lines.push("");
      return lines.join("\n");
    } catch (errOuter) {
      try {
        return "# NIS2 Gap-to-Solution Playbook\n\n## Applicability\n\n" + playbookApplicabilityText() + "\n\n" + playbookAttributionText() + "\n";
      } catch (errFallback) {
        return "# NIS2 Gap-to-Solution Playbook\n";
      }
    }
  }

  // Blob download for the playbook (SPEC 2.5: File API + Blob work from
  // file://). Returns { filename, markdown, downloaded }. Never throws.
  function downloadPlaybook(markdown, options) {
    var opts = isPlainObject(options) ? options : {};
    var text = typeof markdown === "string" ? markdown : "";
    var filename = typeof opts.filename === "string" && opts.filename
      ? opts.filename
      : playbookFilename(opts.metadata, opts.dateValue);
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

  function playbookDefaultStatusText() {
    return "Download this gap analysis as a Markdown playbook to share with the customer.";
  }

  // Render the "Download playbook (Markdown)" controls (FR-R7). Options:
  // { doc, getMarkdown (function returning { markdown, filename }), metadata,
  //   dateValue, filename, onDownload, URLImpl, BlobImpl, printImpl }.
  // NIS-051 adds a "Print playbook view" button that calls printImpl (or
  // window.print) so the playbook prints to a clean PDF via the browser
  // (css/print.css). Only touches `host` (FR-R8).
  // Returns { element, button, printButton, statusEl }.
  function renderPlaybookControls(host, options) {
    if (!host) {
      return null;
    }
    var opts = isPlainObject(options) ? options : {};
    var doc = resolveDoc(host, opts.doc);
    if (!doc || typeof doc.createElement !== "function") {
      return null;
    }
    var wrap = makeEl(doc, "div", "nis2-playbook-controls");
    mark(wrap, "playbook");
    var status = makeEl(doc, "p", "nis2-playbook-status");
    status.setAttribute("aria-live", "polite");
    status.setAttribute("id", "nis2-playbook-status");
    setText(status, playbookDefaultStatusText());
    wrap.appendChild(status);
    var button = doc.createElement("button");
    button.setAttribute("type", "button");
    button.setAttribute("id", "nis2-playbook-download");
    setText(button, "Download playbook (Markdown)");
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
        // An explicit getMarkdown result is authoritative: an empty string
        // means the build failed and the view must be left unchanged.
        // Only fall back to the inline bank/catalogue when no getMarkdown
        // was provided at all.
        if (!markdown && typeof opts.getMarkdown !== "function") {
          try {
            markdown = buildPlaybookMarkdown(opts.bank, opts.catalogue, opts.responses || {}, opts);
          } catch (errBuild) {
            markdown = "";
          }
        }
        if (!markdown) {
          setText(status, "Playbook could not be built in this browser. Current view was left unchanged.");
          return;
        }
        var filename = (payload && typeof payload.filename === "string" && payload.filename)
          ? payload.filename
          : (typeof opts.filename === "string" && opts.filename
            ? opts.filename
            : playbookFilename(opts.metadata, opts.dateValue));
        var result = downloadPlaybook(markdown, {
          filename: filename,
          doc: doc,
          URLImpl: opts.URLImpl,
          BlobImpl: opts.BlobImpl
        });
        setText(status, "Playbook ready: " + result.filename + ". Share it with the customer alongside the ranked stack.");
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
    // NIS-051 print-to-PDF button (FR-R7 printable PDF via browser print).
    // Calls opts.printImpl when provided (tests), else window.print().
    // Never throws outward; never touches nodes outside `host` (FR-R8).
    var printButton = doc.createElement("button");
    printButton.setAttribute("type", "button");
    printButton.setAttribute("id", "nis2-playbook-print");
    setText(printButton, "Print playbook view (PDF via browser print)");
    if (typeof printButton.addEventListener === "function") {
      printButton.addEventListener("click", function () {
        var printed = false;
        try {
          if (opts && typeof opts.printImpl === "function") {
            opts.printImpl();
            printed = true;
          } else if (typeof root.print === "function") {
            root.print();
            printed = true;
          } else if (typeof print === "function") {
            print();
            printed = true;
          }
        } catch (errPrint) {
          printed = false;
        }
        if (!printed) {
          setText(status, "Printing is not available in this browser. Use the Markdown download instead. Current view was left unchanged.");
        }
      });
    }
    wrap.appendChild(printButton);
    host.appendChild(wrap);
    return { element: wrap, button: button, printButton: printButton, statusEl: status };
  }

  NIS2.redhatMapper = {
    DEFAULT_TARGET: DEFAULT_TARGET,
    SCOPE_BANNER_ATTR: SCOPE_BANNER_ATTR,
    buildScopeBanner: buildScopeBanner,
    normalizeResponse: normalizeResponse,
    isApplicable: isApplicable,
    isAnswered: isAnswered,
    scoreOf: scoreOf,
    normalizeTarget: normalizeTarget,
    extractResponses: extractResponses,
    mappingById: mappingById,
    findGaps: findGaps,
    rankProducts: rankProducts,
    partitionGaps: partitionGaps,
    summarizeCoverage: summarizeCoverage,
    coverageSummaryText: coverageSummaryText,
    verificationStatusOf: verificationStatusOf,
    isVerifiedStatus: isVerifiedStatus,
    statusBadgeText: statusBadgeText,
    lifecycleBadgeText: lifecycleBadgeText,
    filterGapsByVerification: filterGapsByVerification,
    filterProductsByVerification: filterProductsByVerification,
    isCompatibleAssessment: isCompatibleAssessment,
    checkCatalogueCompatibility: checkCatalogueCompatibility,
    analyze: analyze,
    getBank: getBank,
    getCatalogue: getCatalogue,
    formatScore: formatScore,
    sourceText: sourceText,
    renderUploadControls: renderUploadControls,
    render: render,
    refresh: refresh,
    PLAYBOOK_PREFIX: PLAYBOOK_PREFIX,
    buildWeakDomainRows: buildWeakDomainRows,
    buildPlaybookMarkdown: buildPlaybookMarkdown,
    playbookFilename: playbookFilename,
    playbookAttributionText: playbookAttributionText,
    playbookApplicabilityText: playbookApplicabilityText,
    downloadPlaybook: downloadPlaybook,
    renderPlaybookControls: renderPlaybookControls
  };
})(typeof window !== "undefined" ? window : globalThis);

if (typeof module !== "undefined") {
  module.exports = (typeof window !== "undefined" ? window : globalThis).NIS2;
}
