/* treatment.js: ENISA Annex 2.1 Risk Treatment Summary & Sign-Off layer.
 * Classic script (SPEC 2.5): exposes window.NIS2.treatment, no fetch, no ES
 * modules. All user-visible text is rendered with textContent only (NFR-6).
 * Vendor-neutral: no vendor or product names anywhere in this module.
 */
(function (root) {
  "use strict";

  var NIS2 = root.NIS2 || (root.NIS2 = {});

  var DECISIONS = ["", "mitigate", "accept", "deferred"];
  var DECISION_LABELS = {
    "": "Undecided",
    mitigate: "Mitigate",
    accept: "Accept",
    deferred: "Deferred"
  };

  var DEFAULT_METHODOLOGY = "Likelihood x impact qualitative rating against NIS2 entity target baseline; gaps below target require an explicit mitigate, accept, or deferred decision.";

  function isPlainObject(v) {
    return v !== null && typeof v === "object" && !Array.isArray(v);
  }

  function trimStr(v) {
    return typeof v === "string" ? v.replace(/^\s+|\s+$/g, "") : "";
  }

  function todayIsoDate(now) {
    var d = now instanceof Date ? now : (now ? new Date(now) : new Date());
    if (isNaN(d.getTime())) {
      d = new Date();
    }
    var y = d.getUTCFullYear();
    var m = String(d.getUTCMonth() + 1);
    var day = String(d.getUTCDate());
    return y + "-" + (m.length < 2 ? "0" + m : m) + "-" + (day.length < 2 ? "0" + day : day);
  }

  function suggestNextReviewDate(dateStr, now) {
    var base = trimStr(dateStr);
    var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(base);
    if (m) {
      var year = parseInt(m[1], 10) + 1;
      var month = m[2];
      var day = m[3];
      if (month === "02" && day === "29") {
        day = "28";
      }
      return year + "-" + month + "-" + day;
    }
    var today = todayIsoDate(now);
    return suggestNextReviewDate(today);
  }

  function buildDefaultScope(state) {
    var src = isPlainObject(state) ? state : {};
    var meta = isPlainObject(src.metadata) ? src.metadata : {};
    var parts = [];
    if (trimStr(meta.organization)) {
      parts.push(trimStr(meta.organization));
    }
    if (meta.entityClassification === "essential") {
      parts.push("Essential entity (target L" + (typeof meta.targetBaseline === "number" ? meta.targetBaseline.toFixed(1) : "3.0") + ")");
    } else if (meta.entityClassification === "important") {
      parts.push("Important entity (target L" + (typeof meta.targetBaseline === "number" ? meta.targetBaseline.toFixed(1) : "2.5") + ")");
    }
    if (Array.isArray(src.profileInstances) && src.profileInstances.length > 0) {
      var names = [];
      for (var i = 0; i < src.profileInstances.length; i++) {
        var inst = src.profileInstances[i];
        if (inst && trimStr(inst.name || inst.instanceId)) {
          names.push(trimStr(inst.name || inst.instanceId));
        }
      }
      if (names.length > 0) {
        parts.push("Teams: " + names.join(", "));
      }
    }
    return parts.join(" — ");
  }

  function defaultTreatment(bank, state, now) {
    var assessmentDate = todayIsoDate(now);
    var exportVer = (NIS2.state && NIS2.state.EXPORT_VERSION) ? NIS2.state.EXPORT_VERSION : "1.3.0";
    return {
      header: {
        methodology: DEFAULT_METHODOLOGY,
        scope: buildDefaultScope(state),
        assessmentDate: assessmentDate,
        exportVersion: exportVer
      },
      signOff: {
        approverName: "",
        signature: "",
        approvalDate: "",
        nextReviewDue: suggestNextReviewDate(assessmentDate, now)
      },
      entries: {}
    };
  }

  function resolveTarget(bank, state) {
    var meta = isPlainObject(state) && isPlainObject(state.metadata) ? state.metadata : {};
    if (typeof meta.targetBaseline === "number" && isFinite(meta.targetBaseline)) {
      return meta.targetBaseline;
    }
    if (meta.entityClassification === "important") {
      return 2.5;
    }
    if (bank && bank.targets && typeof bank.targets.essential === "number") {
      return bank.targets.essential;
    }
    return 3.0;
  }

  // Extract applicable gaps (score !== null && score < target) and read-only
  // N/A rows (na === true) using the same rule as Tab 2. Pure; never throws.
  function extractGapsAndNa(bank, state) {
    var gaps = [];
    var naItems = [];
    if (!isPlainObject(bank) || !Array.isArray(bank.domains)) {
      return { gaps: gaps, naItems: naItems, target: resolveTarget(bank, state) };
    }
    var target = resolveTarget(bank, state);
    var responses = isPlainObject(state) && isPlainObject(state.responses) ? state.responses : {};
    for (var d = 0; d < bank.domains.length; d++) {
      var dom = bank.domains[d];
      if (!dom || !Array.isArray(dom.questions)) {
        continue;
      }
      for (var q = 0; q < dom.questions.length; q++) {
        var question = dom.questions[q];
        if (!question || !question.id) {
          continue;
        }
        var resp = responses[question.id];
        if (!isPlainObject(resp)) {
          continue;
        }
        var shortLabel = question.shortTitle || question.title || question.id;
        if (resp.na === true) {
          naItems.push({
            id: question.id,
            enisaRef: question.enisaRef || "",
            title: shortLabel,
            domainId: dom.id || "",
            domainTitle: dom.title || "",
            naJustification: typeof resp.naJustification === "string" ? resp.naJustification : ""
          });
          continue;
        }
        if (typeof resp.score === "number" && isFinite(resp.score) && resp.score < target) {
          gaps.push({
            id: question.id,
            enisaRef: question.enisaRef || "",
            title: shortLabel,
            domainId: dom.id || "",
            domainTitle: dom.title || "",
            score: resp.score,
            target: target,
            gap: Math.round((target - resp.score) * 100) / 100,
            notes: typeof resp.notes === "string" ? resp.notes : ""
          });
        }
      }
    }
    return { gaps: gaps, naItems: naItems, target: target };
  }

  // Soft validation for one treatment entry. Returns an array of warning strings.
  function validateEntry(entry) {
    var warnings = [];
    var e = isPlainObject(entry) ? entry : {};
    var dec = typeof e.decision === "string" ? e.decision : "";
    if (!dec) {
      return warnings;
    }
    if (!trimStr(e.dueDate)) {
      warnings.push("Due / review date required");
    }
    if (dec === "accept") {
      if (!trimStr(e.riskStatement)) {
        warnings.push("Risk statement required to accept risk");
      }
      if (!trimStr(e.approver)) {
        warnings.push("Approver required to accept risk");
      }
      if (!trimStr(e.approvalDate)) {
        warnings.push("Approval date required to accept risk");
      }
    }
    return warnings;
  }

  function summarizeTreatment(gaps, treatment) {
    var list = Array.isArray(gaps) ? gaps : [];
    var entries = isPlainObject(treatment) && isPlainObject(treatment.entries) ? treatment.entries : {};
    var counts = { mitigate: 0, accept: 0, deferred: 0 };
    var decidedCount = 0;
    var incompleteCount = 0;
    var warningCount = 0;
    for (var i = 0; i < list.length; i++) {
      var gap = list[i];
      var e = entries[gap.id] || {};
      var dec = typeof e.decision === "string" ? e.decision : "";
      if (dec && Object.prototype.hasOwnProperty.call(counts, dec)) {
        decidedCount += 1;
        counts[dec] += 1;
        var w = validateEntry(e);
        if (w.length > 0) {
          incompleteCount += 1;
          warningCount += w.length;
        }
      }
    }
    return {
      totalGaps: list.length,
      decidedCount: decidedCount,
      undecidedCount: list.length - decidedCount,
      counts: counts,
      incompleteCount: incompleteCount,
      warningCount: warningCount
    };
  }

  function mdEscape(text) {
    var s = typeof text === "string" ? text : String(text === null || text === undefined ? "" : text);
    return s.replace(/\|/g, "\\|").replace(/\r?\n/g, " ").replace(/\s+/g, " ").replace(/^\s+|\s+$/g, "");
  }

  function buildTreatmentMarkdown(bank, state, treatmentInput, options) {
    var opts = isPlainObject(options) ? options : {};
    var extracted = extractGapsAndNa(bank, state);
    var gaps = extracted.gaps;
    var naItems = extracted.naItems;
    var tr = isPlainObject(treatmentInput) ? treatmentInput : (isPlainObject(state) && isPlainObject(state.treatment) ? state.treatment : null);
    var defaults = defaultTreatment(bank, state, opts.now);
    var header = isPlainObject(tr) && isPlainObject(tr.header) ? tr.header : defaults.header;
    var signOff = isPlainObject(tr) && isPlainObject(tr.signOff) ? tr.signOff : defaults.signOff;
    var entries = isPlainObject(tr) && isPlainObject(tr.entries) ? tr.entries : {};
    var summary = summarizeTreatment(gaps, { entries: entries });

    var lines = [];
    lines.push("## Risk Treatment Summary (ENISA Annex 2.1)");
    lines.push("");
    lines.push("- **Methodology:** " + mdEscape(header.methodology || defaults.header.methodology));
    lines.push("- **Scope covered:** " + mdEscape(header.scope || defaults.header.scope || "Not specified"));
    lines.push("- **Assessment date:** " + mdEscape(header.assessmentDate || defaults.header.assessmentDate));
    lines.push("- **Export version:** " + mdEscape(header.exportVersion || defaults.header.exportVersion));
    lines.push(
      "- **Decision status:** " + summary.decidedCount + " of " + summary.totalGaps + " gap(s) decided (" +
      summary.counts.mitigate + " mitigate, " + summary.counts.accept + " accept, " + summary.counts.deferred + " deferred; " +
      summary.undecidedCount + " undecided)"
    );
    if (summary.undecidedCount > 0 || summary.incompleteCount > 0) {
      var warnParts = [];
      if (summary.undecidedCount > 0) {
        warnParts.push(summary.undecidedCount + " gap(s) remain undecided");
      }
      if (summary.incompleteCount > 0) {
        warnParts.push(summary.incompleteCount + " decided gap(s) have incomplete required fields");
      }
      lines.push("");
      lines.push("> **Warning:** " + warnParts.join("; ") + ". Complete decisions, dates, and approvals before management sign-off.");
    }
    lines.push("");

    if (gaps.length === 0) {
      lines.push("_No scored gaps below target baseline._");
      lines.push("");
    } else {
      lines.push("| Question | Score -> Target | Decision | Risk Statement | Compensating Controls | Owner | Due / Review Date | Approver & Date |");
      lines.push("|---|---|---|---|---|---|---|---|");
      for (var i = 0; i < gaps.length; i++) {
        var g = gaps[i];
        var e = isPlainObject(entries[g.id]) ? entries[g.id] : {};
        var decLabel = DECISION_LABELS[e.decision || ""] || "Undecided";
        var qLabel = (g.enisaRef ? g.enisaRef + " " : "") + g.title;
        var scoreLabel = "L" + g.score + " -> L" + g.target.toFixed(1);
        var riskText = trimStr(e.riskStatement) || trimStr(g.notes) || "-";
        var compText = trimStr(e.compensatingControls) || "-";
        var ownerText = trimStr(e.owner) || "-";
        var dueText = trimStr(e.dueDate) || "-";
        var approverParts = [];
        if (trimStr(e.approver)) {
          approverParts.push(trimStr(e.approver));
        }
        if (trimStr(e.approvalDate)) {
          approverParts.push(trimStr(e.approvalDate));
        }
        var approverText = approverParts.length > 0 ? approverParts.join(" / ") : "-";
        lines.push(
          "| " + mdEscape(qLabel) +
          " | " + mdEscape(scoreLabel) +
          " | " + mdEscape(decLabel) +
          " | " + mdEscape(riskText) +
          " | " + mdEscape(compText) +
          " | " + mdEscape(ownerText) +
          " | " + mdEscape(dueText) +
          " | " + mdEscape(approverText) + " |"
        );
      }
      lines.push("");
    }

    if (naItems.length > 0) {
      lines.push("### Excluded Controls (Not Applicable — Read-Only)");
      lines.push("");
      lines.push("| Question | Domain | N/A Justification |");
      lines.push("|---|---|---|");
      for (var n = 0; n < naItems.length; n++) {
        var na = naItems[n];
        var naLabel = (na.enisaRef ? na.enisaRef + " " : "") + na.title;
        lines.push(
          "| " + mdEscape(naLabel) +
          " | " + mdEscape(na.domainTitle) +
          " | " + mdEscape(trimStr(na.naJustification) || "No justification recorded") + " |"
        );
      }
      lines.push("");
    }

    lines.push("### Management Sign-Off");
    lines.push("");
    lines.push("- **Management approver:** " + mdEscape(trimStr(signOff.approverName) || "Pending"));
    lines.push("- **Signature (typed record):** " + mdEscape(trimStr(signOff.signature) || "Pending"));
    lines.push("- **Approval date:** " + mdEscape(trimStr(signOff.approvalDate) || "Pending"));
    lines.push("- **Next review due:** " + mdEscape(trimStr(signOff.nextReviewDue) || defaults.signOff.nextReviewDue));
    lines.push("");
    return lines.join("\n");
  }

  // --- DOM helpers (textContent only, NFR-6) ---------------------------------

  function el(doc, tag, className, text) {
    var node = doc.createElement(tag);
    if (className) {
      node.setAttribute("class", className);
    }
    if (text !== undefined && text !== null) {
      node.textContent = String(text);
    }
    return node;
  }

  function clearNode(node) {
    while (node && node.firstChild) {
      node.removeChild(node.firstChild);
    }
  }

  function mergeWithDefaults(bank, state, now) {
    var def = defaultTreatment(bank, state, now);
    var saved = isPlainObject(state) && isPlainObject(state.treatment) ? state.treatment : null;
    if (!saved) {
      return def;
    }
    var sh = isPlainObject(saved.header) ? saved.header : {};
    var ss = isPlainObject(saved.signOff) ? saved.signOff : {};
    var se = isPlainObject(saved.entries) ? saved.entries : {};
    var entriesCopy = {};
    for (var k in se) {
      if (Object.prototype.hasOwnProperty.call(se, k) && isPlainObject(se[k])) {
        entriesCopy[k] = {
          decision: typeof se[k].decision === "string" ? se[k].decision : "",
          riskStatement: typeof se[k].riskStatement === "string" ? se[k].riskStatement : "",
          compensatingControls: typeof se[k].compensatingControls === "string" ? se[k].compensatingControls : "",
          owner: typeof se[k].owner === "string" ? se[k].owner : "",
          dueDate: typeof se[k].dueDate === "string" ? se[k].dueDate : "",
          approver: typeof se[k].approver === "string" ? se[k].approver : "",
          approvalDate: typeof se[k].approvalDate === "string" ? se[k].approvalDate : ""
        };
      }
    }
    return {
      header: {
        methodology: trimStr(sh.methodology) ? sh.methodology : def.header.methodology,
        scope: trimStr(sh.scope) ? sh.scope : def.header.scope,
        assessmentDate: trimStr(sh.assessmentDate) ? sh.assessmentDate : def.header.assessmentDate,
        exportVersion: trimStr(sh.exportVersion) ? sh.exportVersion : def.header.exportVersion
      },
      signOff: {
        approverName: typeof ss.approverName === "string" ? ss.approverName : "",
        signature: typeof ss.signature === "string" ? ss.signature : "",
        approvalDate: typeof ss.approvalDate === "string" ? ss.approvalDate : "",
        nextReviewDue: trimStr(ss.nextReviewDue) ? ss.nextReviewDue : def.signOff.nextReviewDue
      },
      entries: entriesCopy
    };
  }

  function ensureEntry(treatment, qid, prefillRisk) {
    if (!treatment.entries[qid]) {
      treatment.entries[qid] = {
        decision: "",
        riskStatement: typeof prefillRisk === "string" ? prefillRisk : "",
        compensatingControls: "",
        owner: "",
        dueDate: "",
        approver: "",
        approvalDate: ""
      };
    }
    return treatment.entries[qid];
  }

  function hasAnyResponses(state) {
    if (!isPlainObject(state) || !isPlainObject(state.responses)) {
      return false;
    }
    for (var k in state.responses) {
      if (Object.prototype.hasOwnProperty.call(state.responses, k)) {
        var r = state.responses[k];
        if (isPlainObject(r) && (r.score !== null && r.score !== undefined || r.na === true || trimStr(r.notes))) {
          return true;
        }
      }
    }
    return false;
  }

  function renderTreatmentPage(host, options) {
    if (!host) {
      return null;
    }
    var opts = isPlainObject(options) ? options : {};
    var doc = opts.doc || host.ownerDocument || (typeof document !== "undefined" ? document : null);
    if (!doc) {
      return null;
    }
    var bank = opts.bank || root.NIS2_ASSESSMENT || null;
    var storage = opts.storage || null;
    var state = opts.state !== undefined
      ? opts.state
      : (NIS2.state && typeof NIS2.state.load === "function" ? NIS2.state.load(storage, bank) : null);

    var statusEl = null;
    var summaryHost = null;
    var warningBanner = null;
    var treatment = state ? mergeWithDefaults(bank, state, opts.now) : null;
    var extracted = state ? extractGapsAndNa(bank, state) : { gaps: [], naItems: [], target: 3.0 };

    function setStatus(msg) {
      if (statusEl) {
        statusEl.textContent = msg;
      }
    }

    function persist() {
      if (!state || !treatment) {
        return;
      }
      state.treatment = treatment;
      if (NIS2.state && typeof NIS2.state.save === "function") {
        var ok = NIS2.state.save(state, storage, bank);
        setStatus(ok ? "Saved locally to browser storage." : "Changes held in memory (browser storage unavailable).");
      }
    }

    function updateSummary() {
      if (!summaryHost || !treatment) {
        return;
      }
      var sum = summarizeTreatment(extracted.gaps, treatment);
      clearNode(summaryHost);
      var pills = [
        { label: "Total gaps", val: String(sum.totalGaps), cls: "nis2-tr-stat" },
        { label: "Decided", val: String(sum.decidedCount), cls: "nis2-tr-stat is-ok" },
        { label: "Undecided", val: String(sum.undecidedCount), cls: sum.undecidedCount > 0 ? "nis2-tr-stat is-warn" : "nis2-tr-stat" },
        { label: "Mitigate", val: String(sum.counts.mitigate), cls: "nis2-tr-stat" },
        { label: "Accept", val: String(sum.counts.accept), cls: "nis2-tr-stat" },
        { label: "Deferred", val: String(sum.counts.deferred), cls: "nis2-tr-stat" },
        { label: "N/A excluded", val: String(extracted.naItems.length), cls: "nis2-tr-stat" }
      ];
      for (var i = 0; i < pills.length; i++) {
        var p = el(doc, "div", pills[i].cls);
        p.appendChild(el(doc, "span", "nis2-tr-stat-val", pills[i].val));
        p.appendChild(el(doc, "span", "nis2-tr-stat-lbl", pills[i].label));
        summaryHost.appendChild(p);
      }
      if (warningBanner) {
        if (sum.undecidedCount > 0 || sum.incompleteCount > 0) {
          var parts = [];
          if (sum.undecidedCount > 0) {
            parts.push(sum.undecidedCount + " gap(s) are still undecided");
          }
          if (sum.incompleteCount > 0) {
            parts.push(sum.incompleteCount + " decided row(s) are missing required dates or acceptance fields");
          }
          warningBanner.textContent = "Attention before sign-off: " + parts.join("; ") + ".";
          warningBanner.removeAttribute("hidden");
        } else {
          warningBanner.textContent = "";
          warningBanner.setAttribute("hidden", "");
        }
      }
    }

    function renderAll() {
      clearNode(host);
      extracted = state ? extractGapsAndNa(bank, state) : { gaps: [], naItems: [], target: 3.0 };
      if (state && !treatment) {
        treatment = mergeWithDefaults(bank, state, opts.now);
      }

      // Top action bar (hidden in print)
      var toolbar = el(doc, "div", "nis2-tr-toolbar");
      var leftNav = el(doc, "div", "nis2-tr-toolbar-group");
      var backAssess = el(doc, "a", "nis2-tr-btn", "<- Assessment (Tab 1)");
      backAssess.setAttribute("href", "index.html");
      var backOverview = el(doc, "a", "nis2-tr-btn", "Maturity Overview (Tab 2)");
      backOverview.setAttribute("href", "index.html#overview");
      leftNav.appendChild(backAssess);
      leftNav.appendChild(backOverview);

      var actions = el(doc, "div", "nis2-tr-toolbar-group");
      var fileInput = doc.createElement("input");
      fileInput.setAttribute("type", "file");
      fileInput.setAttribute("accept", ".json,application/json");
      fileInput.setAttribute("id", "nis2-tr-import-input");
      fileInput.setAttribute("class", "nis2-tr-file-input");
      fileInput.setAttribute("aria-label", "Load exported assessment JSON");
      var importBtn = el(doc, "button", "nis2-tr-btn", "Load JSON");
      importBtn.setAttribute("type", "button");
      importBtn.addEventListener("click", function () {
        if (typeof fileInput.click === "function") {
          fileInput.click();
        }
      });
      fileInput.addEventListener("change", function () {
        var file = fileInput.files && fileInput.files[0];
        if (!file) {
          return;
        }
        var reader = new FileReader();
        reader.onload = function () {
          if (!NIS2.state || typeof NIS2.state.importFromText !== "function") {
            setStatus("Import helper unavailable.");
            return;
          }
          var res = NIS2.state.importFromText(String(reader.result || ""), bank);
          if (!res.ok) {
            setStatus("Import failed: " + (res.errors && res.errors[0] ? res.errors[0] : "Invalid JSON."));
            return;
          }
          state = res.state;
          treatment = mergeWithDefaults(bank, state, opts.now);
          state.treatment = treatment;
          NIS2.state.save(state, storage, bank);
          renderAll();
          setStatus("Loaded assessment from " + file.name + ".");
        };
        reader.readAsText(file);
      });
      actions.appendChild(fileInput);
      actions.appendChild(importBtn);

      if (state && hasAnyResponses(state)) {
        var exportJsonBtn = el(doc, "button", "nis2-tr-btn", "Export JSON");
        exportJsonBtn.setAttribute("type", "button");
        exportJsonBtn.addEventListener("click", function () {
          persist();
          if (NIS2.state && typeof NIS2.state.downloadExport === "function") {
            var docOut = NIS2.state.buildExportDocument(bank, state, { now: opts.now });
            var r = NIS2.state.downloadExport(docOut, { doc: doc });
            setStatus("Exported " + r.filename + " (includes Risk Treatment Summary).");
          }
        });
        actions.appendChild(exportJsonBtn);

        var exportMdBtn = el(doc, "button", "nis2-tr-btn", "Download Markdown");
        exportMdBtn.setAttribute("type", "button");
        exportMdBtn.addEventListener("click", function () {
          persist();
          var md = "";
          if (NIS2.report && typeof NIS2.report.buildReportMarkdown === "function") {
            md = NIS2.report.buildReportMarkdown(bank, state.responses || {}, {
              metadata: state.metadata,
              treatment: treatment,
              state: state,
              now: opts.now
            });
          } else {
            md = buildTreatmentMarkdown(bank, state, treatment, { now: opts.now });
          }
          if (NIS2.report && typeof NIS2.report.downloadReport === "function") {
            var r = NIS2.report.downloadReport(md, { metadata: state.metadata, doc: doc });
            setStatus("Downloaded " + r.filename + ".");
          }
        });
        actions.appendChild(exportMdBtn);

        var printBtn = el(doc, "button", "nis2-tr-btn nis2-tr-btn-primary", "Print / Save PDF (Landscape)");
        printBtn.setAttribute("type", "button");
        printBtn.addEventListener("click", function () {
          persist();
          if (typeof root.print === "function") {
            root.print();
          }
        });
        actions.appendChild(printBtn);
      }

      toolbar.appendChild(leftNav);
      toolbar.appendChild(actions);
      host.appendChild(toolbar);

      statusEl = el(doc, "p", "nis2-tr-status", state && hasAnyResponses(state) ? "Loaded active assessment from browser storage." : "");
      statusEl.setAttribute("aria-live", "polite");
      host.appendChild(statusEl);

      // Empty state when no active assessment exists
      if (!state || !hasAnyResponses(state)) {
        var empty = el(doc, "section", "nis2-tr-empty");
        empty.appendChild(el(doc, "h2", "", "No active assessment loaded yet"));
        empty.appendChild(el(
          doc,
          "p",
          "",
          "Start scoring your controls in Tab 1 (or load a sample scenario there), then return here to record your ENISA Annex 2.1 Risk Treatment Plan. You can also use 'Load JSON' above to open any exported assessment file."
        ));
        var cta = el(doc, "a", "nis2-tr-btn nis2-tr-btn-primary", "Go to Assessment (Tab 1)");
        cta.setAttribute("href", "index.html");
        empty.appendChild(cta);
        host.appendChild(empty);
        return;
      }

      // 1. Header block (Methodology, Scope, Date, Export version)
      var headerCard = el(doc, "section", "nis2-tr-card nis2-tr-header-card");
      headerCard.appendChild(el(doc, "h2", "nis2-tr-section-title", "1. Treatment Plan Header & Scope"));
      var headerGrid = el(doc, "div", "nis2-tr-form-grid");

      function addHeaderField(id, labelText, value, type, wide) {
        var wrap = el(doc, "div", wide ? "nis2-tr-field is-wide" : "nis2-tr-field");
        var lbl = el(doc, "label", "", labelText);
        lbl.setAttribute("for", id);
        var input = type === "textarea" ? doc.createElement("textarea") : doc.createElement("input");
        input.setAttribute("id", id);
        if (type !== "textarea") {
          input.setAttribute("type", type);
        } else {
          input.setAttribute("rows", "2");
        }
        input.value = value || "";
        wrap.appendChild(lbl);
        wrap.appendChild(input);
        headerGrid.appendChild(wrap);
        return input;
      }

      var methInput = addHeaderField("nis2-tr-methodology", "Risk methodology & tolerance reference", treatment.header.methodology, "textarea", true);
      var scopeInput = addHeaderField("nis2-tr-scope", "Scope covered (entity, classification, teams)", treatment.header.scope, "textarea", true);
      var dateInput = addHeaderField("nis2-tr-date", "Assessment date", treatment.header.assessmentDate, "date", false);
      var verInput = addHeaderField("nis2-tr-version", "Export format version", treatment.header.exportVersion, "text", false);

      methInput.addEventListener("input", function () { treatment.header.methodology = methInput.value; persist(); });
      scopeInput.addEventListener("input", function () { treatment.header.scope = scopeInput.value; persist(); });
      dateInput.addEventListener("input", function () {
        treatment.header.assessmentDate = dateInput.value;
        if (!trimStr(treatment.signOff.nextReviewDue)) {
          treatment.signOff.nextReviewDue = suggestNextReviewDate(dateInput.value, opts.now);
        }
        persist();
      });
      verInput.addEventListener("input", function () { treatment.header.exportVersion = verInput.value; persist(); });

      headerCard.appendChild(headerGrid);
      host.appendChild(headerCard);

      // Summary & soft warning banner
      summaryHost = el(doc, "div", "nis2-tr-summary");
      host.appendChild(summaryHost);
      warningBanner = el(doc, "div", "nis2-tr-warning-banner");
      warningBanner.setAttribute("role", "status");
      warningBanner.setAttribute("hidden", "");
      host.appendChild(warningBanner);

      // 2. Treatment table (one row per gap)
      var tableCard = el(doc, "section", "nis2-tr-card");
      tableCard.appendChild(el(doc, "h2", "nis2-tr-section-title", "2. Gap Treatment Decisions (" + extracted.gaps.length + " below target L" + extracted.target.toFixed(1) + ")"));

      if (extracted.gaps.length === 0) {
        tableCard.appendChild(el(doc, "p", "nis2-tr-muted", "All scored applicable controls currently meet or exceed the target baseline."));
      } else {
        var tableWrap = el(doc, "div", "nis2-tr-table-wrap");
        var table = el(doc, "table", "nis2-tr-table");
        var thead = doc.createElement("thead");
        var headRow = doc.createElement("tr");
        var cols = [
          "Question",
          "Score -> Target",
          "Decision",
          "Risk Statement",
          "Compensating Controls",
          "Owner",
          "Due / Review Date",
          "Approver & Date"
        ];
        for (var ci = 0; ci < cols.length; ci++) {
          var th = el(doc, "th", "", cols[ci]);
          th.setAttribute("scope", "col");
          headRow.appendChild(th);
        }
        thead.appendChild(headRow);
        table.appendChild(thead);

        var tbody = doc.createElement("tbody");
        for (var gi = 0; gi < extracted.gaps.length; gi++) {
          (function (gap) {
            var existingEntry = treatment.entries[gap.id] || null;
            var initialRisk = existingEntry ? existingEntry.riskStatement : (gap.notes || "");
            var trRow = el(doc, "tr", "nis2-tr-row");
            trRow.setAttribute("data-question-id", gap.id);

            // Col 1: Question
            var tdQ = el(doc, "td", "nis2-tr-col-q");
            tdQ.appendChild(el(doc, "div", "nis2-tr-ref", gap.enisaRef || gap.id));
            tdQ.appendChild(el(doc, "div", "nis2-tr-qtitle", gap.title));
            var warnBox = el(doc, "div", "nis2-tr-row-warn");
            warnBox.setAttribute("hidden", "");
            tdQ.appendChild(warnBox);
            trRow.appendChild(tdQ);

            // Col 2: Score -> Target
            var tdS = el(doc, "td", "nis2-tr-col-score");
            tdS.appendChild(el(doc, "span", "nis2-tr-score-badge", "L" + gap.score + " -> L" + gap.target.toFixed(1)));
            trRow.appendChild(tdS);

            // Col 3: Decision
            var tdD = el(doc, "td", "nis2-tr-col-dec");
            var sel = doc.createElement("select");
            sel.setAttribute("aria-label", "Decision for " + (gap.enisaRef || gap.id));
            for (var di = 0; di < DECISIONS.length; di++) {
              var optEl = el(doc, "option", "", DECISION_LABELS[DECISIONS[di]]);
              optEl.value = DECISIONS[di];
              sel.appendChild(optEl);
            }
            sel.value = existingEntry ? existingEntry.decision : "";
            tdD.appendChild(sel);
            trRow.appendChild(tdD);

            // Col 4: Risk Statement
            var tdR = el(doc, "td", "nis2-tr-col-text");
            var riskArea = doc.createElement("textarea");
            riskArea.setAttribute("rows", "3");
            riskArea.setAttribute("aria-label", "Risk statement for " + (gap.enisaRef || gap.id));
            riskArea.setAttribute("placeholder", "Describe the residual risk...");
            riskArea.value = initialRisk;
            tdR.appendChild(riskArea);
            trRow.appendChild(tdR);

            // Col 5: Compensating Controls
            var tdC = el(doc, "td", "nis2-tr-col-text");
            var compArea = doc.createElement("textarea");
            compArea.setAttribute("rows", "3");
            compArea.setAttribute("aria-label", "Compensating controls for " + (gap.enisaRef || gap.id));
            compArea.setAttribute("placeholder", "Existing mitigations or guardrails...");
            compArea.value = existingEntry ? existingEntry.compensatingControls : "";
            tdC.appendChild(compArea);
            trRow.appendChild(tdC);

            // Col 6: Owner
            var tdO = el(doc, "td", "nis2-tr-col-owner");
            var ownerInp = doc.createElement("input");
            ownerInp.setAttribute("type", "text");
            ownerInp.setAttribute("aria-label", "Owner for " + (gap.enisaRef || gap.id));
            ownerInp.setAttribute("placeholder", "Name / role");
            ownerInp.value = existingEntry ? existingEntry.owner : "";
            tdO.appendChild(ownerInp);
            trRow.appendChild(tdO);

            // Col 7: Due / Review Date
            var tdDue = el(doc, "td", "nis2-tr-col-date");
            var dueInp = doc.createElement("input");
            dueInp.setAttribute("type", "date");
            dueInp.setAttribute("aria-label", "Due or review date for " + (gap.enisaRef || gap.id));
            dueInp.value = existingEntry ? existingEntry.dueDate : "";
            tdDue.appendChild(dueInp);
            trRow.appendChild(tdDue);

            // Col 8: Approver + Approval Date
            var tdApp = el(doc, "td", "nis2-tr-col-approver");
            var appInp = doc.createElement("input");
            appInp.setAttribute("type", "text");
            appInp.setAttribute("aria-label", "Approver for " + (gap.enisaRef || gap.id));
            appInp.setAttribute("placeholder", "Approver name");
            appInp.value = existingEntry ? existingEntry.approver : "";
            var appDateInp = doc.createElement("input");
            appDateInp.setAttribute("type", "date");
            appDateInp.setAttribute("aria-label", "Approval date for " + (gap.enisaRef || gap.id));
            appDateInp.value = existingEntry ? existingEntry.approvalDate : "";
            tdApp.appendChild(appInp);
            tdApp.appendChild(appDateInp);
            trRow.appendChild(tdApp);

            function syncRow() {
              var entry = ensureEntry(treatment, gap.id, initialRisk);
              entry.decision = sel.value;
              entry.riskStatement = riskArea.value;
              entry.compensatingControls = compArea.value;
              entry.owner = ownerInp.value;
              entry.dueDate = dueInp.value;
              entry.approver = appInp.value;
              entry.approvalDate = appDateInp.value;
              var warns = validateEntry(entry);
              if (warns.length > 0) {
                warnBox.textContent = warns.join(" · ");
                warnBox.removeAttribute("hidden");
                trRow.setAttribute("data-invalid", "true");
              } else {
                warnBox.textContent = "";
                warnBox.setAttribute("hidden", "");
                trRow.removeAttribute("data-invalid");
              }
              updateSummary();
              persist();
            }

            // Show initial validation state without overwriting untouched rows
            if (existingEntry) {
              var initWarns = validateEntry(existingEntry);
              if (initWarns.length > 0) {
                warnBox.textContent = initWarns.join(" · ");
                warnBox.removeAttribute("hidden");
                trRow.setAttribute("data-invalid", "true");
              }
            }

            sel.addEventListener("change", syncRow);
            riskArea.addEventListener("input", syncRow);
            compArea.addEventListener("input", syncRow);
            ownerInp.addEventListener("input", syncRow);
            dueInp.addEventListener("input", syncRow);
            appInp.addEventListener("input", syncRow);
            appDateInp.addEventListener("input", syncRow);

            tbody.appendChild(trRow);
          })(extracted.gaps[gi]);
        }
        table.appendChild(tbody);
        tableWrap.appendChild(table);
        tableCard.appendChild(tableWrap);
      }
      host.appendChild(tableCard);

      // 3. Read-only N/A justifications table
      if (extracted.naItems.length > 0) {
        var naCard = el(doc, "section", "nis2-tr-card");
        naCard.appendChild(el(doc, "h2", "nis2-tr-section-title", "3. Excluded Controls (Not Applicable — Read-Only)"));
        var naTable = el(doc, "table", "nis2-tr-table nis2-tr-na-table");
        var naThead = doc.createElement("thead");
        var naHr = doc.createElement("tr");
        ["Question", "Domain", "Recorded N/A Justification"].forEach(function (lbl) {
          var th = el(doc, "th", "", lbl);
          th.setAttribute("scope", "col");
          naHr.appendChild(th);
        });
        naThead.appendChild(naHr);
        naTable.appendChild(naThead);
        var naTbody = doc.createElement("tbody");
        for (var ni = 0; ni < extracted.naItems.length; ni++) {
          var na = extracted.naItems[ni];
          var nr = doc.createElement("tr");
          nr.appendChild(el(doc, "td", "", (na.enisaRef ? na.enisaRef + " — " : "") + na.title));
          nr.appendChild(el(doc, "td", "", na.domainTitle));
          nr.appendChild(el(doc, "td", "", trimStr(na.naJustification) || "No justification recorded"));
          naTbody.appendChild(nr);
        }
        naTable.appendChild(naTbody);
        naCard.appendChild(naTable);
        host.appendChild(naCard);
      }

      // 4. Sign-off block
      var signCard = el(doc, "section", "nis2-tr-card nis2-tr-signoff-card");
      var signNum = extracted.naItems.length > 0 ? "4." : "3.";
      signCard.appendChild(el(doc, "h2", "nis2-tr-section-title", signNum + " Management Sign-Off"));
      var signGrid = el(doc, "div", "nis2-tr-form-grid");

      function addSignField(id, labelText, value, type, placeholder) {
        var wrap = el(doc, "div", "nis2-tr-field");
        var lbl = el(doc, "label", "", labelText);
        lbl.setAttribute("for", id);
        var inp = doc.createElement("input");
        inp.setAttribute("id", id);
        inp.setAttribute("type", type);
        if (placeholder) {
          inp.setAttribute("placeholder", placeholder);
        }
        inp.value = value || "";
        wrap.appendChild(lbl);
        wrap.appendChild(inp);
        signGrid.appendChild(wrap);
        return inp;
      }

      var approverNameInp = addSignField("nis2-tr-sign-approver", "Management approver (name & title)", treatment.signOff.approverName, "text", "e.g. Jane Doe, CISO / VP Engineering");
      var sigInp = addSignField("nis2-tr-sign-sig", "Signature (typed name counts as approval record)", treatment.signOff.signature, "text", "Type full name to record sign-off");
      var signDateInp = addSignField("nis2-tr-sign-date", "Approval date", treatment.signOff.approvalDate, "date", "");
      var nextRevInp = addSignField("nis2-tr-sign-review", "Next review due (auto-suggested +12 months)", treatment.signOff.nextReviewDue, "date", "");

      approverNameInp.addEventListener("input", function () { treatment.signOff.approverName = approverNameInp.value; persist(); });
      sigInp.addEventListener("input", function () { treatment.signOff.signature = sigInp.value; persist(); });
      signDateInp.addEventListener("input", function () {
        treatment.signOff.approvalDate = signDateInp.value;
        if (trimStr(signDateInp.value)) {
          treatment.signOff.nextReviewDue = suggestNextReviewDate(signDateInp.value, opts.now);
          nextRevInp.value = treatment.signOff.nextReviewDue;
        }
        persist();
      });
      nextRevInp.addEventListener("input", function () { treatment.signOff.nextReviewDue = nextRevInp.value; persist(); });

      signCard.appendChild(signGrid);
      host.appendChild(signCard);

      updateSummary();
    }

    renderAll();

    return {
      getState: function () { return state; },
      getTreatment: function () { return treatment; },
      refresh: renderAll
    };
  }

  NIS2.treatment = {
    DECISIONS: DECISIONS,
    DECISION_LABELS: DECISION_LABELS,
    DEFAULT_METHODOLOGY: DEFAULT_METHODOLOGY,
    suggestNextReviewDate: suggestNextReviewDate,
    defaultTreatment: defaultTreatment,
    extractGapsAndNa: extractGapsAndNa,
    validateEntry: validateEntry,
    summarizeTreatment: summarizeTreatment,
    buildTreatmentMarkdown: buildTreatmentMarkdown,
    renderTreatmentPage: renderTreatmentPage
  };
})(typeof window !== "undefined" ? window : globalThis);

if (typeof module !== "undefined") {
  module.exports = (typeof window !== "undefined" ? window : globalThis).NIS2;
}
