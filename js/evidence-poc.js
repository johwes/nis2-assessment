/* evidence-poc.js: Automated Compliance Evidence Viewer (Gemara / OSCAL PoC). */
/* Classic script (SPEC 2.5): exposes window.NIS2.evidencePoc, no fetch, no ES modules, textContent only. */
(function (root) {
  "use strict";

  var NIS2 = root.NIS2 || (root.NIS2 = {});
  var activeChart = null;
  var activeReport = null;
  var activePreviewMode = "markdown";

  // Vendor-neutral built-in demo payloads (Tabs 1-2 stay vendor-neutral;
  // importing a live JSON from compliance-poc/evaluate.sh renders real scan data).
  var SAMPLE_REPORTS = {
    "app-gap": {
      schemaVersion: "1.0.0",
      format: "nis2-gemara-evidence-poc",
      catalogRef: "compliance-poc/gemara/container-controls.yaml",
      guidanceRef: "compliance-poc/gemara/enisa-nis2-guidance.yaml",
      evaluatedAt: "2026-12-08T08:35:00Z",
      target: {
        image: "registry.example.org/apps/nis2-web:latest",
        digest: "sha256:0c8f98b31cb0f9ea9a4c3eb38c85509115b8b23e10d940afe833b8bf7a810db4",
        created: "2026-12-08T08:15:00Z",
        appSource: "https://git.example.org/platform/nis2-web",
        appRevision: "975105cc04c6",
        baseVendor: "Commercial Enterprise OS Vendor"
      },
      summary: { pass: 5, warn: 0, fail: 1, notApplicable: 0, total: 6 },
      controls: [
        { id: "NIS2-SC-01", title: "OCI Source & Revision Traceability", enisaRefs: ["6.2", "12.4"], status: "PASS", summary: "OCI source and commit revision labels present." },
        { id: "NIS2-SC-02", title: "Attached SBOM Attestation", enisaRefs: ["12.4"], status: "PASS", summary: "OCI index includes an in-toto SPDX SBOM attestation." },
        { id: "NIS2-SC-03", title: "Attached SLSA Build Provenance Attestation", enisaRefs: ["6.2"], status: "PASS", summary: "OCI index includes an in-toto SLSA v1 build provenance attestation." },
        { id: "NIS2-SC-04", title: "Signed OS Packages & Accountable Supplier", enisaRefs: ["5.1", "6.6"], status: "PASS", summary: "231 OS packages signed by a single commercial OS vendor (2 GPG key entries)." },
        { id: "NIS2-SC-05", title: "Embedded CPE / Content-Set Metadata", enisaRefs: ["6.6", "6.10"], status: "PASS", summary: "Embedded content-set / CPE metadata present for accurate CSAF/VEX CVE matching." },
        { id: "NIS2-SC-06", title: "App-Layer / Vendored Library SBOM Coverage", enisaRefs: ["12.4", "6.10"], status: "FAIL", summary: "Vendored library /var/www/html/vendor/chart.umd.min.js is outside the OS package DB and missing from an application SBOM." }
      ]
    },
    "app-pass": {
      schemaVersion: "1.0.0",
      format: "nis2-gemara-evidence-poc",
      catalogRef: "compliance-poc/gemara/container-controls.yaml",
      guidanceRef: "compliance-poc/gemara/enisa-nis2-guidance.yaml",
      evaluatedAt: "2026-12-08T08:36:00Z",
      target: {
        image: "registry.example.org/apps/nis2-web:latest (+ CycloneDX app SBOM)",
        digest: "sha256:0c8f98b31cb0f9ea9a4c3eb38c85509115b8b23e10d940afe833b8bf7a810db4",
        created: "2026-12-08T08:15:00Z",
        appSource: "https://git.example.org/platform/nis2-web",
        appRevision: "975105cc04c6",
        baseVendor: "Commercial Enterprise OS Vendor"
      },
      summary: { pass: 6, warn: 0, fail: 0, notApplicable: 0, total: 6 },
      controls: [
        { id: "NIS2-SC-01", title: "OCI Source & Revision Traceability", enisaRefs: ["6.2", "12.4"], status: "PASS", summary: "OCI source and commit revision labels present." },
        { id: "NIS2-SC-02", title: "Attached SBOM Attestation", enisaRefs: ["12.4"], status: "PASS", summary: "OCI index includes an in-toto SPDX SBOM attestation." },
        { id: "NIS2-SC-03", title: "Attached SLSA Build Provenance Attestation", enisaRefs: ["6.2"], status: "PASS", summary: "OCI index includes an in-toto SLSA v1 build provenance attestation." },
        { id: "NIS2-SC-04", title: "Signed OS Packages & Accountable Supplier", enisaRefs: ["5.1", "6.6"], status: "PASS", summary: "231 OS packages signed by a single commercial OS vendor (2 GPG key entries)." },
        { id: "NIS2-SC-05", title: "Embedded CPE / Content-Set Metadata", enisaRefs: ["6.6", "6.10"], status: "PASS", summary: "Embedded content-set / CPE metadata present for accurate CSAF/VEX CVE matching." },
        { id: "NIS2-SC-06", title: "App-Layer / Vendored Library SBOM Coverage", enisaRefs: ["12.4", "6.10"], status: "PASS", summary: "Vendored library chart.umd.min.js (SHA-256 3f288f4f2688...) declared and hash-verified in vendor-sbom.cdx.json." }
      ]
    },
    "community-base": {
      schemaVersion: "1.0.0",
      format: "nis2-gemara-evidence-poc",
      catalogRef: "compliance-poc/gemara/container-controls.yaml",
      guidanceRef: "compliance-poc/gemara/enisa-nis2-guidance.yaml",
      evaluatedAt: "2026-12-08T08:36:00Z",
      target: {
        image: "registry.example.org/community/el9-base:9",
        digest: "sha256:03303863808e9cd79f0c58c833db3e5f9cde9f2abe16804a267b05dc54af86e4",
        created: "2026-11-13T00:29:55Z",
        appSource: "https://git.community.example.org/base-image/branch/9",
        appRevision: null,
        baseVendor: "Community Enterprise Rebuild Foundation"
      },
      summary: { pass: 1, warn: 2, fail: 2, notApplicable: 1, total: 6 },
      controls: [
        { id: "NIS2-SC-01", title: "OCI Source & Revision Traceability", enisaRefs: ["6.2", "12.4"], status: "WARN", summary: "Partial VCS metadata only (source branch present, no immutable commit revision)." },
        { id: "NIS2-SC-02", title: "Attached SBOM Attestation", enisaRefs: ["12.4"], status: "PASS", summary: "OCI index includes an SPDX SBOM attestation." },
        { id: "NIS2-SC-03", title: "Attached SLSA Build Provenance Attestation", enisaRefs: ["6.2"], status: "FAIL", summary: "Attestation manifest carries SPDX SBOM only — NO SLSA build provenance predicate." },
        { id: "NIS2-SC-04", title: "Signed OS Packages & Accountable Supplier", enisaRefs: ["5.1", "6.6"], status: "WARN", summary: "146 OS packages from a community rebuild (no commercial SLA) — document NIS2 5.1 risk assessment & patch plan." },
        { id: "NIS2-SC-05", title: "Embedded CPE / Content-Set Metadata", enisaRefs: ["6.6", "6.10"], status: "FAIL", summary: "No embedded buildinfo / CPE content-sets found — scanners fall back to generic version matching." },
        { id: "NIS2-SC-06", title: "App-Layer / Vendored Library SBOM Coverage", enisaRefs: ["12.4", "6.10"], status: "NOT_APPLICABLE", summary: "Bare OS base image — no vendored application JS files detected." }
      ]
    }
  };

  function el(doc, tag, className, text) {
    var node = doc.createElement(tag);
    if (className) {
      node.className = className;
    }
    if (text !== undefined && text !== null) {
      node.textContent = String(text);
    }
    return node;
  }

  function clearNode(node) {
    while (node.firstChild) {
      node.removeChild(node.firstChild);
    }
  }

  function findPropValue(props, name) {
    if (!Array.isArray(props)) {
      return "";
    }
    for (var i = 0; i < props.length; i++) {
      if (props[i] && props[i].name === name && props[i].value !== undefined) {
        return String(props[i].value);
      }
    }
    return "";
  }

  function mapOscalState(state, props) {
    var s = String(state || "").toLowerCase();
    var propState = findPropValue(props, "status").toLowerCase();
    if (propState === "warn" || propState === "warning") {
      return "WARN";
    }
    if (s === "satisfied" || s === "pass") {
      return "PASS";
    }
    if (s === "not-satisfied" || s === "fail") {
      return "FAIL";
    }
    if (s === "warn" || s === "warning") {
      return "WARN";
    }
    return "NOT_APPLICABLE";
  }

  // Accepts either our Gemara PoC JSON ({ controls: [...] }) OR a standard
  // NIST OSCAL assessment-results JSON ({ "assessment-results": { ... } })
  // as emitted by ComplyTime (complyctl). Returns a normalised report or null.
  function normalizeReport(raw) {
    if (!raw || typeof raw !== "object") {
      return null;
    }
    if (Array.isArray(raw.controls)) {
      return raw;
    }
    var ar = raw["assessment-results"];
    if (!ar || typeof ar !== "object" || !Array.isArray(ar.results)) {
      return null;
    }
    var meta = ar.metadata || {};
    var firstRes = ar.results[0] || {};
    var findings = Array.isArray(firstRes.findings) ? firstRes.findings : [];
    var controls = [];
    for (var i = 0; i < findings.length; i++) {
      var f = findings[i] || {};
      var tgt = f.target || {};
      var st = tgt.status || {};
      var enisaProp = findPropValue(f.props, "enisa-refs") || findPropValue(f.props, "enisa-ref");
      var refs = enisaProp ? enisaProp.split(/\s*,\s*/).filter(Boolean) : [];
      controls.push({
        id: String(tgt["target-id"] || f.uuid || ("OSCAL-" + (i + 1))),
        title: String(f.title || tgt.title || "OSCAL Finding"),
        enisaRefs: refs,
        status: mapOscalState(st.state, f.props),
        summary: String(f.description || st.reason || "")
      });
    }
    return {
      schemaVersion: String(meta["oscal-version"] || "1.1.2"),
      format: "oscal-assessment-results",
      catalogRef: String(firstRes.title || "OSCAL Assessment Plan"),
      guidanceRef: String(meta.title || "NIST OSCAL assessment-results"),
      evaluatedAt: String(firstRes.start || meta["last-modified"] || ""),
      target: {
        image: String(findPropValue(firstRes.props, "target-image") || findPropValue(meta.props, "target") || firstRes.title || meta.title || "OSCAL Target"),
        digest: String(findPropValue(firstRes.props, "target-digest") || ""),
        baseVendor: String(findPropValue(firstRes.props, "base-vendor") || ""),
        appSource: findPropValue(firstRes.props, "app-source") || null,
        appRevision: findPropValue(firstRes.props, "app-revision") || null
      },
      summary: recomputeSummary(controls),
      controls: controls,
      rawOscal: raw
    };
  }

  function recomputeSummary(controls) {
    var s = { pass: 0, warn: 0, fail: 0, notApplicable: 0, total: controls.length };
    for (var i = 0; i < controls.length; i++) {
      var st = String(controls[i].status || "").toUpperCase();
      if (st === "PASS") {
        s.pass++;
      } else if (st === "WARN") {
        s.warn++;
      } else if (st === "FAIL") {
        s.fail++;
      } else {
        s.notApplicable++;
      }
    }
    return s;
  }

  function reportToMarkdown(report) {
    var t = report.target || {};
    var s = report.summary || recomputeSummary(report.controls || []);
    var lines = [];
    lines.push("# NIS2 Automated Supply-Chain Evidence Report (Gemara PoC)");
    lines.push("");
    lines.push("- **Target image:** `" + (t.image || "unknown") + "`");
    if (t.digest) {
      lines.push("- **Digest:** `" + t.digest + "`");
    }
    if (report.evaluatedAt) {
      lines.push("- **Evaluated at:** `" + report.evaluatedAt + "`");
    }
    if (t.baseVendor) {
      lines.push("- **Base vendor:** " + t.baseVendor);
    }
    lines.push("- **Summary:** **" + s.pass + " PASS** | **" + s.warn + " WARN** | **" + s.fail + " FAIL** | **" + s.notApplicable + " N/A**");
    lines.push("");
    lines.push("| Control | ENISA | Status | Evidence Summary |");
    lines.push("|---|---|---|---|");
    var ctrls = report.controls || [];
    for (var i = 0; i < ctrls.length; i++) {
      var c = ctrls[i];
      var refs = Array.isArray(c.enisaRefs) ? c.enisaRefs.join(", ") : "";
      lines.push("| **" + c.id + "** " + c.title + " | " + refs + " | **" + c.status + "** | " + c.summary + " |");
    }
    lines.push("");
    lines.push("> *Adapted from ENISA Technical Implementation Guidance v1.0 (June 2025), CC BY 4.0. Indicative technical evidence only.*");
    return lines.join("\n");
  }

  function downloadText(doc, filename, content, mime) {
    try {
      var blob = new Blob([content], { type: mime || "text/plain;charset=utf-8" });
      var url = URL.createObjectURL(blob);
      var a = doc.createElement("a");
      a.setAttribute("href", url);
      a.setAttribute("download", filename);
      doc.body.appendChild(a);
      a.click();
      doc.body.removeChild(a);
      setTimeout(function () {
        URL.revokeObjectURL(url);
      }, 1000);
    } catch (err) {
      // Ignore download errors in headless/non-DOM environments.
    }
  }

  function copyText(text, statusNode) {
    if (typeof navigator !== "undefined" && navigator.clipboard && typeof navigator.clipboard.writeText === "function") {
      navigator.clipboard.writeText(text).then(function () {
        if (statusNode) {
          statusNode.textContent = "Copied to clipboard.";
        }
      }, function () {
        if (statusNode) {
          statusNode.textContent = "Clipboard unavailable — select and copy from the box below.";
        }
      });
    } else if (statusNode) {
      statusNode.textContent = "Clipboard unavailable — select and copy from the box below.";
    }
  }

  function renderChart(canvas, summary) {
    if (activeChart && typeof activeChart.destroy === "function") {
      activeChart.destroy();
      activeChart = null;
    }
    if (!canvas || typeof root.Chart !== "function") {
      return;
    }
    var ctx = canvas.getContext("2d");
    if (!ctx) {
      return;
    }
    activeChart = new root.Chart(ctx, {
      type: "doughnut",
      data: {
        labels: ["PASS", "WARN", "FAIL", "N/A"],
        datasets: [{
          data: [summary.pass, summary.warn, summary.fail, summary.notApplicable],
          backgroundColor: ["#15803d", "#b45309", "#b91c1c", "#64748b"],
          borderColor: "#ffffff",
          borderWidth: 2
        }]
      },
      options: {
        responsive: true,
        maintainAspectRatio: true,
        cutout: "60%",
        plugins: {
          legend: {
            position: "bottom",
            labels: { boxWidth: 12, padding: 12 }
          }
        }
      }
    });
  }

  function renderReport(doc, bodyEl, report) {
    clearNode(bodyEl);
    activeReport = report;
    if (!report || !Array.isArray(report.controls)) {
      bodyEl.appendChild(el(doc, "p", "nis2-ev-empty", "Import an evidence JSON file generated by compliance-poc/evaluate.sh, or click a sample button above to preview machine-readable vs. human-readable NIS2 technical evidence."));
      return;
    }

    var summary = report.summary || recomputeSummary(report.controls);
    var target = report.target || {};

    // Top grid: Chart.js doughnut on left, target metadata + KPI pills on right
    var topGrid = el(doc, "div", "nis2-ev-top");

    var chartBox = el(doc, "div", "nis2-ev-chart-box");
    var canvas = doc.createElement("canvas");
    canvas.setAttribute("aria-label", "Automated compliance evidence status breakdown");
    canvas.setAttribute("role", "img");
    chartBox.appendChild(canvas);
    topGrid.appendChild(chartBox);

    var metaBox = el(doc, "div", "nis2-ev-meta");
    var pills = el(doc, "div", "nis2-ev-pills");
    pills.appendChild(el(doc, "span", "nis2-ev-pill nis2-ev-pass", summary.pass + " PASS"));
    pills.appendChild(el(doc, "span", "nis2-ev-pill nis2-ev-warn", summary.warn + " WARN"));
    pills.appendChild(el(doc, "span", "nis2-ev-pill nis2-ev-fail", summary.fail + " FAIL"));
    if (summary.notApplicable > 0) {
      pills.appendChild(el(doc, "span", "nis2-ev-pill nis2-ev-na", summary.notApplicable + " N/A"));
    }
    metaBox.appendChild(pills);

    var dl = el(doc, "dl", "nis2-ev-dl");
    var rows = [
      ["Target image", target.image || "—"],
      ["Digest", target.digest || "—"],
      ["Base vendor", target.baseVendor || "—"],
      ["Source", target.appSource ? (target.appSource + (target.appRevision ? " @ " + String(target.appRevision).slice(0, 12) : "")) : "—"],
      ["Evaluated at", report.evaluatedAt || "—"],
      ["Catalog", (report.catalogRef || "Gemara L2") + " → " + (report.guidanceRef || "ENISA L1")]
    ];
    for (var r = 0; r < rows.length; r++) {
      dl.appendChild(el(doc, "dt", "", rows[r][0]));
      dl.appendChild(el(doc, "dd", "", rows[r][1]));
    }
    metaBox.appendChild(dl);
    topGrid.appendChild(metaBox);
    bodyEl.appendChild(topGrid);

    renderChart(canvas, summary);

    // Control-by-control evidence table
    var tableWrap = el(doc, "div", "nis2-ev-table-wrap");
    var table = el(doc, "table", "nis2-ev-table");
    var thead = doc.createElement("thead");
    var headRow = doc.createElement("tr");
    var cols = ["Control", "ENISA", "Status", "Evidence"];
    for (var ci = 0; ci < cols.length; ci++) {
      headRow.appendChild(el(doc, "th", "", cols[ci]));
    }
    thead.appendChild(headRow);
    table.appendChild(thead);

    var tbody = doc.createElement("tbody");
    for (var i = 0; i < report.controls.length; i++) {
      var c = report.controls[i];
      var tr = doc.createElement("tr");

      var tdCtrl = doc.createElement("td");
      tdCtrl.appendChild(el(doc, "strong", "", c.id));
      tdCtrl.appendChild(doc.createTextNode(" — " + (c.title || "")));
      tr.appendChild(tdCtrl);

      var refsText = Array.isArray(c.enisaRefs) ? c.enisaRefs.join(", ") : "";
      tr.appendChild(el(doc, "td", "", refsText));

      var st = String(c.status || "NOT_APPLICABLE").toUpperCase();
      var badgeCls = "nis2-ev-badge ";
      if (st === "PASS") {
        badgeCls += "nis2-ev-pass";
      } else if (st === "WARN") {
        badgeCls += "nis2-ev-warn";
      } else if (st === "FAIL") {
        badgeCls += "nis2-ev-fail";
      } else {
        badgeCls += "nis2-ev-na";
      }
      var tdSt = doc.createElement("td");
      tdSt.appendChild(el(doc, "span", badgeCls, st));
      tr.appendChild(tdSt);

      tr.appendChild(el(doc, "td", "", c.summary || ""));
      tbody.appendChild(tr);
    }
    table.appendChild(tbody);
    tableWrap.appendChild(table);
    bodyEl.appendChild(tableWrap);

    // Dual-format showcase: Human-Readable Markdown vs Machine-Readable JSON
    var previewSection = el(doc, "div", "nis2-ev-preview");
    var previewBar = el(doc, "div", "nis2-ev-preview-bar");
    var btnMd = el(doc, "button", "nis2-ev-tab", "Human-Readable Markdown");
    btnMd.setAttribute("type", "button");
    var btnJson = el(doc, "button", "nis2-ev-tab", "Machine-Readable JSON (Gemara / OSCAL PoC)");
    btnJson.setAttribute("type", "button");
    var btnCopy = el(doc, "button", "nis2-ev-action", "Copy");
    btnCopy.setAttribute("type", "button");
    var btnDl = el(doc, "button", "nis2-ev-action", "Download");
    btnDl.setAttribute("type", "button");
    var copyStatus = el(doc, "span", "nis2-ev-status", "");
    copyStatus.setAttribute("aria-live", "polite");

    previewBar.appendChild(btnMd);
    previewBar.appendChild(btnJson);
    previewBar.appendChild(btnCopy);
    previewBar.appendChild(btnDl);
    previewBar.appendChild(copyStatus);
    previewSection.appendChild(previewBar);

    var pre = el(doc, "pre", "nis2-ev-code", "");
    previewSection.appendChild(pre);
    bodyEl.appendChild(previewSection);

    function syncPreview() {
      if (activePreviewMode === "json") {
        btnJson.setAttribute("aria-pressed", "true");
        btnMd.setAttribute("aria-pressed", "false");
        pre.textContent = JSON.stringify(report, null, 2);
      } else {
        btnMd.setAttribute("aria-pressed", "true");
        btnJson.setAttribute("aria-pressed", "false");
        pre.textContent = reportToMarkdown(report);
      }
    }

    btnMd.addEventListener("click", function () {
      activePreviewMode = "markdown";
      copyStatus.textContent = "";
      syncPreview();
    });
    btnJson.addEventListener("click", function () {
      activePreviewMode = "json";
      copyStatus.textContent = "";
      syncPreview();
    });
    btnCopy.addEventListener("click", function () {
      copyText(pre.textContent, copyStatus);
    });
    btnDl.addEventListener("click", function () {
      if (activePreviewMode === "json") {
        downloadText(doc, "nis2-evidence.json", JSON.stringify(report, null, 2), "application/json;charset=utf-8");
      } else {
        downloadText(doc, "nis2-evidence.md", reportToMarkdown(report), "text/markdown;charset=utf-8");
      }
    });

    syncPreview();
  }

  function mount(host, doc) {
    var d = doc || (typeof document !== "undefined" ? document : null);
    if (!host || !d) {
      return;
    }
    clearNode(host);

    var details = el(d, "details", "nis2-ev-card");
    details.setAttribute("id", "evidence-poc-panel");
    var summaryEl = el(d, "summary", "nis2-ev-summary", "Automated Technical Evidence (Gemara / OSCAL PoC) — Import JSON or Preview Live Samples");
    details.appendChild(summaryEl);

    var inner = el(d, "div", "nis2-ev-inner");
    inner.appendChild(el(d, "p", "nis2-ev-intro",
      "Bridges the technical supply-chain controls (ENISA 5.1, 6.2, 6.6, 6.10, 12.4) from self-assessment to automated machine evidence. Import either compliance-poc/evaluate.sh JSON or standard NIST OSCAL assessment-results JSON (e.g. from complyctl) — 100% offline via the browser File API."));

    var controlsBar = el(d, "div", "nis2-ev-controls");

    var fileLabel = el(d, "label", "nis2-ev-upload-btn", "Import Evidence / OSCAL JSON");
    var fileInput = d.createElement("input");
    fileInput.setAttribute("type", "file");
    fileInput.setAttribute("accept", ".json,application/json");
    fileInput.className = "nis2-ev-file-input";
    fileLabel.appendChild(fileInput);
    controlsBar.appendChild(fileLabel);

    var btnSampleGap = el(d, "button", "nis2-ev-sample-btn", "Sample: App with Vendored Gap (5/6)");
    btnSampleGap.setAttribute("type", "button");
    var btnSamplePass = el(d, "button", "nis2-ev-sample-btn", "Sample: App + SBOM Fix (6/6)");
    btnSamplePass.setAttribute("type", "button");
    var btnSampleComm = el(d, "button", "nis2-ev-sample-btn", "Sample: Community Rebuild Base (1/6)");
    btnSampleComm.setAttribute("type", "button");
    var btnClear = el(d, "button", "nis2-ev-clear-btn", "Clear");
    btnClear.setAttribute("type", "button");

    controlsBar.appendChild(btnSampleGap);
    controlsBar.appendChild(btnSamplePass);
    controlsBar.appendChild(btnSampleComm);
    controlsBar.appendChild(btnClear);
    inner.appendChild(controlsBar);

    var errMsg = el(d, "p", "nis2-ev-error", "");
    errMsg.setAttribute("role", "alert");
    inner.appendChild(errMsg);

    var bodyEl = el(d, "div", "nis2-ev-body");
    inner.appendChild(bodyEl);
    details.appendChild(inner);
    host.appendChild(details);

    fileInput.addEventListener("change", function () {
      errMsg.textContent = "";
      var file = fileInput.files && fileInput.files[0];
      if (!file) {
        return;
      }
      var reader = new FileReader();
      reader.onload = function () {
        try {
          var parsed = JSON.parse(String(reader.result || ""));
          var normalized = normalizeReport(parsed);
          if (!normalized) {
            errMsg.textContent = "Invalid JSON: expected either compliance-poc/evaluate.sh JSON (controls array) or NIST OSCAL assessment-results JSON.";
            return;
          }
          renderReport(d, bodyEl, normalized);
        } catch (parseErr) {
          errMsg.textContent = "Could not parse JSON file: " + String(parseErr && parseErr.message ? parseErr.message : parseErr);
        }
      };
      reader.onerror = function () {
        errMsg.textContent = "Failed to read file.";
      };
      reader.readAsText(file);
    });

    btnSampleGap.addEventListener("click", function () {
      errMsg.textContent = "";
      renderReport(d, bodyEl, SAMPLE_REPORTS["app-gap"]);
    });
    btnSamplePass.addEventListener("click", function () {
      errMsg.textContent = "";
      renderReport(d, bodyEl, SAMPLE_REPORTS["app-pass"]);
    });
    btnSampleComm.addEventListener("click", function () {
      errMsg.textContent = "";
      renderReport(d, bodyEl, SAMPLE_REPORTS["community-base"]);
    });
    btnClear.addEventListener("click", function () {
      errMsg.textContent = "";
      fileInput.value = "";
      if (activeChart && typeof activeChart.destroy === "function") {
        activeChart.destroy();
        activeChart = null;
      }
      renderReport(d, bodyEl, null);
    });

    renderReport(d, bodyEl, null);
  }

  function init() {
    if (typeof document === "undefined") {
      return;
    }
    var host = document.getElementById("evidence-poc-root");
    if (host) {
      mount(host, document);
    }
  }

  NIS2.evidencePoc = {
    mount: mount,
    normalizeReport: normalizeReport,
    reportToMarkdown: reportToMarkdown,
    SAMPLE_REPORTS: SAMPLE_REPORTS,
    init: init
  };

  if (typeof document !== "undefined") {
    document.addEventListener("DOMContentLoaded", init);
  }
})(typeof window !== "undefined" ? window : globalThis);

if (typeof module !== "undefined") {
  module.exports = typeof window !== "undefined" ? window.NIS2 : globalThis.NIS2;
}
