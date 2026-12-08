/* ref-arch.js: Tab 4 — Interactive NIS2 Reference Architecture & Guided Tour. */
/* Classic script (SPEC 2.5): exposes window.NIS2.refArch, no fetch, no ES modules, textContent only. */
(function (root) {
  "use strict";

  var NIS2 = root.NIS2 || (root.NIS2 = {});

  var STAGES = [
    {
      id: "lightwell",
      step: 1,
      column: "inputs",
      shortTitle: "Governed OSS Intake",
      stack: "Red Hat Lightwell · Trusted Libraries",
      tagline: "Trusted source of truth for 3rd-party open-source libraries",
      whatHappens:
        "Instead of developers pulling unvetted packages directly from public npm, PyPI, or Maven registries, application dependencies are consumed from governed, vetted repositories built from source with SLSA Level 3 provenance, SBOMs, and VEX/CSAF advisories.",
      governanceNote:
        "Directly addresses the #1 blind spot in modern app delivery: how open-source dependencies enter applications when a developer edits package.json, requirements.txt, or pom.xml.",
      capabilities: [
        "Red Hat Lightwell Validated, Remediated, and Predisclosure repository tiers for governed third-party OSS intake.",
        "Red Hat Trusted Libraries (Python) providing hardened, vetted library builds with provenance.",
        "Automated SBOM, VEX/CSAF, and SLSA Level 3 provenance emitted at intake so downstream scanners and Conforma can verify origin."
      ],
      enisaControls: [
        { ref: "5.1", qId: "5-1-supply-chain-policy", label: "Supply Chain Policy & FOSS Vetting" },
        { ref: "6.1", qId: "6-1-secure-acquisition", label: "Security in ICT Acquisition" },
        { ref: "6.6", qId: "6-6-patch-management", label: "Patching & Backported Fixes" },
        { ref: "6.9", qId: "6-9-malware-protection", label: "Malware & Supply-Chain Protection" }
      ],
      auditEvidence: [
        "Approved repository policy restricting CI builds to governed Lightwell / Trusted Libraries sources.",
        "Per-package SLSA Level 3 build provenance, SBOMs, and VEX/CSAF remediation records.",
        "Documented supplier SLA and vulnerability-handling posture instead of unvetted community pulls."
      ]
    },
    {
      id: "git-sot",
      step: 2,
      column: "inputs",
      shortTitle: "Git (Source of Truth)",
      stack: "Git · Branch Protection · PR Reviews · Signed Commits",
      tagline: "Governance, segregation of duties, and immutable audit trail",
      whatHappens:
        "Application code, Containerfiles, CI definitions, and Kubernetes/OpenShift GitOps manifests all live in Git. Branch protection blocks direct pushes to main, enforces mandatory peer review, requires passing CI checks, and records every approval with an immutable commit SHA.",
      governanceNote:
        "Git is where technical execution meets NIS2 governance: every production change has a named author, an independent reviewer (segregation of duties), a timestamp, and a linked ticket or rationale.",
      capabilities: [
        "Branch protection rules preventing unreviewed merges or self-approved production changes.",
        "Required pull-request peer reviews and automated status checks before merge.",
        "Signed commits and immutable git history linking every deployed container digest back to an exact commit."
      ],
      enisaControls: [
        { ref: "1.2", qId: "1-2-roles-responsibilities", label: "Accountability & Segregation of Duties" },
        { ref: "6.2", qId: "6-2-secure-development", label: "Secure Development & Version Control" },
        { ref: "6.4", qId: "6-4-change-maintenance", label: "Change Management & Approvals" },
        { ref: "12.4", qId: "12-4-asset-inventory", label: "Declarative Configuration Baseline" }
      ],
      auditEvidence: [
        "Branch-protection configuration export proving mandatory peer review and status-check enforcement.",
        "Pull-request audit logs showing author, independent approver, timestamp, and CI check results.",
        "OCI image revision label (org.opencontainers.image.revision) traceable to the exact signed git commit."
      ]
    },
    {
      id: "base-registry",
      step: 3,
      column: "inputs",
      shortTitle: "Base Images & Registry",
      stack: "Red Hat Hardened Images / UBI · Red Hat Quay · Clair",
      tagline: "Signed OS base layers, embedded CPE metadata, and immutable registry",
      whatHappens:
        "Applications build on commercially supported, Red Hat-signed container base images (Red Hat Hardened Images or UBI) carrying embedded CPE/content-set metadata (/usr/share/buildinfo/content-sets.json). Images are stored in Red Hat Quay with immutable digests, RBAC, and continuous Clair vulnerability scanning.",
      governanceNote:
        "Eliminates the fourth-party rebuild ambiguity of community clones: every OS RPM is signed by a single accountable supplier with commercial patch SLAs and authoritative CSAF 2.0 VEX feeds.",
      capabilities: [
        "Red Hat Hardened Images (minimal, hardened container bases) and UBI 9 with signed RPMs and embedded CPE manifests.",
        "Red Hat Quay enterprise registry with immutable tags/digests, repository RBAC, geo-replication, and audit logs.",
        "Integrated Clair vulnerability scanning using Red Hat CPE + CSAF/VEX data to reduce false positives on backported fixes."
      ],
      enisaControls: [
        { ref: "5.1", qId: "5-1-supply-chain-policy", label: "Accountable OS Supplier & SLA" },
        { ref: "6.2", qId: "6-2-secure-development", label: "Hardened Build Foundation" },
        { ref: "6.6", qId: "6-6-patch-management", label: "Timely OS Security Updates" },
        { ref: "6.10", qId: "6-10-vulnerability-disclosure", label: "Accurate CPE / VEX Scanning" },
        { ref: "12.4", qId: "12-4-asset-inventory", label: "Central Image & Digest Inventory" }
      ],
      auditEvidence: [
        "RPM vendor & GPG signature verification output plus embedded /usr/share/buildinfo/content-sets.json.",
        "Quay immutable image digest history, RBAC access logs, and Clair vulnerability scan reports.",
        "Red Hat CSAF 2.0 VEX advisories proving backported CVE triage status."
      ]
    },
    {
      id: "pipeline",
      step: 4,
      column: "build",
      shortTitle: "Trusted Application Pipeline",
      stack: "Advanced Developer Suite (Developer Hub) · RHTAS · Conforma",
      tagline: "Automated build, security tests, cryptographic signing, and policy gates",
      whatHappens:
        "Red Hat Advanced Developer Suite / Developer Hub (formerly RHTAP) provides golden-path CI templates that build the container image, run SAST/SCA/secret scans, generate SPDX/CycloneDX SBOMs and SLSA build provenance, sign artifacts with Red Hat Trusted Artifact Signer (RHTAS / Sigstore + Rekor), and evaluate Conforma policy-as-code gates before promotion.",
      governanceNote:
        "Turns written security policies into automated, non-bypassable CI gates: unsigned images, missing SBOMs, unapproved dependency sources, or failed security tests are blocked automatically before reaching production.",
      capabilities: [
        "Golden-path software templates in Red Hat Developer Hub / Advanced Developer Suite (formerly RHTAP) embedding security checks by default.",
        "Red Hat Trusted Artifact Signer (RHTAS) keyless Sigstore/Cosign signing backed by Fulcio CA and Rekor transparency log.",
        "Conforma policy-as-code verification of signatures, SBOMs, SLSA provenance, and test results at promotion time."
      ],
      enisaControls: [
        { ref: "6.2", qId: "6-2-secure-development", label: "Secure CI/CD & Build Provenance" },
        { ref: "6.4", qId: "6-4-change-maintenance", label: "Policy-Gated Promotion" },
        { ref: "6.5", qId: "6-5-security-testing", label: "Automated Security Testing" },
        { ref: "6.9", qId: "6-9-malware-protection", label: "Tamper-Evident Artifact Integrity" }
      ],
      auditEvidence: [
        "Immutable SLSA build provenance attestation linking builder identity, git commit, and base image digest.",
        "RHTAS cryptographic signatures and Rekor transparency-log entries for every released digest.",
        "Conforma policy evaluation reports showing pass/fail gate results prior to promotion."
      ]
    },
    {
      id: "tpa",
      step: 5,
      column: "verify",
      shortTitle: "SBOM & VEX Hub (TPA)",
      stack: "Red Hat Trusted Profile Analyzer (TPA)",
      tagline: "Continuous OS + application dependency inventory and VEX triage",
      whatHappens:
        "Every build publishes its CycloneDX/SPDX SBOM (covering both OS RPMs and application/vendored libraries) into Red Hat Trusted Profile Analyzer (TPA). TPA continuously correlates those SBOMs against Red Hat CSAF 2.0 and upstream VEX advisories.",
      governanceNote:
        "Closes the 'are we affected by this zero-day?' scramble: security and GRC teams can query every running service and transitive library in minutes and distinguish genuinely affected deployments from VEX-confirmed 'not_affected' ones.",
      capabilities: [
        "Centralized ingestion and storage of CycloneDX and SPDX SBOMs across all applications and base images.",
        "Continuous correlation against Red Hat CSAF 2.0 and upstream VEX advisories for low-noise triage.",
        "Cross-application blast-radius queries by package PURL, CVE ID, or licence."
      ],
      enisaControls: [
        { ref: "6.10", qId: "6-10-vulnerability-disclosure", label: "Vulnerability Triage & VEX" },
        { ref: "12.4", qId: "12-4-asset-inventory", label: "Complete Software Asset Inventory" }
      ],
      auditEvidence: [
        "Exportable CycloneDX/SPDX SBOM archive covering OS packages and application-layer libraries.",
        "Timestamped VEX/CSAF triage records showing why specific CVEs were prioritised or marked not_affected.",
        "Blast-radius reports demonstrating rapid CVE impact identification across production workloads."
      ]
    },
    {
      id: "runtime",
      step: 6,
      column: "verify",
      shortTitle: "GitOps & Production Runtime",
      stack: "OpenShift GitOps · OpenShift · RHACS",
      tagline: "Declarative deployment, admission enforcement, and runtime protection",
      whatHappens:
        "OpenShift GitOps (Argo CD) continuously reconciles production clusters to match the approved Git state — eliminating manual cluster drift and making rollback a repeatable, auditable git revert through the same reviewed path. At admission and runtime, OpenShift + Red Hat Advanced Cluster Security (RHACS) verify image signatures/policies, enforce network segmentation and restricted SCCs, and detect anomalous runtime behaviour.",
      governanceNote:
        "Closes the loop back to Git: nobody SSHs into production or applies ad-hoc kubectl edits. Desired state is reviewed in Git, verified at admission, enforced at runtime, and continuously monitored.",
      capabilities: [
        "OpenShift GitOps (Argo CD) declarative reconciliation, drift detection, and full deployment/rollback history.",
        "OpenShift restricted SCC (non-root UID), RBAC, and NetworkPolicy micro-segmentation by default.",
        "RHACS admission control (blocking unsigned/non-compliant images), compliance checks, and runtime threat detection."
      ],
      enisaControls: [
        { ref: "3.2", qId: "3-2-monitoring-logging", label: "Runtime Monitoring & Logging" },
        { ref: "6.4", qId: "6-4-change-maintenance", label: "Declarative GitOps Change Control" },
        { ref: "6.6", qId: "6-6-patch-management", label: "Controlled Rolling Updates" },
        { ref: "6.7", qId: "6-7-network-security", label: "Network Segmentation" },
        { ref: "11.1", qId: "11-1-access-policy", label: "Least-Privilege Access & SCCs" },
        { ref: "11.3", qId: "11-3-privileged-accounts", label: "Privileged Access Governance" }
      ],
      auditEvidence: [
        "OpenShift GitOps sync history proving production matches reviewed Git commits with zero manual drift.",
        "RHACS admission-controller logs verifying only signed, policy-compliant images were admitted.",
        "RHACS runtime alerts, OpenShift RBAC/SCC policies, and network-segmentation policy exports."
      ]
    }
  ];

  var activeStageIndex = 0;
  var mountedHost = null;
  var mountedDoc = null;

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

  // Read live survey responses and target level from NIS2.app (read-only).
  function readLiveGapContext() {
    var responses = null;
    var target = 3;
    try {
      if (NIS2.app) {
        if (NIS2.app.currentResponses && typeof NIS2.app.currentResponses === "object") {
          responses = NIS2.app.currentResponses;
        }
        if (typeof NIS2.app.currentTargetValue === "function") {
          var t = NIS2.app.currentTargetValue();
          if (typeof t === "number" && !isNaN(t)) {
            target = t;
          }
        }
      }
    } catch (err) {
      responses = null;
    }
    var answeredCount = 0;
    if (responses) {
      for (var k in responses) {
        if (Object.prototype.hasOwnProperty.call(responses, k)) {
          var r = responses[k];
          if (r && typeof r.score === "number" && !r.na) {
            answeredCount++;
          }
        }
      }
    }
    return { responses: responses, target: target, hasAnswers: answeredCount > 0 };
  }

  function stageGapStats(stage, ctx) {
    if (!ctx || !ctx.hasAnswers || !ctx.responses) {
      return { gaps: 0, met: 0, answered: 0, total: stage.enisaControls.length };
    }
    var gaps = 0;
    var met = 0;
    var answered = 0;
    for (var i = 0; i < stage.enisaControls.length; i++) {
      var qId = stage.enisaControls[i].qId;
      var resp = ctx.responses[qId];
      if (resp && typeof resp.score === "number" && !resp.na) {
        answered++;
        if (resp.score < ctx.target) {
          gaps++;
        } else {
          met++;
        }
      }
    }
    return { gaps: gaps, met: met, answered: answered, total: stage.enisaControls.length };
  }

  function buildNodeButton(doc, stage, index, ctx) {
    var isActive = index === activeStageIndex;
    var isVisited = index < activeStageIndex;
    var cls = "nis2-ra-node";
    if (isActive) {
      cls += " is-active";
    } else if (isVisited) {
      cls += " is-visited";
    }

    var btn = el(doc, "button", cls, "");
    btn.setAttribute("type", "button");
    btn.setAttribute("data-stage-id", stage.id);
    btn.setAttribute("aria-pressed", isActive ? "true" : "false");

    var topRow = el(doc, "span", "nis2-ra-node-top");
    topRow.appendChild(el(doc, "span", "nis2-ra-step-num", String(stage.step)));
    topRow.appendChild(el(doc, "span", "nis2-ra-node-title", stage.shortTitle));
    btn.appendChild(topRow);

    btn.appendChild(el(doc, "span", "nis2-ra-node-stack", stage.stack));

    var refsRow = el(doc, "span", "nis2-ra-node-refs");
    var refList = [];
    for (var i = 0; i < stage.enisaControls.length; i++) {
      refList.push(stage.enisaControls[i].ref);
    }
    refsRow.appendChild(el(doc, "span", "nis2-ra-ref-chip", "ENISA " + refList.join(" · ")));

    var stats = stageGapStats(stage, ctx);
    if (ctx.hasAnswers && stats.gaps > 0) {
      refsRow.appendChild(
        el(doc, "span", "nis2-ra-gap-chip", stats.gaps + (stats.gaps === 1 ? " gap" : " gaps"))
      );
    } else if (ctx.hasAnswers && stats.answered === stats.total && stats.total > 0) {
      refsRow.appendChild(el(doc, "span", "nis2-ra-met-chip", "On target"));
    } else if (ctx.hasAnswers && stats.answered > 0) {
      refsRow.appendChild(el(doc, "span", "nis2-ra-ref-chip", stats.answered + "/" + stats.total + " answered"));
    }
    btn.appendChild(refsRow);

    btn.addEventListener("click", function () {
      activeStageIndex = index;
      renderInto(doc, mountedHost);
    });

    return btn;
  }

  function renderDetailCard(doc, stage, ctx) {
    var card = el(doc, "article", "nis2-ra-detail");
    card.setAttribute("aria-live", "polite");

    var header = el(doc, "div", "nis2-ra-detail-head");
    var titleWrap = el(doc, "div", "");
    titleWrap.appendChild(el(doc, "p", "nis2-ra-detail-kicker", "Stage " + stage.step + " of " + STAGES.length + " · " + stage.stack));
    titleWrap.appendChild(el(doc, "h3", "nis2-ra-detail-title", stage.shortTitle + " — " + stage.tagline));
    header.appendChild(titleWrap);
    card.appendChild(header);

    // Plain-English explanation + governance callout
    var summaryGrid = el(doc, "div", "nis2-ra-detail-grid");

    var whatBox = el(doc, "div", "nis2-ra-box");
    whatBox.appendChild(el(doc, "h4", "", "What happens at this stage"));
    whatBox.appendChild(el(doc, "p", "", stage.whatHappens));
    summaryGrid.appendChild(whatBox);

    var govBox = el(doc, "div", "nis2-ra-box nis2-ra-box-gov");
    govBox.appendChild(el(doc, "h4", "", "Governance & audit significance"));
    govBox.appendChild(el(doc, "p", "", stage.governanceNote));
    summaryGrid.appendChild(govBox);

    card.appendChild(summaryGrid);

    // NIS2 Controls in Effect
    var controlsSection = el(doc, "div", "nis2-ra-controls-sec");
    controlsSection.appendChild(el(doc, "h4", "", "NIS2 Controls in Effect (ENISA v1.0)"));
    var ctrlGrid = el(doc, "div", "nis2-ra-ctrl-grid");
    for (var i = 0; i < stage.enisaControls.length; i++) {
      var c = stage.enisaControls[i];
      var pill = el(doc, "div", "nis2-ra-ctrl-card");
      var top = el(doc, "div", "nis2-ra-ctrl-top");
      top.appendChild(el(doc, "strong", "", "ENISA " + c.ref));

      if (ctx.hasAnswers && ctx.responses && ctx.responses[c.qId]) {
        var r = ctx.responses[c.qId];
        if (typeof r.score === "number" && !r.na) {
          if (r.score < ctx.target) {
            top.appendChild(el(doc, "span", "nis2-ra-ctrl-gap", "Your score: L" + r.score + " (target L" + ctx.target + ")"));
          } else {
            top.appendChild(el(doc, "span", "nis2-ra-ctrl-ok", "Your score: L" + r.score + " (met)"));
          }
        }
      }
      pill.appendChild(top);
      pill.appendChild(el(doc, "span", "nis2-ra-ctrl-label", c.label));
      ctrlGrid.appendChild(pill);
    }
    controlsSection.appendChild(ctrlGrid);
    card.appendChild(controlsSection);

    // Bottom 2-column grid: Capabilities + Audit Evidence
    var bottomGrid = el(doc, "div", "nis2-ra-detail-grid");

    var capBox = el(doc, "div", "nis2-ra-box");
    capBox.appendChild(el(doc, "h4", "", "Key Capabilities"));
    var capUl = el(doc, "ul", "nis2-ra-list");
    for (var ci = 0; ci < stage.capabilities.length; ci++) {
      capUl.appendChild(el(doc, "li", "", stage.capabilities[ci]));
    }
    capBox.appendChild(capUl);
    bottomGrid.appendChild(capBox);

    var evBox = el(doc, "div", "nis2-ra-box");
    evBox.appendChild(el(doc, "h4", "", "Audit Evidence You Can Hand an Assessor"));
    var evUl = el(doc, "ul", "nis2-ra-list");
    for (var ei = 0; ei < stage.auditEvidence.length; ei++) {
      evUl.appendChild(el(doc, "li", "", stage.auditEvidence[ei]));
    }
    evBox.appendChild(evUl);
    bottomGrid.appendChild(evBox);

    card.appendChild(bottomGrid);
    return card;
  }

  function renderInto(doc, host) {
    if (!doc || !host) {
      return;
    }
    clearNode(host);
    var ctx = readLiveGapContext();
    var activeStage = STAGES[activeStageIndex] || STAGES[0];

    // Intro + disclaimer + bridge to Tab 3
    host.appendChild(el(doc, "p", "nis2-ra-intro",
      "An illustrative \"what good looks like\" end-to-end software supply-chain and GitOps reference architecture. Click any stage on the map — or step through the guided tour — to see how governed OSS intake, Git governance, hardened base images, a Trusted Application Pipeline, SBOM/VEX management, and GitOps production address NIS2 controls and produce audit evidence. See Tab 3 (How Red Hat Can Help) for your personalised scored gap-to-solution mapping."));

    // Guided tour controls bar
    var tourBar = el(doc, "div", "nis2-ra-tour-bar");
    var btnPrev = el(doc, "button", "nis2-ra-tour-btn", "\u25C0 Previous");
    btnPrev.setAttribute("type", "button");
    if (activeStageIndex === 0) {
      btnPrev.setAttribute("disabled", "disabled");
    }
    var stepIndicator = el(doc, "span", "nis2-ra-tour-status",
      "Step " + activeStage.step + " of " + STAGES.length + ": " + activeStage.shortTitle);
    var btnNext = el(doc, "button", "nis2-ra-tour-btn nis2-ra-tour-primary",
      activeStageIndex === STAGES.length - 1 ? "Restart Tour \u21BA" : "Next Stage \u25B6");
    btnNext.setAttribute("type", "button");

    btnPrev.addEventListener("click", function () {
      if (activeStageIndex > 0) {
        activeStageIndex--;
        renderInto(doc, host);
      }
    });
    btnNext.addEventListener("click", function () {
      activeStageIndex = (activeStageIndex + 1) % STAGES.length;
      renderInto(doc, host);
    });

    tourBar.appendChild(btnPrev);
    tourBar.appendChild(stepIndicator);
    tourBar.appendChild(btnNext);

    if (ctx.hasAnswers) {
      tourBar.appendChild(el(doc, "span", "nis2-ra-live-note",
        "Live survey connected: red badges highlight stages addressing your Tab 1 gaps (below Level " + ctx.target + ")."));
    } else {
      tourBar.appendChild(el(doc, "span", "nis2-ra-live-note",
        "Tip: Answer Tab 1 (or load the Acme Telco sample) to highlight your survey gaps on this map."));
    }
    host.appendChild(tourBar);

    // Visual 3-column interactive flow diagram
    var flow = el(doc, "div", "nis2-ra-flow");
    flow.setAttribute("role", "region");
    flow.setAttribute("aria-label", "Interactive NIS2 Reference Architecture Flow");

    // Column 1: Trusted Inputs (Stages 1, 2, 3)
    var colInputs = el(doc, "div", "nis2-ra-col");
    colInputs.appendChild(el(doc, "div", "nis2-ra-col-label", "1. Trusted Inputs & Governance"));
    for (var i = 0; i < STAGES.length; i++) {
      if (STAGES[i].column === "inputs") {
        colInputs.appendChild(buildNodeButton(doc, STAGES[i], i, ctx));
      }
    }
    flow.appendChild(colInputs);

    // Arrow 1
    flow.appendChild(el(doc, "div", "nis2-ra-arrow", "\u279C"));

    // Column 2: Build, Sign & Gate (Stage 4)
    var colBuild = el(doc, "div", "nis2-ra-col nis2-ra-col-center");
    colBuild.appendChild(el(doc, "div", "nis2-ra-col-label", "2. Build, Sign & Policy Gate"));
    for (var j = 0; j < STAGES.length; j++) {
      if (STAGES[j].column === "build") {
        colBuild.appendChild(buildNodeButton(doc, STAGES[j], j, ctx));
      }
    }
    flow.appendChild(colBuild);

    // Arrow 2
    flow.appendChild(el(doc, "div", "nis2-ra-arrow", "\u279C"));

    // Column 3: Continuous Visibility & Declarative Runtime (Stages 5, 6)
    var colVerify = el(doc, "div", "nis2-ra-col");
    colVerify.appendChild(el(doc, "div", "nis2-ra-col-label", "3. Continuous Visibility & Runtime"));
    for (var k = 0; k < STAGES.length; k++) {
      if (STAGES[k].column === "verify") {
        colVerify.appendChild(buildNodeButton(doc, STAGES[k], k, ctx));
      }
    }
    flow.appendChild(colVerify);

    host.appendChild(flow);

    // Active Stage Detail Card
    host.appendChild(renderDetailCard(doc, activeStage, ctx));

    // Independence & illustrative notice
    host.appendChild(el(doc, "p", "nis2-ra-footnote",
      "Illustrative reference architecture only — not an official Red Hat or ENISA endorsement. Product capabilities reflect verified entries in data/redhat-solutions.json. Broader infrastructure areas (identity/SSO, fleet OS management, backup/DR) are covered in Tab 3; organisational, HR, and physical controls remain outside this technical pipeline."));
  }

  function mount(host, doc) {
    mountedHost = host || null;
    mountedDoc = doc || (typeof document !== "undefined" ? document : null);
    if (mountedHost && mountedDoc) {
      renderInto(mountedDoc, mountedHost);
    }
  }

  function refresh() {
    if (mountedHost && mountedDoc) {
      renderInto(mountedDoc, mountedHost);
    }
  }

  function setStage(index) {
    if (typeof index === "number" && index >= 0 && index < STAGES.length) {
      activeStageIndex = index;
      refresh();
    }
  }

  function init() {
    if (typeof document === "undefined") {
      return;
    }
    var host = document.getElementById("ref-arch-root");
    if (host) {
      mount(host, document);
    }
  }

  NIS2.refArch = {
    STAGES: STAGES,
    mount: mount,
    refresh: refresh,
    setStage: setStage,
    stageGapStats: stageGapStats,
    init: init
  };

  if (typeof document !== "undefined") {
    document.addEventListener("DOMContentLoaded", init);
  }
})(typeof window !== "undefined" ? window : globalThis);

if (typeof module !== "undefined") {
  module.exports = typeof window !== "undefined" ? window.NIS2 : globalThis.NIS2;
}
