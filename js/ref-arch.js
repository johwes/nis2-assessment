/* ref-arch.js: Tab 4 — Interactive NIS2 Reference Architecture Studio (SVG Topology + Inspector Rail). */
/* Classic script (SPEC 2.5): exposes window.NIS2.refArch, no fetch, no ES modules, textContent only. */
(function (root) {
  "use strict";

  var NIS2 = root.NIS2 || (root.NIS2 = {});
  var SVG_NS = "http://www.w3.org/2000/svg";

  // Three standalone, illustrative "what good looks like" Red Hat reference architectures.
  // Not tailored to Tab 1 survey answers (Tabs 2-3 handle scored gaps and personalised mapping).
  var BLUEPRINTS = [
    {
      id: "devsecops",
      label: "1. App & DevSecOps",
      title: "Trusted Software Supply Chain & GitOps Delivery",
      subtitle: "From governed OSS intake and Git governance through a signed pipeline to declarative production.",
      overviewNote:
        "Select any node on the blueprint (or press Play / Next) to inspect how each stage enforces NIS2 controls and produces verifiable audit evidence. Switch to 'Artifact Passport' mode to follow one concrete container image (nis2-assessment:latest) across every stage.",
      relatedBlueprints: [
        { id: "platform-ops", prefix: "Runs on", label: "2. Linux & Platform Ops \u2192" },
        { id: "iam", prefix: "Governed by", label: "3. Identity & Access (IAM) \u2192" }
      ],
      passportName: "quay.io/jwesterl/nis2-assessment:latest",
      nodes: [
        {
          id: "lightwell",
          step: 1,
          x: 24, y: 24, w: 200, h: 86,
          hue: "artifact",
          shortTitle: "Governed OSS Intake",
          stack: "Red Hat Lightwell · Trusted Libraries",
          tagline: "Trusted source of truth for 3rd-party open-source libraries",
          narration: "Stage 1: Developers pull vetted 3rd-party libraries from Lightwell / Trusted Libraries instead of blind public registries.",
          passportStamp: {
            field: "3rd-Party Dependencies",
            value: "pkg:npm/chart.js@4.6.2 (SHA-256 3f288f4f...) via governed repo / CycloneDX SBOM",
            note: "Replaces blind public npm/PyPI pulls with vetted, SLSA L3-backed library intake."
          },
          whatHappens:
            "Instead of pulling unvetted packages directly from public npm, PyPI, or Maven registries, application dependencies are consumed from governed repositories built from source with SLSA Level 3 provenance, SBOMs, and VEX/CSAF advisories.",
          governanceNote:
            "Closes the #1 blind spot in modern app delivery: how third-party open source enters apps when a developer edits package.json, requirements.txt, or pom.xml.",
          capabilities: [
            "Red Hat Lightwell Validated, Remediated, and Predisclosure repository tiers for governed OSS intake.",
            "Red Hat Trusted Libraries (Python) providing hardened, vetted library builds with provenance.",
            "Automated SBOM, VEX/CSAF, and SLSA Level 3 provenance emitted at intake."
          ],
          enisaControls: [
            { ref: "5.1", qId: "5-1-supply-chain-policy", label: "Supply Chain Policy & FOSS Vetting" },
            { ref: "6.1", qId: "6-1-secure-acquisition", label: "Security in ICT Acquisition" },
            { ref: "6.6", qId: "6-6-patch-management", label: "Patching & Backported Fixes" },
            { ref: "6.9", qId: "6-9-malware-protection", label: "Malware & Supply-Chain Protection" }
          ],
          auditEvidence: [
            "Approved repository policy restricting CI builds to governed Lightwell / Trusted Libraries sources.",
            "Per-package SLSA Level 3 provenance, SBOMs, and VEX/CSAF remediation records.",
            "Documented supplier SLA instead of unvetted community pulls."
          ]
        },
        {
          id: "git-sot",
          step: 2,
          x: 24, y: 152, w: 200, h: 86,
          hue: "governance",
          shortTitle: "Git (Source of Truth)",
          stack: "Branch Protection · PR Reviews · Signed Commits",
          tagline: "Governance, segregation of duties, and immutable audit trail",
          narration: "Stage 2: Git enforces branch protection, mandatory peer review, and signed commits for code and GitOps manifests.",
          passportStamp: {
            field: "Source Commit & Approval",
            value: "github.com/johwes/nis2-assessment @ verified PR merge (branch-protected main)",
            note: "Recorded as org.opencontainers.image.source + org.opencontainers.image.revision."
          },
          whatHappens:
            "Application code, Containerfiles, CI definitions, and Kubernetes/OpenShift GitOps manifests live in Git. Branch protection blocks direct pushes to main, enforces mandatory peer review, requires passing CI checks, and records every approval with an immutable commit SHA.",
          governanceNote:
            "Where technical execution meets NIS2 governance: every production change has a named author, an independent reviewer (segregation of duties), a timestamp, and a linked ticket.",
          capabilities: [
            "Branch protection rules preventing unreviewed merges or self-approved production changes.",
            "Required pull-request peer reviews and automated status checks before merge.",
            "Signed commits and immutable git history linking every deployed digest to an exact commit."
          ],
          enisaControls: [
            { ref: "1.2", qId: "1-2-roles-responsibilities", label: "Accountability & Segregation of Duties" },
            { ref: "6.2", qId: "6-2-secure-development", label: "Secure Development & Version Control" },
            { ref: "6.4", qId: "6-4-change-maintenance", label: "Change Management & Approvals" },
            { ref: "12.4", qId: "12-4-asset-inventory", label: "Declarative Configuration Baseline" }
          ],
          auditEvidence: [
            "Branch-protection export proving mandatory peer review and status-check enforcement.",
            "PR audit logs showing author, independent approver, timestamp, and CI check results.",
            "OCI revision label (org.opencontainers.image.revision) traceable to the exact git commit."
          ]
        },
        {
          id: "base-registry",
          step: 3,
          x: 24, y: 280, w: 200, h: 86,
          hue: "artifact",
          shortTitle: "Base Images & Registry",
          stack: "RHHI / UBI · Red Hat Quay · Clair",
          tagline: "Signed OS base layers, embedded CPE metadata, and immutable registry",
          narration: "Stage 3: Apps build on signed Red Hat Hardened Images / UBI stored in Quay with immutable digests and Clair scanning.",
          passportStamp: {
            field: "Base Image & CPE Metadata",
            value: "ubi9/httpd-24@sha256:f101418a... (231 Red Hat-signed RPMs + /usr/share/buildinfo/content-sets.json)",
            note: "Stored in Red Hat Quay with immutable digest and Clair CVE scanning."
          },
          whatHappens:
            "Applications build on commercially supported, Red Hat-signed container base images (Red Hat Hardened Images or UBI) carrying embedded CPE/content-set metadata (/usr/share/buildinfo/content-sets.json). Images live in Red Hat Quay with immutable digests, RBAC, and Clair scanning.",
          governanceNote:
            "Eliminates fourth-party rebuild ambiguity: every OS RPM is signed by a single accountable supplier with commercial patch SLAs and authoritative CSAF 2.0 VEX feeds.",
          capabilities: [
            "Red Hat Hardened Images and UBI 9 with signed RPMs and embedded CPE manifests.",
            "Red Hat Quay enterprise registry with immutable tags/digests, RBAC, geo-replication, and audit logs.",
            "Integrated Clair scanning using Red Hat CPE + CSAF/VEX data to reduce false positives."
          ],
          enisaControls: [
            { ref: "5.1", qId: "5-1-supply-chain-policy", label: "Accountable OS Supplier & SLA" },
            { ref: "6.2", qId: "6-2-secure-development", label: "Hardened Build Foundation" },
            { ref: "6.6", qId: "6-6-patch-management", label: "Timely OS Security Updates" },
            { ref: "6.10", qId: "6-10-vulnerability-disclosure", label: "Accurate CPE / VEX Scanning" },
            { ref: "12.4", qId: "12-4-asset-inventory", label: "Central Image & Digest Inventory" }
          ],
          auditEvidence: [
            "RPM vendor & GPG signature output plus embedded /usr/share/buildinfo/content-sets.json.",
            "Quay immutable digest history, RBAC access logs, and Clair scan reports.",
            "Red Hat CSAF 2.0 VEX advisories proving backported CVE triage status."
          ]
        },
        {
          id: "pipeline",
          step: 4,
          x: 280, y: 142, w: 210, h: 106,
          hue: "build",
          shortTitle: "Trusted App Pipeline",
          stack: "Advanced Dev Suite · RHTAS · Conforma",
          tagline: "Automated build, security tests, cryptographic signing, and policy gates",
          narration: "Stage 4: Advanced Developer Suite builds, tests, generates SBOM/SLSA, signs via RHTAS, and enforces Conforma policy gates.",
          passportStamp: {
            field: "Build Provenance & Signature",
            value: "in-toto SLSA v1 provenance + SPDX SBOM + RHTAS Cosign signature (Rekor log) -> Conforma PASS",
            note: "Promotion blocked automatically if signature, SBOM, or policy gate fails."
          },
          whatHappens:
            "Red Hat Advanced Developer Suite / Developer Hub (formerly RHTAP) provides golden-path CI templates that build the container, run SAST/SCA/secret scans, generate SPDX/CycloneDX SBOMs and SLSA provenance, sign artifacts with RHTAS (Sigstore + Rekor), and evaluate Conforma policy gates before promotion.",
          governanceNote:
            "Turns written security policies into non-bypassable CI gates: unsigned images, missing SBOMs, unapproved dependency sources, or failed tests are blocked automatically.",
          capabilities: [
            "Golden-path templates in Red Hat Developer Hub / Advanced Developer Suite (formerly RHTAP).",
            "Red Hat Trusted Artifact Signer (RHTAS) keyless Sigstore/Cosign signing with Fulcio CA and Rekor log.",
            "Conforma policy-as-code verification of signatures, SBOMs, SLSA provenance, and test results."
          ],
          enisaControls: [
            { ref: "6.2", qId: "6-2-secure-development", label: "Secure CI/CD & Build Provenance" },
            { ref: "6.4", qId: "6-4-change-maintenance", label: "Policy-Gated Promotion" },
            { ref: "6.5", qId: "6-5-security-testing", label: "Automated Security Testing" },
            { ref: "6.9", qId: "6-9-malware-protection", label: "Tamper-Evident Artifact Integrity" }
          ],
          auditEvidence: [
            "Immutable SLSA provenance attestation linking builder identity, git commit, and base digest.",
            "RHTAS cryptographic signatures and Rekor transparency-log entries per released digest.",
            "Conforma policy evaluation reports showing pass/fail gate results prior to promotion."
          ]
        },
        {
          id: "tpa",
          step: 5,
          x: 542, y: 42, w: 196, h: 92,
          hue: "telemetry",
          shortTitle: "SBOM & VEX Hub (TPA)",
          stack: "Red Hat Trusted Profile Analyzer",
          tagline: "Continuous OS + app dependency inventory and VEX triage",
          narration: "Stage 5: TPA ingests every build's SBOM and correlates it continuously against Red Hat CSAF 2.0 and upstream VEX.",
          passportStamp: {
            field: "SBOM & VEX Triage Record",
            value: "231 OS RPMs + chart.js@4.6.2 indexed in TPA · Red Hat CSAF 2.0 VEX correlated continuously",
            note: "Answers 'are we affected by CVE-X?' across all services in minutes."
          },
          whatHappens:
            "Every build publishes its CycloneDX/SPDX SBOM (covering both OS RPMs and application/vendored libraries) into Red Hat Trusted Profile Analyzer (TPA), which continuously correlates them against Red Hat CSAF 2.0 and upstream VEX advisories.",
          governanceNote:
            "Answers 'which production apps are actually affected by CVE-X?' in minutes and distinguishes genuine exposure from VEX-confirmed not_affected findings.",
          capabilities: [
            "Centralized ingestion and storage of CycloneDX and SPDX SBOMs across all applications.",
            "Continuous correlation against Red Hat CSAF 2.0 and upstream VEX advisories.",
            "Cross-application blast-radius queries by package PURL, CVE ID, or licence."
          ],
          enisaControls: [
            { ref: "6.10", qId: "6-10-vulnerability-disclosure", label: "Vulnerability Triage & VEX" },
            { ref: "12.4", qId: "12-4-asset-inventory", label: "Complete Software Asset Inventory" }
          ],
          auditEvidence: [
            "Exportable CycloneDX/SPDX SBOM archive covering OS and application-layer libraries.",
            "Timestamped VEX/CSAF triage records showing prioritisation and not_affected justifications.",
            "Blast-radius reports demonstrating rapid CVE impact identification."
          ]
        },
        {
          id: "runtime",
          step: 6,
          x: 542, y: 248, w: 196, h: 102,
          hue: "runtime",
          shortTitle: "GitOps & Prod Runtime",
          stack: "OpenShift GitOps · OpenShift · RHACS",
          tagline: "Declarative deployment, admission enforcement, and runtime protection",
          narration: "Stage 6: OpenShift GitOps reconciles approved Git state into OpenShift while RHACS enforces signatures and runtime security.",
          passportStamp: {
            field: "Admission & Runtime State",
            value: "Argo CD synced from Git -> RHACS signature verified -> running non-root UID 1001",
            note: "Manual cluster drift blocked; rollback is a reviewed git revert."
          },
          whatHappens:
            "OpenShift GitOps (Argo CD) continuously reconciles production clusters to match approved Git state — eliminating manual drift and making rollback a repeatable, auditable git revert through the same reviewed path. OpenShift + RHACS enforce admission signature policies, network segmentation, restricted SCCs, and runtime threat detection.",
          governanceNote:
            "Closes the loop back to Git: no ad-hoc production kubectl edits. Desired state is reviewed in Git, verified at admission, enforced at runtime, and continuously monitored.",
          capabilities: [
            "OpenShift GitOps (Argo CD) declarative reconciliation, drift detection, and full sync history.",
            "OpenShift restricted-v2 SCC (non-root UID), RBAC, and NetworkPolicy micro-segmentation.",
            "RHACS admission control (blocking unsigned/non-compliant images) and runtime threat detection."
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
            "OpenShift GitOps sync history proving production matches reviewed Git commits.",
            "RHACS admission-controller logs verifying only signed, policy-compliant images were admitted.",
            "RHACS runtime alerts, OpenShift RBAC/SCC policies, and NetworkPolicy exports."
          ]
        },
        {
          id: "openshift-foundation",
          step: 7,
          isFoundation: true,
          x: 24, y: 406, w: 714, h: 72,
          hue: "runtime",
          shortTitle: "Open Hybrid Cloud Platform (Dev · Test · Prod)",
          stack: "Red Hat OpenShift · Immutable RHCOS · On-Prem, Cloud & Edge",
          tagline: "Consistent runtime security, environment isolation, and cloud portability",
          narration: "Foundation Layer: Red Hat OpenShift underpins Dev, Test, and Prod consistently across on-prem, cloud, and edge with built-in hardening.",
          passportStamp: {
            field: "Platform Environment",
            value: "OpenShift (Dev -> Test -> Prod) on immutable RHCOS · restricted-v2 SCC · NetworkPolicy",
            note: "Same signed digest promotes across isolated environments with no cloud lock-in."
          },
          whatHappens:
            "Red Hat OpenShift provides a single, consistent enterprise Kubernetes foundation across Dev, Test, and Prod — on-premises, in public clouds, or at the edge. Workloads promote cleanly across isolated environments running on immutable Red Hat Enterprise Linux CoreOS (RHCOS) with FIPS cryptography, restricted-v2 non-root SCCs, automated rolling updates, and Compliance Operator checks.",
          governanceNote:
            "Ensures Dev, Test, and Prod share identical, auditable security primitives while supporting NIS2 5.1 supplier diversification and limiting single-cloud lock-in.",
          capabilities: [
            "Strict Dev / Test / Prod separation via dedicated clusters or namespaces with NetworkPolicy and RBAC.",
            "Immutable Red Hat Enterprise Linux CoreOS (RHCOS) nodes with automated, over-the-air rolling upgrades.",
            "OpenShift Compliance Operator, FIPS mode (when provisioned from first boot), and consistent deployment across on-prem, cloud, and edge.",
            "Unified platform primitives for both containers and VMs (OpenShift Virtualization), plus Service Mesh mTLS, Zero Trust Workload Identity / SPIFFE/SPIRE (optional integration), and Sandboxed Containers (Kata, optional) for high-isolation workloads."
          ],
          enisaControls: [
            { ref: "5.1", qId: "5-1-supply-chain-policy", label: "Cloud Portability & Avoiding Lock-In" },
            { ref: "6.3", qId: "6-3-configuration-management", label: "Immutable RHCOS & Hardened Config" },
            { ref: "6.6", qId: "6-6-patch-management", label: "Automated Platform Rolling Updates" },
            { ref: "6.8", qId: "6-8-network-segmentation", label: "Dev / Test / Prod Isolation" },
            { ref: "9.1", qId: "9-1-cryptography-policy", label: "FIPS Mode & Platform TLS" },
            { ref: "11.1", qId: "11-1-access-policy", label: "Cluster RBAC & Restricted-v2 SCCs" }
          ],
          auditEvidence: [
            "OpenShift Compliance Operator scan results and immutable RHCOS cluster-version history.",
            "Environment-isolation configuration (separate Dev/Test/Prod clusters or namespaces, NetworkPolicies, RBAC).",
            "FIPS mode verification and automated platform upgrade audit trail."
          ]
        }
      ],
      edges: [
        { from: "lightwell", to: "pipeline", kind: "artifact", label: "Vetted libs", d: "M 224 67 C 254 67, 250 170, 280 170" },
        { from: "git-sot", to: "pipeline", kind: "governance", label: "Reviewed PR", d: "M 224 195 L 280 195" },
        { from: "base-registry", to: "pipeline", kind: "artifact", label: "Signed base", d: "M 224 323 C 254 323, 250 220, 280 220" },
        { from: "pipeline", to: "tpa", kind: "telemetry", label: "SBOM + VEX", d: "M 490 172 C 518 172, 514 88, 542 88" },
        { from: "pipeline", to: "runtime", kind: "artifact", label: "Signed image", d: "M 490 218 C 518 218, 514 292, 542 292" },
        { from: "git-sot", to: "runtime", kind: "governance", label: "GitOps sync", d: "M 224 216 L 246 216 L 246 382 L 606 382 L 606 350" },
        { from: "openshift-foundation", to: "runtime", kind: "artifact", label: "Hosts Dev / Test / Prod", d: "M 656 406 L 656 350" }
      ]
    },
    {
      id: "platform-ops",
      label: "2. Linux & Platform Ops",
      title: "Hardened Hybrid Cloud, Fleet Patching & Resilience",
      subtitle: "Governed RHEL content, automated drift-free patching, compliance telemetry, and backup/DR.",
      overviewNote:
        "Illustrative reference architecture for Linux, VM, and OpenShift platform teams: shows how governed OS content, Ansible automation, RHEL hardening, Lightspeed telemetry, and OADP backup/DR work together under NIS2.",
      relatedBlueprints: [
        { id: "devsecops", prefix: "Hosts apps from", label: "1. App & DevSecOps \u2192" },
        { id: "iam", prefix: "Governed by", label: "3. Identity & Access (IAM) \u2192" }
      ],
      nodes: [
        {
          id: "satellite",
          step: 1,
          x: 24, y: 42, w: 200, h: 92,
          hue: "artifact",
          shortTitle: "Content & Patch Source",
          stack: "Red Hat Satellite · Content Views",
          tagline: "Versioned, signed OS repositories and staged errata promotion",
          narration: "Stage 1: Satellite mirrors signed Red Hat RPMs and CSAF errata into versioned dev/test/prod content views.",
          whatHappens:
            "Red Hat Satellite provides disconnected or curated mirrors of signed Red Hat Enterprise Linux repositories, freezing immutable content views that promote from Dev → Test → Prod after validation.",
          governanceNote:
            "Prevents ad-hoc internet updates in production and proves every host receives only signed, tested patches from an accountable commercial supplier.",
          capabilities: [
            "Versioned Content Views and Lifecycle Environments (Dev → Test → Prod) for controlled errata promotion.",
            "Central host registration, subscription tracking, and lifecycle/EOL visibility across RHEL fleets.",
            "Signed Red Hat RPM delivery with commercial patch SLAs and CSAF/VEX advisories."
          ],
          enisaControls: [
            { ref: "5.1", qId: "5-1-supply-chain-policy", label: "Accountable OS Supplier & SLA" },
            { ref: "6.6", qId: "6-6-patch-management", label: "Staged Patch Lifecycle" },
            { ref: "12.4", qId: "12-4-asset-inventory", label: "Host & Package Inventory" }
          ],
          auditEvidence: [
            "Satellite Content View promotion logs showing Dev/Test approval before Prod.",
            "Fleet errata compliance and RHEL lifecycle/EOL reports.",
            "RPM GPG verification records across managed hosts."
          ]
        },
        {
          id: "aap-git",
          step: 2,
          x: 24, y: 230, w: 200, h: 96,
          hue: "governance",
          shortTitle: "Automation & IaC",
          stack: "Git · Ansible Automation Platform",
          tagline: "Peer-reviewed playbooks, automated patching, and zero-drift remediation",
          narration: "Stage 2: Git-reviewed Ansible playbooks automate OS hardening, rolling patching, and firewall/config changes.",
          whatHappens:
            "Hardening baselines, patch playbooks, and network/firewall rules are stored in Git with PR approvals and executed by Red Hat Ansible Automation Platform (AAP) with RBAC, credential vaults, and full job logs.",
          governanceNote:
            "Eliminates manual SSH changes: every configuration or patch rollout is peer-reviewed, repeatable, logged, and auditable across thousands of hosts.",
          capabilities: [
            "Event-Driven Ansible and scheduled workflows for automated, risk-prioritised patching and remediation.",
            "Role-based access control, approval gates, and immutable job audit logs in AAP.",
            "RHEL System Roles for consistent firewalld, crypto-policies, logging, and SELinux enforcement."
          ],
          enisaControls: [
            { ref: "6.4", qId: "6-4-change-maintenance", label: "Automated Change Control" },
            { ref: "6.6", qId: "6-6-patch-management", label: "Automated Fleet Patching" },
            { ref: "6.7", qId: "6-7-network-security", label: "Host Firewall & Segmentation" }
          ],
          auditEvidence: [
            "Git PR history for hardening and patching playbooks.",
            "AAP job execution logs showing who approved, what ran, and which hosts succeeded.",
            "Automated compliance remediation runbooks and timestamps."
          ]
        },
        {
          id: "rhel-fleet",
          step: 3,
          x: 280, y: 136, w: 210, h: 106,
          hue: "build",
          shortTitle: "Hardened RHEL Fleet",
          stack: "RHEL · SELinux · FIPS · OpenSCAP · Image Mode",
          tagline: "Mandatory access control, validated cryptography, and immutable OS builds",
          narration: "Stage 3: RHEL (including Image Mode / bootc) enforces SELinux, FIPS crypto-policies, and OpenSCAP hardening baselines.",
          whatHappens:
            "Linux workloads (bare metal, VMs, or OpenShift Virtualization guests) run on Red Hat Enterprise Linux — including Image Mode (bootc) for immutable OS delivery — enforcing SELinux mandatory access control, system-wide FIPS crypto-policies (when provisioned in FIPS mode from first boot), and OpenSCAP baselines (CIS, ANSSI BP-028).",
          governanceNote:
            "Provides verifiable, built-in OS hardening rather than relying on manual checklists across snowflake servers.",
          capabilities: [
            "SELinux enforcing mode and system-wide crypto-policies (TLS 1.2+/1.3, FIPS mode when provisioned from first boot).",
            "OpenSCAP automated scanning and remediation against CIS and ANSSI BP-028 baselines (supporting frameworks such as Essential Eight).",
            "RHEL Image Mode (bootc) delivering immutable, container-native OS images with atomic rollback."
          ],
          enisaControls: [
            { ref: "6.3", qId: "6-3-configuration-management", label: "Hardened OS Baselines" },
            { ref: "6.7", qId: "6-7-network-security", label: "Host Firewall & Network Security" },
            { ref: "9.1", qId: "9-1-cryptography-policy", label: "Validated Cryptography & TLS" }
          ],
          auditEvidence: [
            "OpenSCAP ARF scan reports proving CIS/ANSSI baseline posture.",
            "System-wide crypto-policy and FIPS verification output.",
            "SELinux enforcing status and immutable bootc image digest history."
          ]
        },
        {
          id: "lightspeed",
          step: 4,
          x: 542, y: 42, w: 196, h: 92,
          hue: "telemetry",
          shortTitle: "Telemetry & CVE Triage",
          stack: "Red Hat Lightspeed (Insights) · SIEM",
          tagline: "Continuous CVE exposure, configuration drift, and audit log forwarding",
          narration: "Stage 4: Red Hat Lightspeed continuously tracks fleet CVE exposure, compliance drift, and feeds remediation playbooks.",
          whatHappens:
            "Red Hat Lightspeed (formerly Red Hat Insights) continuously analyses registered RHEL fleets for CVE exposure, OpenSCAP compliance drift, and configuration risks, while centralized logging forwards OS and cluster audit logs to the organisation's SIEM.",
          governanceNote:
            "Turns point-in-time annual audits into continuous visibility across every server and cluster, with one-click Ansible remediation playbooks.",
          capabilities: [
            "Continuous CVE prioritisation and compliance-drift dashboards across hybrid RHEL estates.",
            "Automated Ansible remediation playbook generation linked to AAP.",
            "Centralised OpenShift Logging / RHEL auditd forwarding to external SIEM."
          ],
          enisaControls: [
            { ref: "3.2", qId: "3-2-monitoring-logging", label: "Centralised Logging & Telemetry" },
            { ref: "6.10", qId: "6-10-vulnerability-disclosure", label: "Continuous CVE Exposure Triage" },
            { ref: "12.4", qId: "12-4-asset-inventory", label: "Live Fleet Inventory" }
          ],
          auditEvidence: [
            "Lightspeed CVE exposure and OpenSCAP compliance trend exports.",
            "SIEM log-ingestion proof and tamper-evident audit retention records.",
            "Closed-loop remediation tickets linking detected drift to AAP runs."
          ]
        },
        {
          id: "backup-dr",
          step: 5,
          x: 542, y: 242, w: 196, h: 96,
          hue: "runtime",
          shortTitle: "Backup, DR & Continuity",
          stack: "OpenShift OADP · Multi-Cluster DR",
          tagline: "Encrypted, tested backups and repeatable disaster recovery",
          narration: "Stage 5: OADP and automated DR runbooks back up stateful workloads and VMs and verify restore RTO/RPO regularly.",
          whatHappens:
            "OpenShift API for Data Protection (OADP) schedules encrypted backups of cluster state, VMs, and persistent volumes to isolated object storage, paired with automated Ansible/GitOps DR runbooks tested on a regular cadence.",
          governanceNote:
            "NIS2 auditors specifically check whether backups are immutable/isolated AND whether restore drills actually prove RTO/RPO targets.",
          capabilities: [
            "OADP scheduled application, VM, and persistent-volume backups to off-cluster WORM / Object Lock storage.",
            "GitOps + AAP repeatable cluster rebuild and failover orchestration.",
            "Documented, periodic restore tests validating recovery time (RTO) and point (RPO)."
          ],
          enisaControls: [
            { ref: "4.1", qId: "4-1-continuity-recovery-plan", label: "Business Continuity & DR" },
            { ref: "4.2", qId: "4-2-backup-redundancy", label: "Encrypted Backups & Restore Testing" }
          ],
          auditEvidence: [
            "OADP backup schedules, encryption settings, and immutable storage policy.",
            "Timestamped restore-drill reports proving measured RTO/RPO.",
            "Failover runbooks stored in Git."
          ]
        },
        {
          id: "ops-openshift-foundation",
          step: 6,
          isFoundation: true,
          x: 24, y: 386, w: 714, h: 72,
          hue: "runtime",
          shortTitle: "Open Hybrid Cloud Platform (Containers & VMs)",
          stack: "Red Hat OpenShift · OpenShift Virtualization · Service Mesh · Sandboxed Containers",
          tagline: "Unified runtime for VMs and containers across on-prem, cloud, and edge",
          narration: "Foundation Layer: Red Hat OpenShift & OpenShift Virtualization underpin both containers and VMs under one RBAC, NetworkPolicy, OADP, and audit plane.",
          whatHappens:
            "Red Hat OpenShift and OpenShift Virtualization run both containers and RHEL/Windows VMs on a single, consistent enterprise platform across on-prem, public cloud, and edge — sharing unified RBAC, NetworkPolicy micro-segmentation, Service Mesh mTLS, SPIFFE/SPIRE workload identity, Sandboxed Containers (Kata), Compliance Operator, and OADP backup.",
          governanceNote:
            "Consolidates legacy VM estates and modern containers onto one auditable, portable platform — reducing operational sprawl and single-cloud lock-in (ENISA 5.1).",
          capabilities: [
            "OpenShift Virtualization running VMs and containers under one RBAC, NetworkPolicy, GitOps, and audit-log plane.",
            "Immutable RHCOS nodes, Compliance Operator, FIPS mode (when provisioned from first boot), and automated rolling platform upgrades.",
            "Service Mesh mTLS, Zero Trust Workload Identity / SPIFFE/SPIRE (optional integration), and Sandboxed Containers (Kata, optional) for high-isolation workloads."
          ],
          enisaControls: [
            { ref: "5.1", qId: "5-1-supply-chain-policy", label: "Cloud Portability & Avoiding Lock-In" },
            { ref: "6.3", qId: "6-3-configuration-management", label: "Immutable RHCOS & Compliance Operator" },
            { ref: "6.8", qId: "6-8-network-segmentation", label: "East-West Micro-Segmentation" },
            { ref: "9.1", qId: "9-1-cryptography-policy", label: "FIPS Mode & Service Mesh mTLS" },
            { ref: "11.1", qId: "11-1-access-policy", label: "Unified RBAC & Restricted-v2 SCCs" }
          ],
          auditEvidence: [
            "OpenShift Compliance Operator scan results and immutable RHCOS upgrade history.",
            "Unified RBAC, NetworkPolicy, and Service Mesh mTLS configuration exports across VMs and containers.",
            "FIPS verification and multi-environment isolation records."
          ]
        }
      ],
      edges: [
        { from: "satellite", to: "rhel-fleet", kind: "artifact", label: "Signed RPMs", d: "M 224 88 C 254 88, 250 172, 280 172" },
        { from: "aap-git", to: "rhel-fleet", kind: "governance", label: "Playbooks", d: "M 224 278 C 254 278, 250 208, 280 208" },
        { from: "rhel-fleet", to: "lightspeed", kind: "telemetry", label: "Telemetry", d: "M 490 170 C 518 170, 514 88, 542 88" },
        { from: "rhel-fleet", to: "backup-dr", kind: "artifact", label: "Backups", d: "M 490 212 C 518 212, 514 290, 542 290" },
        { from: "lightspeed", to: "aap-git", kind: "governance", label: "Remediation", d: "M 640 42 L 640 12 L 10 12 L 10 278 L 24 278" },
        { from: "ops-openshift-foundation", to: "rhel-fleet", kind: "artifact", label: "Hosts VMs & Containers", d: "M 385 386 L 385 242" },
        { from: "ops-openshift-foundation", to: "backup-dr", kind: "telemetry", label: "OADP Snapshots", d: "M 640 386 L 640 338" }
      ]
    },
    {
      id: "iam",
      label: "3. Identity & Access (IAM)",
      title: "Zero-Trust Identity, MFA & Least-Privilege Access",
      subtitle: "Centralised SSO/MFA, Linux host RBAC, workload identity, and full access auditability.",
      overviewNote:
        "Illustrative reference architecture for Identity & Access Management (IAM) teams: shows how HR joiner/mover/leaver feeds, Red Hat Build of Keycloak, Red Hat IdM, and OpenShift RBAC enforce least privilege and MFA under NIS2 Chapters 4 and 11.",
      relatedBlueprints: [
        { id: "devsecops", prefix: "Secures", label: "1. App & DevSecOps \u2192" },
        { id: "platform-ops", prefix: "Governs", label: "2. Linux & Platform Ops \u2192" }
      ],
      nodes: [
        {
          id: "hr-dir",
          step: 1,
          x: 24, y: 140, w: 196, h: 98,
          hue: "governance",
          shortTitle: "HR / Enterprise Directory",
          stack: "Joiner · Mover · Leaver Source",
          tagline: "Authoritative identity lifecycle and timely offboarding",
          narration: "Stage 1: HR / Enterprise Directory triggers automated onboarding, role changes, and immediate leaver revocation.",
          whatHappens:
            "The organisation's HR system and enterprise directory act as the authoritative source for employee and contractor identities, driving automated provisioning on hire, role updates on transfer, and immediate deprovisioning on exit.",
          governanceNote:
            "Orphaned accounts of former employees or contractors are one of the most common NIS2 audit findings under Chapters 4 and 11.",
          capabilities: [
            "Authoritative identity lifecycle tied to HR joiner/mover/leaver events.",
            "Periodic access recertification reviews for privileged and application roles.",
            "Automated federation into downstream SSO and Linux identity domains."
          ],
          enisaControls: [
            { ref: "10.3", qId: "10-3-termination-procedures", label: "Offboarding & Access Revocation" },
            { ref: "11.2", qId: "11-2-access-rights", label: "Identity & Access Rights Lifecycle" }
          ],
          auditEvidence: [
            "Offboarding logs proving leaver accounts are disabled within target SLA.",
            "Quarterly/annual access recertification sign-off records.",
            "Directory sync audit trail."
          ]
        },
        {
          id: "keycloak",
          step: 2,
          x: 278, y: 42, w: 204, h: 96,
          hue: "build",
          shortTitle: "SSO & MFA Federation",
          stack: "Red Hat Build of Keycloak",
          tagline: "Centralised OIDC/SAML SSO with phishing-resistant MFA",
          narration: "Stage 2: Red Hat Build of Keycloak enforces centralised SSO and MFA (WebAuthn / FIDO2 / TOTP) across apps and consoles.",
          whatHappens:
            "Red Hat Build of Keycloak acts as the central identity broker (OIDC / SAML 2.0), enforcing phishing-resistant MFA (WebAuthn/FIDO2, passkeys, or TOTP), short-lived tokens, and consistent session policies across web apps, Developer Hub, Quay, and OpenShift.",
          governanceNote:
            "Replaces scattered local passwords with a single auditable authentication plane supporting modern passwordless / MFA controls.",
          capabilities: [
            "Standards-based OIDC and SAML 2.0 federation across platforms and applications.",
            "Built-in WebAuthn / FIDO2 hardware keys, passkeys, and TOTP multi-factor authentication.",
            "Centralised session timeouts, brute-force protection, and login event auditing."
          ],
          enisaControls: [
            { ref: "11.1", qId: "11-1-access-policy", label: "Centralised Access Control" },
            { ref: "11.6", qId: "11-6-authentication", label: "Strong Authentication & Passphrases" },
            { ref: "11.7", qId: "11-7-mfa", label: "Multi-Factor Authentication (MFA)" }
          ],
          auditEvidence: [
            "Keycloak realm authentication flow exports proving mandatory MFA policies.",
            "Central login, token-issuance, and failed-authentication event logs.",
            "Single-click session revocation records for compromised or departed users."
          ]
        },
        {
          id: "idm",
          step: 3,
          x: 278, y: 236, w: 204, h: 96,
          hue: "artifact",
          shortTitle: "Linux Host Identity",
          stack: "Red Hat Identity Management (IdM)",
          tagline: "Centralised Kerberos, HBAC, sudo rules, and host certificates",
          narration: "Stage 3: Red Hat IdM governs Linux host login, Host-Based Access Control (HBAC), centralised sudo, and PKI certs.",
          whatHappens:
            "Red Hat Identity Management (IdM) provides centralised Kerberos authentication, SSH key management, Host-Based Access Control (HBAC), centralised sudo policies, OTP/smart-card MFA, and automated X.509 certificate issuance across RHEL fleets.",
          governanceNote:
            "Eliminates shared root passwords and unmanaged local /etc/sudoers files across Linux servers.",
          capabilities: [
            "Centralised Host-Based Access Control (HBAC) restricting which admins can reach which servers.",
            "Centralised sudo rules and OTP/smart-card MFA for privileged Linux administration.",
            "Integrated Dogtag CA / certmonger automated host and service certificate lifecycle."
          ],
          enisaControls: [
            { ref: "11.1", qId: "11-1-access-policy", label: "Least-Privilege Host Access" },
            { ref: "11.3", qId: "11-3-privileged-accounts", label: "Privileged Admin Governance" },
            { ref: "11.7", qId: "11-7-mfa", label: "MFA for Privileged Linux Access" }
          ],
          auditEvidence: [
            "IdM HBAC and sudo policy exports proving least-privilege admin boundaries.",
            "Kerberos/SSSD authentication and privilege-escalation audit logs.",
            "Certificate inventory and automated renewal status."
          ]
        },
        {
          id: "ocp-rbac",
          step: 4,
          x: 540, y: 42, w: 198, h: 96,
          hue: "runtime",
          shortTitle: "Cluster & Workload RBAC",
          stack: "OpenShift RBAC · SCCs · Service Accounts",
          tagline: "Namespace isolation, non-root workloads, and short-lived tokens",
          narration: "Stage 4: OpenShift maps federated groups to least-privilege RBAC roles and enforces non-root restricted SCCs.",
          whatHappens:
            "OpenShift maps federated Keycloak groups to namespace-scoped RBAC roles, restricts cluster-admin privileges, runs containers under restricted-v2 SCCs (non-root UID), and issues short-lived projected ServiceAccount tokens.",
          governanceNote:
            "Ensures neither human operators nor compromised pods have excessive blast radius across namespaces or clusters.",
          capabilities: [
            "Group-driven RBAC synced from Keycloak (no local kubeadmin in production).",
            "Restricted-v2 Security Context Constraints enforcing non-root execution and dropped capabilities.",
            "Short-lived, audience-bound ServiceAccount tokens for workload-to-workload auth."
          ],
          enisaControls: [
            { ref: "11.1", qId: "11-1-access-policy", label: "Role-Based Access Control" },
            { ref: "11.3", qId: "11-3-privileged-accounts", label: "Restricted Cluster-Admin Scope" }
          ],
          auditEvidence: [
            "ClusterRoleBinding and RoleBinding exports showing group-based least privilege.",
            "Proof that kubeadmin is removed and restricted-v2 SCC is enforced.",
            "Kubernetes API audit logs attributing every action to a federated user."
          ]
        },
        {
          id: "iam-audit",
          step: 5,
          x: 540, y: 236, w: 198, h: 96,
          hue: "telemetry",
          shortTitle: "Central Access Audit",
          stack: "SIEM · Session Recording · Alerts",
          tagline: "End-to-end attribution for every login, sudo, and API call",
          narration: "Stage 5: All SSO, IdM/sudo, and OpenShift API audit events stream to SIEM for anomaly detection and audit trails.",
          whatHappens:
            "Authentication events from Keycloak, sudo/SSH and terminal session recording (tlog) from RHEL/IdM, and Kubernetes API audit logs from OpenShift stream continuously to the organisation's SIEM for correlation and retention.",
          governanceNote:
            "Provides tamper-evident proof of who accessed what, when, and with which approval — essential for both NIS2 incident forensics and supervisory audits.",
          capabilities: [
            "RHEL terminal session recording (tlog) for privileged administrative sessions.",
            "Unified forwarding of Keycloak, IdM/auditd, and OpenShift API audit logs to SIEM.",
            "Alerting on anomalous privilege escalation, impossible travel, or failed MFA bursts."
          ],
          enisaControls: [
            { ref: "3.2", qId: "3-2-monitoring-logging", label: "Access & Privileged Audit Logging" },
            { ref: "11.3", qId: "11-3-privileged-accounts", label: "Privileged Session Accountability" }
          ],
          auditEvidence: [
            "SIEM retention configuration and sample correlated login-to-action traces.",
            "Privileged session recording samples and review procedures.",
            "Alerting rules for unauthorized privilege-escalation attempts."
          ]
        }
      ],
      edges: [
        { from: "hr-dir", to: "keycloak", kind: "governance", label: "JML / OIDC", d: "M 220 175 C 250 175, 248 90, 278 90" },
        { from: "hr-dir", to: "idm", kind: "governance", label: "Directory sync", d: "M 220 205 C 250 205, 248 284, 278 284" },
        { from: "keycloak", to: "ocp-rbac", kind: "artifact", label: "OIDC + MFA", d: "M 482 90 L 540 90" },
        { from: "idm", to: "iam-audit", kind: "telemetry", label: "sudo / tlog", d: "M 482 284 L 540 284" },
        { from: "keycloak", to: "iam-audit", kind: "telemetry", label: "Auth events", d: "M 380 138 C 380 200, 490 250, 540 264" },
        { from: "ocp-rbac", to: "iam-audit", kind: "telemetry", label: "API audit", d: "M 639 138 L 639 236" }
      ]
    }
  ];

  // Backward-compatible flat reference to the default DevSecOps stages.
  var STAGES = BLUEPRINTS[0].nodes;

  var activeBlueprintIndex = 0;
  // -1 means "All" overview; 0..N-1 selects a specific stage node.
  var activeStageIndex = 0;
  // "tour" (default architecture view) or "passport" (follow-one-artifact trace on Blueprint 1)
  var activeViewMode = "tour";
  var playTimer = null;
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

  function svgEl(doc, tag, attrs, text) {
    var node = typeof doc.createElementNS === "function"
      ? doc.createElementNS(SVG_NS, tag)
      : doc.createElement(tag);
    if (attrs) {
      for (var k in attrs) {
        if (Object.prototype.hasOwnProperty.call(attrs, k)) {
          node.setAttribute(k, String(attrs[k]));
        }
      }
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

  function stopPlay() {
    if (playTimer !== null) {
      clearInterval(playTimer);
      playTimer = null;
    }
  }

  function currentBlueprint() {
    return BLUEPRINTS[activeBlueprintIndex] || BLUEPRINTS[0];
  }

  function numberedStageCount(bp) {
    var count = 0;
    for (var i = 0; i < bp.nodes.length; i++) {
      if (!bp.nodes[i].isFoundation) {
        count++;
      }
    }
    return count;
  }

  function renderPassportCard(doc, bp, stage) {
    var box = el(doc, "div", "nis2-ra-passport");
    box.appendChild(el(doc, "p", "nis2-ra-passport-kicker", "Artifact Passport \u00B7 " + bp.passportName));
    if (stage && stage.passportStamp) {
      box.appendChild(el(doc, "h4", "nis2-ra-passport-field", "Stamped here: " + stage.passportStamp.field));
      box.appendChild(el(doc, "p", "nis2-ra-passport-val", stage.passportStamp.value));
      box.appendChild(el(doc, "p", "nis2-ra-passport-note", stage.passportStamp.note));
    } else {
      var dl = el(doc, "dl", "nis2-ra-passport-dl");
      for (var i = 0; i < bp.nodes.length; i++) {
        if (bp.nodes[i].passportStamp) {
          dl.appendChild(el(doc, "dt", "", bp.nodes[i].passportStamp.field));
          dl.appendChild(el(doc, "dd", "", bp.nodes[i].passportStamp.value));
        }
      }
      box.appendChild(dl);
    }
    return box;
  }

  function updateInspector(doc, rail, bp) {
    clearNode(rail);
    var isPassport = activeViewMode === "passport" && Boolean(bp.passportName);

    if (activeStageIndex < 0 || activeStageIndex >= bp.nodes.length) {
      rail.appendChild(el(doc, "p", "nis2-ra-rail-kicker", bp.label + " · Overview"));
      rail.appendChild(el(doc, "h3", "nis2-ra-rail-title", bp.title));
      if (isPassport) {
        rail.appendChild(renderPassportCard(doc, bp, null));
      } else {
        rail.appendChild(el(doc, "p", "nis2-ra-rail-body", bp.overviewNote));
        var ul = el(doc, "ul", "nis2-ra-rail-list");
        for (var i = 0; i < bp.nodes.length; i++) {
          var prefix = bp.nodes[i].isFoundation ? "Foundation: " : (bp.nodes[i].step + ". ");
          ul.appendChild(el(doc, "li", "", prefix + bp.nodes[i].shortTitle + " (" + bp.nodes[i].stack + ")"));
        }
        rail.appendChild(ul);
      }
      return;
    }

    var stage = bp.nodes[activeStageIndex];
    var stageLabel = stage.isFoundation
      ? "Foundation Layer"
      : ("Stage " + stage.step + " of " + numberedStageCount(bp));
    rail.appendChild(el(doc, "p", "nis2-ra-rail-kicker", stageLabel + " · " + stage.stack));
    rail.appendChild(el(doc, "h3", "nis2-ra-rail-title", stage.shortTitle));
    rail.appendChild(el(doc, "p", "nis2-ra-rail-tagline", stage.tagline));

    if (isPassport) {
      rail.appendChild(renderPassportCard(doc, bp, stage));
    }

    var secWhat = el(doc, "div", "nis2-ra-rail-sec");
    secWhat.appendChild(el(doc, "h4", "", "What happens here"));
    secWhat.appendChild(el(doc, "p", "", stage.whatHappens));
    rail.appendChild(secWhat);

    var secGov = el(doc, "div", "nis2-ra-rail-sec nis2-ra-rail-gov");
    secGov.appendChild(el(doc, "h4", "", "Governance & audit significance"));
    secGov.appendChild(el(doc, "p", "", stage.governanceNote));
    rail.appendChild(secGov);

    var secCtrl = el(doc, "div", "nis2-ra-rail-sec");
    secCtrl.appendChild(el(doc, "h4", "", "NIS2 Controls in Effect (ENISA v1.0)"));
    var chips = el(doc, "div", "nis2-ra-rail-chips");
    for (var ci = 0; ci < stage.enisaControls.length; ci++) {
      var c = stage.enisaControls[ci];
      var chip = el(doc, "div", "nis2-ra-rail-chip");
      chip.appendChild(el(doc, "strong", "", "ENISA " + c.ref));
      chip.appendChild(doc.createTextNode(" — " + c.label));
      chips.appendChild(chip);
    }
    secCtrl.appendChild(chips);
    rail.appendChild(secCtrl);

    var secCap = el(doc, "div", "nis2-ra-rail-sec");
    secCap.appendChild(el(doc, "h4", "", "Key Capabilities"));
    var capUl = el(doc, "ul", "nis2-ra-rail-list");
    for (var k = 0; k < stage.capabilities.length; k++) {
      capUl.appendChild(el(doc, "li", "", stage.capabilities[k]));
    }
    secCap.appendChild(capUl);
    rail.appendChild(secCap);

    var secEv = el(doc, "div", "nis2-ra-rail-sec");
    secEv.appendChild(el(doc, "h4", "", "Audit Evidence Produced"));
    var evUl = el(doc, "ul", "nis2-ra-rail-list");
    for (var e = 0; e < stage.auditEvidence.length; e++) {
      evUl.appendChild(el(doc, "li", "", stage.auditEvidence[e]));
    }
    secEv.appendChild(evUl);
    rail.appendChild(secEv);
  }

  function buildStudio(doc, host) {
    if (!doc || !host) {
      return;
    }
    clearNode(host);
    var bp = currentBlueprint();

    // Top disclaimer + blueprint switcher
    host.appendChild(el(doc, "p", "nis2-ra-intro",
      "Illustrative example only — not tailored to your survey answers (use Tabs 2 and 3 for your scored gaps and personalised Red Hat mapping). Pick a team blueprint below and click any node or step through the guided flow."));

    var bpBar = el(doc, "div", "nis2-ra-bp-bar");
    bpBar.setAttribute("role", "group");
    bpBar.setAttribute("aria-label", "Reference architecture blueprint");
    for (var b = 0; b < BLUEPRINTS.length; b++) {
      (function (idx) {
        var btn = el(doc, "button", "nis2-ra-bp-btn", BLUEPRINTS[idx].label);
        btn.setAttribute("type", "button");
        btn.setAttribute("data-blueprint-id", BLUEPRINTS[idx].id);
        btn.setAttribute("aria-pressed", idx === activeBlueprintIndex ? "true" : "false");
        btn.addEventListener("click", function () {
          stopPlay();
          activeBlueprintIndex = idx;
          activeStageIndex = 0;
          buildStudio(doc, host);
        });
        bpBar.appendChild(btn);
      })(b);
    }
    host.appendChild(bpBar);

    // Dark blueprint studio sheet (Praxis-inspired)
    var sheet = el(doc, "div", "nis2-ra-sheet");

    // Studio header: title + playback/step controls
    var head = el(doc, "div", "nis2-ra-sheet-head");
    var titleBox = el(doc, "div", "");
    titleBox.appendChild(el(doc, "h3", "nis2-ra-sheet-title", bp.title));
    titleBox.appendChild(el(doc, "p", "nis2-ra-sheet-sub", bp.subtitle));
    head.appendChild(titleBox);

    var controls = el(doc, "div", "nis2-ra-controls");
    var btnModeTour = null;
    var btnModePassport = null;
    if (bp.passportName) {
      var modeGroup = el(doc, "div", "nis2-ra-mode-group");
      modeGroup.setAttribute("role", "group");
      modeGroup.setAttribute("aria-label", "View mode");
      btnModeTour = el(doc, "button", "nis2-ra-ctrl-btn nis2-ra-mode-btn", "Architecture Tour");
      btnModeTour.setAttribute("type", "button");
      btnModePassport = el(doc, "button", "nis2-ra-ctrl-btn nis2-ra-mode-btn", "Artifact Passport");
      btnModePassport.setAttribute("type", "button");
      modeGroup.appendChild(btnModeTour);
      modeGroup.appendChild(btnModePassport);
      controls.appendChild(modeGroup);
    }
    var btnPrev = el(doc, "button", "nis2-ra-ctrl-btn", "\u25C0 Prev");
    btnPrev.setAttribute("type", "button");
    var btnPlay = el(doc, "button", "nis2-ra-ctrl-btn nis2-ra-play-btn", "\u25B6 Play");
    btnPlay.setAttribute("type", "button");
    var btnNext = el(doc, "button", "nis2-ra-ctrl-btn nis2-ra-next-btn", "Next \u25B6");
    btnNext.setAttribute("type", "button");
    controls.appendChild(btnPrev);
    controls.appendChild(btnPlay);
    controls.appendChild(btnNext);
    head.appendChild(controls);
    sheet.appendChild(head);

    // Phase chips row (All | 1..N | Foundation)
    var chipRow = el(doc, "div", "nis2-ra-phase-row");
    var chipButtons = [];

    var btnAll = el(doc, "button", "nis2-ra-phase-chip", "All");
    btnAll.setAttribute("type", "button");
    btnAll.setAttribute("data-stage-index", "-1");
    chipRow.appendChild(btnAll);
    chipButtons.push({ index: -1, btn: btnAll });

    for (var s = 0; s < bp.nodes.length; s++) {
      var chipLabel = bp.nodes[s].isFoundation
        ? ("Foundation: " + bp.nodes[s].shortTitle)
        : (bp.nodes[s].step + ". " + bp.nodes[s].shortTitle);
      var cb = el(doc, "button", "nis2-ra-phase-chip", chipLabel);
      cb.setAttribute("type", "button");
      cb.setAttribute("data-stage-index", String(s));
      chipRow.appendChild(cb);
      chipButtons.push({ index: s, btn: cb });
    }
    sheet.appendChild(chipRow);

    // 1-line live narration strip
    var narr = el(doc, "div", "nis2-ra-narr", "");
    narr.setAttribute("aria-live", "polite");
    sheet.appendChild(narr);

    // Split-pane workspace: SVG topology on left, Sticky Inspector Rail on right
    var workspace = el(doc, "div", "nis2-ra-workspace");

    // Left pane: SVG canvas + line key legend
    var canvasWrap = el(doc, "div", "nis2-ra-canvas-wrap");
    var maxY = 400;
    for (var yi = 0; yi < bp.nodes.length; yi++) {
      var bottomY = bp.nodes[yi].y + bp.nodes[yi].h + 18;
      if (bottomY > maxY) {
        maxY = bottomY;
      }
    }
    var svg = svgEl(doc, "svg", {
      "class": "nis2-ra-svg",
      "viewBox": "0 0 760 " + maxY,
      "role": "img",
      "aria-label": bp.title + " interactive architecture diagram"
    });

    // Arrowhead markers
    var defs = svgEl(doc, "defs", {});
    var markerDefs = [
      ["mk-artifact", "#4fd1e0"],
      ["mk-governance", "#a99cf5"],
      ["mk-telemetry", "#3ad29f"],
      ["mk-dim", "#475569"]
    ];
    for (var m = 0; m < markerDefs.length; m++) {
      var mk = svgEl(doc, "marker", {
        id: markerDefs[m][0] + "-" + bp.id,
        viewBox: "0 0 10 10",
        refX: "8",
        refY: "5",
        markerWidth: "7",
        markerHeight: "7",
        orient: "auto-start-reverse"
      });
      mk.appendChild(svgEl(doc, "path", { d: "M 0 1 L 10 5 L 0 9 z", fill: markerDefs[m][1] }));
      defs.appendChild(mk);
    }
    svg.appendChild(defs);

    // Edges layer (rendered under nodes)
    var edgeEls = [];
    var edgesGroup = svgEl(doc, "g", { "class": "nis2-ra-edges" });
    for (var ei = 0; ei < bp.edges.length; ei++) {
      var edge = bp.edges[ei];
      var eg = svgEl(doc, "g", {
        "class": "nis2-ra-edge nis2-ra-edge-" + edge.kind,
        "data-from": edge.from,
        "data-to": edge.to
      });
      var path = svgEl(doc, "path", {
        "d": edge.d,
        "fill": "none",
        "marker-end": "url(#mk-" + edge.kind + "-" + bp.id + ")"
      });
      eg.appendChild(path);
      edgesGroup.appendChild(eg);
      edgeEls.push({ edge: edge, g: eg });
    }
    svg.appendChild(edgesGroup);

    // Nodes layer (interactive SVG groups)
    var nodeEls = [];
    var nodesGroup = svgEl(doc, "g", { "class": "nis2-ra-nodes" });
    for (var ni = 0; ni < bp.nodes.length; ni++) {
      var nd = bp.nodes[ni];
      var ng = svgEl(doc, "g", {
        "class": "nis2-ra-svg-node nis2-ra-hue-" + nd.hue + (nd.isFoundation ? " nis2-ra-foundation" : ""),
        "role": "button",
        "tabindex": "0",
        "data-stage-id": nd.id,
        "aria-label": (nd.isFoundation ? "Foundation Layer: " : ("Stage " + nd.step + ": ")) + nd.shortTitle + " (" + nd.stack + ")"
      });
      ng.appendChild(svgEl(doc, "rect", {
        x: nd.x, y: nd.y, width: nd.w, height: nd.h, rx: 8, ry: 8, "class": "nis2-ra-node-rect"
      }));
      if (nd.isFoundation) {
        // Foundation pill badge instead of sequential step number
        ng.appendChild(svgEl(doc, "rect", {
          x: nd.x + 12, y: nd.y + 11, width: 84, height: 20, rx: 10, ry: 10, "class": "nis2-ra-node-badge"
        }));
        ng.appendChild(svgEl(doc, "text", {
          x: nd.x + 54, y: nd.y + 24, "text-anchor": "middle", "class": "nis2-ra-node-num"
        }, "FOUNDATION"));
        ng.appendChild(svgEl(doc, "text", {
          x: nd.x + 106, y: nd.y + 26, "class": "nis2-ra-svg-title"
        }, nd.shortTitle));
      } else {
        // Step badge circle
        ng.appendChild(svgEl(doc, "circle", {
          cx: nd.x + 20, cy: nd.y + 22, r: 11, "class": "nis2-ra-node-badge"
        }));
        ng.appendChild(svgEl(doc, "text", {
          x: nd.x + 20, y: nd.y + 26, "text-anchor": "middle", "class": "nis2-ra-node-num"
        }, String(nd.step)));
        // Title
        ng.appendChild(svgEl(doc, "text", {
          x: nd.x + 38, y: nd.y + 26, "class": "nis2-ra-svg-title"
        }, nd.shortTitle));
      }
      // Stack subtitle (only truncate on narrow boxes, keep full text on wide foundation bars)
      var maxStackLen = nd.w > 400 ? 96 : 32;
      var stackText = nd.stack.length > maxStackLen ? nd.stack.slice(0, maxStackLen - 1) + "\u2026" : nd.stack;
      ng.appendChild(svgEl(doc, "text", {
        x: nd.x + 14, y: nd.y + 46, "class": "nis2-ra-svg-stack"
      }, stackText));
      // ENISA refs line (wraps cleanly onto 2 lines inside narrow boxes when > 4 refs)
      var refs = [];
      for (var ri = 0; ri < nd.enisaControls.length; ri++) {
        refs.push(nd.enisaControls[ri].ref);
      }
      if (refs.length <= 4 || nd.w > 400) {
        ng.appendChild(svgEl(doc, "text", {
          x: nd.x + 14, y: nd.y + nd.h - 11, "class": "nis2-ra-svg-refs"
        }, "ENISA " + refs.join(", ")));
      } else {
        var line1 = "ENISA " + refs.slice(0, 4).join(", ");
        var line2 = refs.slice(4).join(", ");
        var refsText = svgEl(doc, "text", {
          x: nd.x + 14, y: nd.y + nd.h - 22, "class": "nis2-ra-svg-refs"
        });
        refsText.appendChild(svgEl(doc, "tspan", { x: nd.x + 14, dy: "0" }, line1));
        refsText.appendChild(svgEl(doc, "tspan", { x: nd.x + 14, dy: "13" }, line2));
        ng.appendChild(refsText);
      }

      nodesGroup.appendChild(ng);
      nodeEls.push({ index: ni, node: nd, g: ng });
    }
    svg.appendChild(nodesGroup);
    canvasWrap.appendChild(svg);

    // Line-key legend below SVG
    var legend = el(doc, "div", "nis2-ra-legend");
    var legItems = [
      ["nis2-ra-leg-artifact", "Solid cyan: Artifact / Image / Auth flow"],
      ["nis2-ra-leg-governance", "Dashed violet: Git / Governance / Policy loop"],
      ["nis2-ra-leg-telemetry", "Dotted emerald: SBOM / VEX / Audit telemetry"]
    ];
    for (var li = 0; li < legItems.length; li++) {
      var item = el(doc, "span", "nis2-ra-leg-item");
      item.appendChild(el(doc, "span", "nis2-ra-leg-swatch " + legItems[li][0], ""));
      item.appendChild(doc.createTextNode(legItems[li][1]));
      legend.appendChild(item);
    }
    canvasWrap.appendChild(legend);
    workspace.appendChild(canvasWrap);

    // Right pane: Sticky Inspector Rail
    var rail = el(doc, "aside", "nis2-ra-rail");
    rail.setAttribute("aria-label", "Stage inspector");
    workspace.appendChild(rail);

    sheet.appendChild(workspace);

    // One-line cross-blueprint link strip tying the 3 views together
    if (Array.isArray(bp.relatedBlueprints) && bp.relatedBlueprints.length > 0) {
      var cross = el(doc, "div", "nis2-ra-cross");
      cross.appendChild(el(doc, "span", "nis2-ra-cross-lbl", "Connected blueprints:"));
      for (var rbi = 0; rbi < bp.relatedBlueprints.length; rbi++) {
        (function (rel) {
          var item = el(doc, "span", "nis2-ra-cross-item");
          item.appendChild(doc.createTextNode(rel.prefix + " "));
          var linkBtn = el(doc, "button", "nis2-ra-cross-btn", rel.label);
          linkBtn.setAttribute("type", "button");
          linkBtn.setAttribute("data-jump-blueprint", rel.id);
          linkBtn.addEventListener("click", function () {
            for (var bi = 0; bi < BLUEPRINTS.length; bi++) {
              if (BLUEPRINTS[bi].id === rel.id) {
                stopPlay();
                activeBlueprintIndex = bi;
                activeStageIndex = 0;
                buildStudio(doc, host);
                break;
              }
            }
          });
          item.appendChild(linkBtn);
          cross.appendChild(item);
        })(bp.relatedBlueprints[rbi]);
      }
      sheet.appendChild(cross);
    }

    host.appendChild(sheet);

    host.appendChild(el(doc, "p", "nis2-ra-footnote",
      "Illustrative reference architecture only — not an official Red Hat or ENISA endorsement. Product capabilities reflect verified entries in data/redhat-solutions.json. Organisational, HR, and physical controls remain outside these technical blueprints."));

    // In-place state sync (zero DOM teardown -> zero scroll jump!)
    function syncActiveState() {
      var activeNode = (activeStageIndex >= 0 && activeStageIndex < bp.nodes.length)
        ? bp.nodes[activeStageIndex]
        : null;

      narr.textContent = activeNode ? activeNode.narration : bp.overviewNote;

      // Update phase chips
      for (var c = 0; c < chipButtons.length; c++) {
        var isSel = chipButtons[c].index === activeStageIndex;
        chipButtons[c].btn.setAttribute("aria-pressed", isSel ? "true" : "false");
      }

      // Update view mode toggle (if present on this blueprint)
      if (btnModeTour && btnModePassport) {
        btnModeTour.setAttribute("aria-pressed", activeViewMode === "tour" ? "true" : "false");
        btnModePassport.setAttribute("aria-pressed", activeViewMode === "passport" ? "true" : "false");
      }

      // Update SVG nodes
      for (var n = 0; n < nodeEls.length; n++) {
        var isAct = activeNode && nodeEls[n].index === activeStageIndex;
        var isDim = activeNode && !isAct;
        var cls = "nis2-ra-svg-node nis2-ra-hue-" + nodeEls[n].node.hue + (nodeEls[n].node.isFoundation ? " nis2-ra-foundation" : "");
        if (isAct) {
          cls += " is-active";
        } else if (isDim) {
          cls += " is-dim";
        }
        nodeEls[n].g.setAttribute("class", cls);
        nodeEls[n].g.setAttribute("aria-pressed", isAct ? "true" : "false");
      }

      // Update SVG edges (light up edges connected to active node)
      for (var e = 0; e < edgeEls.length; e++) {
        var ed = edgeEls[e].edge;
        var connected = !activeNode || ed.from === activeNode.id || ed.to === activeNode.id;
        var ecls = "nis2-ra-edge nis2-ra-edge-" + ed.kind + (connected ? (activeNode ? " is-lit" : "") : " is-dim");
        edgeEls[e].g.setAttribute("class", ecls);
      }

      // Update Play button text
      btnPlay.textContent = playTimer !== null ? "\u23F8 Pause" : "\u25B6 Play";
      updateInspector(doc, rail, bp);
    }

    // Wire events
    if (btnModeTour && btnModePassport) {
      btnModeTour.addEventListener("click", function () {
        activeViewMode = "tour";
        syncActiveState();
      });
      btnModePassport.addEventListener("click", function () {
        activeViewMode = "passport";
        syncActiveState();
      });
    }

    for (var cbIdx = 0; cbIdx < chipButtons.length; cbIdx++) {
      (function (item) {
        item.btn.addEventListener("click", function () {
          stopPlay();
          activeStageIndex = item.index;
          syncActiveState();
        });
      })(chipButtons[cbIdx]);
    }

    for (var nIdx = 0; nIdx < nodeEls.length; nIdx++) {
      (function (item) {
        item.g.addEventListener("click", function () {
          stopPlay();
          activeStageIndex = item.index;
          syncActiveState();
        });
        item.g.addEventListener("keydown", function (ev) {
          if (ev && (ev.key === "Enter" || ev.key === " ")) {
            if (typeof ev.preventDefault === "function") {
              ev.preventDefault();
            }
            stopPlay();
            activeStageIndex = item.index;
            syncActiveState();
          }
        });
      })(nodeEls[nIdx]);
    }

    btnPrev.addEventListener("click", function () {
      stopPlay();
      if (activeStageIndex <= 0) {
        activeStageIndex = bp.nodes.length - 1;
      } else {
        activeStageIndex--;
      }
      syncActiveState();
    });

    btnNext.addEventListener("click", function () {
      stopPlay();
      if (activeStageIndex < 0 || activeStageIndex >= bp.nodes.length - 1) {
        activeStageIndex = 0;
      } else {
        activeStageIndex++;
      }
      syncActiveState();
    });

    btnPlay.addEventListener("click", function () {
      if (playTimer !== null) {
        stopPlay();
        syncActiveState();
        return;
      }
      if (activeStageIndex < 0 || activeStageIndex >= bp.nodes.length - 1) {
        activeStageIndex = 0;
      } else {
        activeStageIndex++;
      }
      syncActiveState();
      playTimer = setInterval(function () {
        if (activeStageIndex >= bp.nodes.length - 1) {
          stopPlay();
          syncActiveState();
          return;
        }
        activeStageIndex++;
        syncActiveState();
      }, 4500);
      syncActiveState();
    });

    syncActiveState();
  }

  function mount(host, doc) {
    stopPlay();
    mountedHost = host || null;
    mountedDoc = doc || (typeof document !== "undefined" ? document : null);
    if (mountedHost && mountedDoc) {
      buildStudio(mountedDoc, mountedHost);
    }
  }

  function refresh() {
    // Harmless no-op when already mounted (preserves active stage & prevents scroll jump).
    if (mountedHost && mountedDoc && !mountedHost.firstChild) {
      buildStudio(mountedDoc, mountedHost);
    }
  }

  function setStage(index) {
    var bp = currentBlueprint();
    if (typeof index === "number" && index >= -1 && index < bp.nodes.length) {
      activeStageIndex = index;
    }
  }

  function setBlueprint(index) {
    if (typeof index === "number" && index >= 0 && index < BLUEPRINTS.length) {
      stopPlay();
      activeBlueprintIndex = index;
      activeStageIndex = 0;
      if (mountedHost && mountedDoc) {
        buildStudio(mountedDoc, mountedHost);
      }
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
    BLUEPRINTS: BLUEPRINTS,
    STAGES: STAGES,
    mount: mount,
    refresh: refresh,
    setStage: setStage,
    setBlueprint: setBlueprint,
    init: init
  };

  if (typeof document !== "undefined") {
    document.addEventListener("DOMContentLoaded", init);
  }
})(typeof window !== "undefined" ? window : globalThis);

if (typeof module !== "undefined") {
  module.exports = typeof window !== "undefined" ? window.NIS2 : globalThis.NIS2;
}
