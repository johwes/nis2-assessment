#!/usr/bin/env node
// NIS-092b: Reality Check litmus checks for all 53 questions (212 checks).
// Verbatim from docs/scoring-helper-checks-catalog.md (reviewed draft).
// Vendor-neutral, plain text, no product or vendor names.
// Each entry: baseline[3] (Level 3) + optimised[1] (Level 4).
// Node only, zero dependencies.

"use strict";

const SELF_CHECKS = {
  "1-1-policy-security": {
    baseline: [
      "Can you produce dated board or executive minutes showing active approval (not just IT sign-off) of your current information security policy within the last 12 months?",
      "Does the policy explicitly cover all required Annex 1.1 areas — risk, roles, incident handling, continuity, supply chain, lifecycle, effectiveness, training, crypto, HR, access, assets, and physical (all areas must be covered — otherwise No)?",
      "Can you show acknowledgement records confirming employees and key contractors have received and accepted the current policy?",
    ],
    optimised: [
      "Do compliance KPIs and incident/regulatory changes trigger tracked policy updates and board reviews throughout the year?",
    ],
  },
  "1-2-roles-responsibilities": {
    baseline: [
      "Is a named person formally accountable (with management reporting line and authority) for security governance, risk, incident response, and each critical system?",
      "Are conflicting duties separated so no single person can deploy production changes, self-approve them, and erase their own audit logs?",
      "Are security roles and responsibilities documented (e.g., RACI/job descriptions) and reviewed when teams or leadership change?",
    ],
    optimised: [
      "Are segregation-of-duties conflicts checked automatically against live access rights, with quarterly executive trend reporting on role gaps and reassignment speed?",
    ],
  },
  "2-1-risk-framework": {
    baseline: [
      "Do you use a documented risk methodology with management-approved likelihood/impact scales and risk tolerance covering IT, cloud, OT (where applicable), and key suppliers?",
      "Does your latest risk register link every high/medium risk to a named owner, target due date, and signed management acceptance for any residual risk?",
      "Has the risk assessment been updated within the last 12 months and after any major architecture or threat change (if applicable)?",
    ],
    optimised: [
      "Do live vulnerability telemetry, threat intelligence, and incident trends continuously update risk scores and treatment priorities?",
    ],
  },
  "2-2-compliance-monitoring": {
    baseline: [
      "Do you run scheduled technical and procedural compliance checks across all in-scope systems (not just before an external audit)?",
      "Is every temporary policy exception logged with compensating controls, named approver, and a hard expiry date?",
      "Are non-compliant findings tracked in tickets to verified remediation?",
    ],
    optimised: [
      "Does automated continuous compliance monitoring detect technical baseline drift in near real time and feed time-bound exception dashboards?",
    ],
  },
  "2-3-independent-review": {
    baseline: [
      "Have your security measures and incident handling been reviewed by qualified reviewers independent of the team operating them (internal audit or external specialists)?",
      "Are independent review reports delivered directly to senior management with scope and findings documented?",
      "Are audit findings tracked to verified closure with owners and deadlines?",
    ],
    optimised: [
      "Do independent reviews follow a multi-year risk-based assurance programme with recurring-finding trend analysis?",
    ],
  },
  "3-1-incident-policy": {
    baseline: [
      "Does an approved incident policy define roles, 24/7 or on-call escalation, evidence preservation, and NIS2 notification timelines (24h early warning, 72h notification, 1-month final report; trust services: notification at 24h)?",
      "If an incident starts Friday at 22:00, can your on-call team reach legal, management, CSIRT, and key suppliers via verified out-of-band contacts?",
      "Has the incident handling policy been tested (tabletop or live drill) and reviewed within the last 12 months?",
    ],
    optimised: [
      "Do regular multi-disciplinary exercises (including out-of-hours, executive, and CSIRT/supplier coordination) continuously refine the policy?",
    ],
  },
  "3-2-monitoring-logging": {
    baseline: [
      "Do security logs from networks, firewalls, identity providers, Linux/Windows servers, containers, and critical apps stream to a central, time-synchronised log platform?",
      "Are logs protected against tampering/deletion with defined retention periods and monitored pipeline health?",
      "Are correlation rules actively triaged (including alerts for upstream/open-source vulnerabilities), not just archived?",
    ],
    optimised: [
      "Does detection engineering continuously tune rules against current threat frameworks and trigger automated response workflows?",
    ],
  },
  "3-3-event-reporting": {
    baseline: [
      "Do all staff and contractors know a single, simple channel to report suspicious events (phishing, anomalies, lost devices) promptly?",
      "Do automated security alerts route reliably into an actively monitored triage queue, including outside business hours?",
      "Can you show evidence (onboarding material, reporting templates, or simulation exports) that personnel actually use the reporting channel?",
    ],
    optimised: [
      "Do one-click reporting tools combine with automated alert enrichment and measured time-to-report metrics?",
    ],
  },
  "3-4-event-classification": {
    baseline: [
      "Do you have a written severity-tier table mapping observable impact (outage duration, users affected, data exposure, malicious/cross-border flags) to incident levels?",
      "Does the table define explicit NIS2 significant-incident thresholds so on-call staff know within hours whether a 24h early warning is triggered?",
      "Can you show sample triage tickets demonstrating consistent classification within the 24h/72h reporting clock?",
    ],
    optimised: [
      "Are alert enrichment and pre-filled regulatory notification templates automated and calibrated through timed exercises?",
    ],
  },
  "3-5-incident-response": {
    baseline: [
      "Do tested response runbooks cover containment, eradication, clean recovery from trusted sources, and forensic evidence preservation for critical systems?",
      "Can responders isolate compromised hosts, revoke tokens, and block traffic repeatably without relying on one engineer improvising manual SSH commands?",
      "Are incident actions logged with timestamps and chain-of-custody records?",
    ],
    optimised: [
      "Do automated containment and orchestration playbooks isolate workloads and verify clean eradication against strict Mean Time to Respond & Recover (MTTR) targets?",
    ],
  },
  "3-6-post-incident-review": {
    baseline: [
      "Do you produce a written post-incident review (timeline, root cause, response effectiveness) after every significant incident?",
      "Are resulting remediation actions assigned owners and tracked to verified closure?",
      "Do lessons feed back into risk registers, runbooks, detection rules, or supplier/maintainer notifications where relevant?",
    ],
    optimised: [
      "Do blameless post-incident reviews systematically measure recurrence reduction and drive automated detection/playbook updates?",
    ],
  },
  "4-1-continuity-recovery-plan": {
    baseline: [
      "Are your business continuity and disaster recovery plans backed by a dated Business Impact Analysis with approved RTO and RPO targets per critical service?",
      "Do plans document recovery order and dependencies (identity, DNS, network, cloud/containers, critical suppliers)?",
      "Have you tested and updated the plans within the last 12 months (including a cyber-attack scenario where primary systems cannot be trusted)?",
    ],
    optimised: [
      "Are failover and recovery plans validated through regular live or simulated failover drills against measured RTO/RPO targets?",
    ],
  },
  "4-2-backup-redundancy": {
    baseline: [
      "Are backups of critical data, configurations, and infrastructure-as-code stored off-site AND isolated/immutable so compromised production admin credentials cannot encrypt or delete them (both must hold — otherwise No)?",
      "Have you actually restored a critical system from backup in the last 6–12 months and recorded the verified recovery time against your RTO/RPO?",
      "Do critical services have documented redundancy (and supplier restore-test SLAs where hosted externally)?",
    ],
    optimised: [
      "Do automated, immutable, geo-redundant backups undergo scheduled automated restore verification covering infrastructure-as-code and container workloads?",
    ],
  },
  "4-3-crisis-management": {
    baseline: [
      "Do you have a named crisis team (executive, technical, legal, comms, HR) with clear decision authority and stakeholder/regulator templates?",
      "Have you tested out-of-band communication channels that work if corporate email and chat are compromised?",
      "Has the crisis team run a realistic tabletop exercise (such as multi-day ransomware or major supplier outage) within the last 12 months?",
    ],
    optimised: [
      "Do multi-disciplinary crisis exercises regularly include key suppliers/authorities with tracked improvements to crisis playbooks?",
    ],
  },
  "5-1-supply-chain-policy": {
    baseline: [
      "Do your critical commercial supplier contracts include security requirements and fast incident-notification SLAs aligned with your 24h/72h NIS2 clock?",
      "For every critical open-source or community-supported stack (OS, container platform, libraries), can you show either a commercial support/stewardship contract or a management-signed risk assessment accepting the lack of a vendor SLA?",
      "Do you actively monitor upstream security advisories and end-of-life dates for both commercial suppliers and critical open-source components?",
    ],
    optimised: [
      "Do you continuously verify build-time SBOMs and cryptographic provenance across critical dependencies, backed by a tested exit/migration plan if a supplier or upstream community stalls?",
    ],
  },
  "5-2-supplier-registry": {
    baseline: [
      "Do you maintain a single up-to-date registry of all direct ICT suppliers and service providers (not scattered across finance emails)?",
      "Does each entry list supplied products/services, operational criticality, and named 24/7 security/incident contacts?",
      "Has the registry been reviewed and updated by a named owner within the last 12 months?",
    ],
    optimised: [
      "Is the supplier registry linked to your asset inventory and risk register, tracking critical fourth-party/open-source dependencies automatically?",
    ],
  },
  "6-1-secure-acquisition": {
    baseline: [
      "Are security requirements (hardening, SSO/MFA, encryption, logging, CVE handling) mandatory criteria in tenders and open-source intake before selection?",
      "Do you verify support lifecycles and clear end-of-life commitments (who ships security fixes and until when) before adopting commercial or open-source software?",
      "Can you show dated pre-production security acceptance sign-offs for recently acquired or adopted systems?",
    ],
    optimised: [
      "Do automated security-by-design acquisition gates verify SBOMs, provenance attestations, support lifecycles, and pre-live hardening before production entry?",
    ],
  },
  "6-2-secure-development": {
    baseline: [
      "Do in-house and customised apps follow documented SSDLC rules (security requirements, peer/security code review, separated dev/test/prod environments)?",
      "Are third-party open-source dependencies and base container images vetted before use, with SBOMs (CycloneDX/SPDX) generated for critical releases?",
      "Are build artifacts and releases cryptographically signed with verified build integrity (preventing unmanaged local production builds)?",
    ],
    optimised: [
      "Do automated CI/CD gates block releases that lack SAST/DAST passes, verified build-time SBOMs, VEX/CSAF triage, and signed build provenance (SLSA/SSDF)?",
    ],
  },
  "6-3-configuration-management": {
    baseline: [
      "Do documented hardened baselines (aligned with recognised benchmarks) exist for all in-scope OS fleets, network devices, cloud accounts, and container/Kubernetes clusters?",
      "Are baselines applied consistently (not ad-hoc manual setups) with configuration changes recorded and reviewed periodically?",
      "Can you produce recent compliance/drift check evidence showing production hosts and clusters match their baselines?",
    ],
    optimised: [
      "Do declarative configuration-as-code and GitOps (plus cluster admission policy-as-code) continuously detect and remediate drift automatically?",
    ],
  },
  "6-4-change-maintenance": {
    baseline: [
      "Do production changes across servers, networks, and platforms require documented impact assessment, independent approval (such as peer PR review or change sign-off), and pre-production testing?",
      "Does every production change include a documented rollback or safe roll-forward/fallback plan and post-change verification (no live unlogged SSH edits or unreviewed direct pushes)?",
      "Are emergency changes logged and reviewed retrospectively with an immutable audit trail?",
    ],
    optimised: [
      "Do automated CI/CD and GitOps pipelines enforce peer review, automated pre-prod tests, canary/blue-green rollouts, and automated rollback or tested roll-forward recovery?",
    ],
  },
  "6-5-security-testing": {
    baseline: [
      "Do you run scheduled vulnerability scanning across networks, servers, containers, and application dependencies (not only one-off scans)?",
      "Are critical and internet-facing systems tested periodically by independent penetration testers with documented scope and reports?",
      "Are critical and high findings tracked to verified remediation and retesting?",
    ],
    optimised: [
      "Do continuous automated scanning in CI/CD and production combine with recurring red/purple-team exercises and SLA-tracked closure metrics?",
    ],
  },
  "6-6-patch-management": {
    baseline: [
      "Can you list every host, container image, or appliance affected by a newly disclosed critical CVE within hours (not days of manual spreadsheets) using your asset/software inventory?",
      "Do you enforce risk-based patch SLAs (with pre-rollout testing and deployment logs) across OS fleets, containers, appliances, and open-source libraries—not just office laptops?",
      "Are end-of-life/unsupported OS versions and software tracked and removed on a risk-based schedule (or isolated with documented compensating controls)?",
    ],
    optimised: [
      "Does automated, risk-prioritised patching (including rolling/live updates and backported library fixes) meet strict CVE SLAs with real-time compliance telemetry and verified rollback?",
    ],
  },
  "6-7-network-security": {
    baseline: [
      "Do you enforce least-privilege filtering and strong encryption in transit across perimeter, internal/API, hybrid-cloud, remote, and OT/edge links (where applicable)?",
      "Are network architecture diagrams current and firewall/routing rules periodically reviewed to remove stale or overly permissive entries?",
      "Is network traffic actively monitored for anomalies and unauthorised flows?",
    ],
    optimised: [
      "Do zero-trust controls combine firewall-rules-as-code, encrypted east-west/north-south traffic, and automated response to unauthorised lateral movement?",
    ],
  },
  "6-8-network-segmentation": {
    baseline: [
      "Are critical production, OT/industrial (where applicable), administration, corporate IT, and guest networks isolated into distinct zones with default-deny inter-zone rules?",
      "Do container/cloud workloads enforce network policies to block lateral movement, and does IT-to-OT traffic pass only through monitored DMZ/proxy points (where applicable)?",
      "Can you show a dated inter-zone access review verifying stale rules were removed?",
    ],
    optimised: [
      "Do fine-grained micro-segmentation and CI/CD-verified network policies enforce default-deny east-west and IT/OT isolation with continuous flow validation?",
    ],
  },
  "6-9-malware-protection": {
    baseline: [
      "Is managed, up-to-date anti-malware / endpoint detection (EPP/EDR) deployed across workstations, email/web gateways, and servers with central alerting?",
      "Do servers and container runtimes enforce execution controls (such as application allow-listing, integrity checks, or signed-image admission) blocking unverified binaries/images?",
      "Can you show alert logs verifying malware or runtime threats are quarantined and resolved?",
    ],
    optimised: [
      "Do layered prevention and runtime threat detection enforce cryptographic signature/provenance admission across all hosts and containers with automated containment?",
    ],
  },
  "6-10-vulnerability-disclosure": {
    baseline: [
      "Do you publish an external vulnerability-reporting channel (such as security.txt) with clear intake and response handling?",
      "Are commercial vendor advisories and upstream open-source CVEs triaged centrally using structured severity scoring (e.g., CVSS/EPSS) and tracked to SLA closure?",
      "Do you have a documented process to coordinate vulnerability disclosure with suppliers, open-source maintainers, or national CSIRTs?",
    ],
    optimised: [
      "Does automated vulnerability intake correlate SBOM and VEX/CSAF data with threat intelligence to drive SLA-tracked remediation across commercial and open-source stacks?",
    ],
  },
  "7-1-effectiveness-policy": {
    baseline: [
      "Is there a management-approved policy defining how you verify that cybersecurity controls actually work (scope, methods, cadence, roles)?",
      "Does the policy require technical tests, audits, KPIs, and exercises (not just paperwork checks)?",
      "Does it define regular reporting of effectiveness results to senior management / the board?",
    ],
    optimised: [
      "Does the policy tie live technical metrics, audit outcomes, and exercise results directly to executive risk appetite and governance investment decisions?",
    ],
  },
  "7-2-effectiveness-measurement": {
    baseline: [
      "Do you track concrete technical and operational KPIs (e.g., patch SLA rates, MFA coverage, backup restore success, baseline drift, Mean Time to Recovery (MTTR)) rather than only self-reported checklists?",
      "Is effectiveness evidence pulled from repeatable technical checks or system telemetry (not manual pre-audit screenshots)?",
      "Can you show recent dated management reports presenting control effectiveness trends and open gaps?",
    ],
    optimised: [
      "Does automated continuous control monitoring feed live executive dashboards via APIs and trigger corrective workflows when control performance degrades?",
    ],
  },
  "7-3-effectiveness-review": {
    baseline: [
      "Are your effectiveness-assessment policy, KPIs, and testing methods reviewed on a planned schedule with dated review records?",
      "Do significant incidents, major architecture shifts (e.g., cloud/container adoption), or audit findings trigger updates to what you measure?",
      "Are stale metrics retired and replaced when they no longer reflect real risk?",
    ],
    optimised: [
      "Are assessment KPIs continuously calibrated against incident post-mortems, repeat-finding trends, and emerging threats, with tracked management sign-off on every change?",
    ],
  },
  "8-1-awareness-hygiene": {
    baseline: [
      "Do all staff and contractors receive practical cyber hygiene guidance (phishing, safe remote work, password/MFA hygiene, incident reporting) at onboarding and regularly thereafter?",
      "Can you show participation records proving who completed awareness briefings and when?",
      "Do you reinforce awareness through practical exercises (such as phishing simulations) or multi-channel updates?",
    ],
    optimised: [
      "Does ongoing awareness combine realistic simulations, targeted micro-learning, and behavioural metrics that drive continual improvement?",
    ],
  },
  "8-2-security-training": {
    baseline: [
      "Can you produce verifiable completion records showing management bodies (board/executives) have completed mandatory cybersecurity risk-management training (NIS2 Art. 20)?",
      "Do technical roles (sysadmins, developers, cloud/Kubernetes operators, incident responders) receive periodic role-based security training?",
      "Is training completion tracked in a role-based matrix and reviewed periodically?",
    ],
    optimised: [
      "Does role-based and executive training include hands-on labs, board cyber-crisis simulations, and competency-matrix tracking updated from real incidents?",
    ],
  },
  "9-1-cryptography-policy": {
    baseline: [
      "Does an approved cryptography policy specify where encryption and digital signatures are mandatory (external/internal transit, sensitive data at rest, backups, artifact signing)?",
      "Are cryptographic requirements linked directly to asset classification and risk assessments?",
      "Is the policy communicated to engineering/ops teams and reviewed periodically?",
    ],
    optimised: [
      "Is the cryptography policy enforced via platform-wide crypto profiles with post-quantum readiness planning continuously verified against classifications?",
    ],
  },
  "9-2-crypto-requirements": {
    baseline: [
      "Do written standards specify approved algorithms, protocols (e.g., TLS 1.2+/strong SSH ciphers), and minimum key lengths while prohibiting weak/legacy ciphers?",
      "Do formal key-management procedures govern generation, secure storage (HSM/vault), rotation, backup, and revocation?",
      "Can you show a maintained certificate/key inventory or renewal log preventing surprise expiry outages and unmanaged private-key copies?",
    ],
    optimised: [
      "Do automated system-wide crypto policies and automated certificate/key lifecycle management enforce approved algorithms everywhere with full audit logs?",
    ],
  },
  "9-3-crypto-review": {
    baseline: [
      "Do you know which protocols, certificates, and ciphers are currently running across in-scope external and internal services?",
      "Are cryptographic policies and live implementations reviewed on a planned schedule against current state-of-the-art guidance?",
      "Do you maintain a documented migration plan to replace deprecated algorithms or legacy protocols before they fail audits or break?",
    ],
    optimised: [
      "Does automated cryptographic discovery feed a living CBOM with proactive deprecation roadmaps and crypto-agility readiness?",
    ],
  },
  "10-1-hr-security": {
    baseline: [
      "Are security and confidentiality responsibilities communicated before hiring and written into both employee and contractor agreements?",
      "Do HR, legal, and security coordinate so temporary/agency staff face the same baseline security obligations as permanent employees?",
      "Are ongoing security responsibilities reinforced throughout employment?",
    ],
    optimised: [
      "Are HR and security workflows tightly integrated across the entire personnel lifecycle with audited compliance and automated triggers?",
    ],
  },
  "10-2-background-verification": {
    baseline: [
      "Are background and qualification checks applied proportionately to role risk (in line with local employment law) before granting access?",
      "Do checks cover both permanent hires and contractors (directly or via contractual agency assurance) for privileged/sensitive roles?",
      "Can you produce a dated screening completion log?",
    ],
    optimised: [
      "Does risk-tiered screening cover hiring, internal transfers into privileged roles, and periodic re-verification (where permitted), integrated with access approval gates?",
    ],
  },
  "10-3-termination-procedures": {
    baseline: [
      "Does HR trigger a tracked workflow on exit or role change that revokes or adjusts physical badges, corporate SSO/VPN, local Linux/OS accounts, SSH keys, cloud/cluster roles, and third-party tools?",
      "Can you show completed offboarding tickets with timestamps verifying timely revocation across non-SSO/local accounts (not just corporate email)?",
      "Are post-employment confidentiality obligations reaffirmed and asset returns verified?",
    ],
    optimised: [
      "Do HR-driven automated identity lifecycle workflows revoke logical and physical access immediately on exit/transfer, verified by regular reconciliation against active HR rosters?",
    ],
  },
  "10-4-disciplinary-process": {
    baseline: [
      "Is there a formal, communicated HR disciplinary procedure explicitly covering intentional or repeated security policy violations (aligned with labour law)?",
      "Are security and HR both involved to ensure fair, consistent handling (while encouraging blame-free reporting of honest mistakes)?",
      "Are redacted governance records maintained where cases occur?",
    ],
    optimised: [
      "Is the disciplinary process integrated with incident investigation and HR governance and periodically reviewed for fairness and effectiveness?",
    ],
  },
  "11-1-access-policy": {
    baseline: [
      "Does a management-approved access control policy define least privilege, need-to-know, and segregation of duties across corporate IT, servers, cloud, containers, OT (where applicable), and third parties?",
      "Does it define account types, approval authority, session timeouts, and review cadence?",
      "Can you show a dated policy review record with approver sign-off?",
    ],
    optimised: [
      "Is the access policy enforced through role/attribute-based access models with continuous compliance checks and regular executive access-risk reviews?",
    ],
  },
  "11-2-access-rights": {
    baseline: [
      "Does granting or modifying access across corporate apps, servers, and clusters require documented owner approval (not informal chat requests)?",
      "Are access rights updated promptly on role change and revoked on exit across both human and non-human/service accounts?",
      "Can you show a dated periodic access-rights recertification sign-off proving stale or excess permissions were actually removed?",
    ],
    optimised: [
      "Does automated identity governance enforce role-based provisioning, scheduled manager recertification campaigns, and automated orphan-account detection?",
    ],
  },
  "11-3-privileged-accounts": {
    baseline: [
      "Are privileged accounts (root, sudo, domain/cloud/Kubernetes admin) strictly separated from daily user accounts and restricted to authorised staff?",
      "Are shared root passwords and unmanaged static SSH authorized_keys files eliminated (or vaulted with rotation and periodic review)?",
      "Can you audit who executed privileged commands (e.g., sudo or cluster-admin actions) on a production system last week?",
    ],
    optimised: [
      "Do all privileged sessions use just-in-time elevation, short-lived SSH certificates/ephemeral vaulted credentials, session recording, and automated discovery/quarantine of unauthorised SSH keys?",
    ],
  },
  "11-4-admin-systems": {
    baseline: [
      "Are administration interfaces — including Kubernetes/cloud control planes, hypervisors, CI/CD runners, and out-of-band BMC controllers — isolated on dedicated management networks and hardened?",
      "Are admins required to connect through audited bastion/jump hosts, identity-aware proxies (ZTNA), or dedicated hardened administration workstations (never directly from general internet-browsing laptops)?",
      "Can you show administrative access logs confirming sessions originate only from authorised bastions, ZTNA proxies, or hardened admin endpoints?",
    ],
    optimised: [
      "Do dedicated hardened privileged-access workstations and audited bastion tiers enforce hardware-backed MFA and continuous device-posture verification before opening admin sessions?",
    ],
  },
  "11-5-identification": {
    baseline: [
      "Does every human user and non-human/service identity (API keys, CI/CD tokens, service principals) have a unique identifier, with shared generic logins prohibited (or strictly break-glass, vaulted, and logged)?",
      "Do you maintain a complete inventory of active corporate, local OS, vendor, and service accounts?",
      "Does every non-human/service account have a named human owner?",
    ],
    optimised: [
      "Do federated identity and automated account discovery eliminate unmanaged local accounts and automatically quarantine stale or orphaned service identities?",
    ],
  },
  "11-6-authentication": {
    baseline: [
      "Are strong authentication rules (password/passphrase rules, brute-force lockout/throttling, secure credential storage) enforced consistently across corporate portals, servers, SSH keys, and APIs?",
      "Do you prevent hardcoded passwords and API secrets in source code, config files, and CI/CD pipelines (via secret scanning and vaulting)?",
      "Are machine credentials and SSH keys rotated on a defined lifecycle?",
    ],
    optimised: [
      "Do phishing-resistant authentication, automated secret discovery in repos/CI, and short-lived dynamic secrets/SSH certificates protect all human and machine logins?",
    ],
  },
  "11-7-mfa": {
    baseline: [
      "Is MFA enforced across all privileged accounts, remote access, and critical systems — including direct server SSH, Kubernetes/cloud APIs, internal admin consoles, and third-party remote access (all applicable paths covered, except formally documented legacy exceptions — otherwise No)?",
      "Are MFA reset and account recovery flows tightly verified against social engineering?",
      "Is every rare non-MFA legacy exception documented with compensating controls and an expiry date?",
    ],
    optimised: [
      "Is phishing-resistant MFA (such as FIDO2/WebAuthn or smartcards) enforced across all privileged, remote, and critical access paths with continuous conditional-access verification?",
    ],
  },
  "12-1-asset-classification": {
    baseline: [
      "Do you have a documented classification scheme defining sensitivity and criticality tiers and mapping each tier to protection rules?",
      "Are classification labels and named owners actually applied to systems, databases, repositories, and data stores (not just written in a policy)?",
      "Are asset classifications reviewed when system sensitivity or business criticality changes?",
    ],
    optimised: [
      "Is classification metadata integrated into your CMDB, data-loss prevention, and access policies to enforce handling and encryption automatically?",
    ],
  },
  "12-2-asset-handling": {
    baseline: [
      "Do practical handling procedures specify storage, labelling, transfer, retention, and secure disposal rules for each classification tier?",
      "Is sensitive production data prevented from being copied unmasked into developer test environments or personal cloud drives?",
      "Can you show media sanitisation or secure disposal certificates for decommissioned drives and sensitive media?",
    ],
    optimised: [
      "Do automated data-handling controls, encrypted transfer channels, and certified sanitisation workflows enforce classification rules continuously with lifecycle audit trails?",
    ],
  },
  "12-3-removable-media": {
    baseline: [
      "Does a documented policy restrict removable media (USB drives, external disks) to authorised business cases with mandatory encryption and malware scanning?",
      "Are technical port controls enforced on endpoints/servers where feasible?",
      "Are legitimate exceptions (such as field-maintenance drives for remote sites) formally approved, encrypted, and logged with expiry?",
    ],
    optimised: [
      "Do endpoint and host device-control policies automatically block unauthorised removable media, enforce encryption on approved devices, and alert on violations?",
    ],
  },
  "12-4-asset-inventory": {
    baseline: [
      "Does your inventory cover all in-scope hardware, VMs, Linux/Windows hosts, Kubernetes clusters, cloud services, commercial software, and open-source components (not just laptops/appliances)?",
      "Does each asset carry a named owner, classification, and end-of-life/support status?",
      "Can you show a recent reconciliation record comparing live network/cluster discovery against your authoritative asset inventory or CMDB?",
    ],
    optimised: [
      "Does automated asset and software discovery (including build-time SBOM/package inventories) continuously reconcile live infrastructure against the CMDB and flag shadow IT and EOL assets in real time?",
    ],
  },
  "12-5-asset-return": {
    baseline: [
      "Do offboarding and transfer checklists cover physical return of laptops, phones, badges, and hardware tokens for both employees and contractors?",
      "Are organisational data copies on mobile/BYOD devices and virtual/cloud test machines securely wiped or deleted on exit?",
      "Can you show signed return forms or remote-wipe logs for recent exits, reconciled against the asset inventory?",
    ],
    optimised: [
      "Does HR offboarding automatically trigger asset-return tracking, remote lock/wipe verification, and inventory reconciliation before tickets can close?",
    ],
  },
  "13-1-supporting-utilities": {
    baseline: [
      "Do critical facilities and server rooms have redundant power (UPS and generators), climate/cooling control, and dual connectivity paths?",
      "Do supporting utilities undergo scheduled preventive maintenance and load/failover testing?",
      "Can you produce dated UPS battery and generator failover test logs across all critical sites (including secondary/aggregation rooms)?",
    ],
    optimised: [
      "Do continuously monitored redundant utilities with automated failover telemetry and regular full-load drills protect all core and edge facilities?",
    ],
  },
  "13-2-physical-threats": {
    baseline: [
      "Have all critical locations been assessed for physical and environmental threats (fire, flood, heat, humidity, physical damage)?",
      "Are fire detection/suppression, water-leak, and temperature/humidity controls installed and maintained across both primary data centres and regional equipment rooms?",
      "Can you show dated inspection and maintenance records confirming those environmental controls are tested and operational?",
    ],
    optimised: [
      "Does real-time environmental telemetry feed 24/7 monitoring with automated alerts, redundant containment, and periodic independent physical risk reviews?",
    ],
  },
  "13-3-perimeter-access": {
    baseline: [
      "Do physical perimeters and server/network rooms enforce individual badge or biometric access (no shared door PINs or untracked keys) with logged entry/exit?",
      "Are visitors signed in, escorted, and logged, and are sensitive server cabinets locked?",
      "Are physical access lists reviewed periodically and revoked promptly when staff or contractors leave?",
    ],
    optimised: [
      "Do multi-layered controls (mantraps/biometrics, CCTV integrated with access logs, automated HR-triggered badge revocation, and periodic physical penetration/tailgating tests) protect all critical sites?",
    ],
  }
};

if (require.main === module) {
  const ids = Object.keys(SELF_CHECKS);
  const total = ids.reduce(
    (n, id) => n + SELF_CHECKS[id].baseline.length + SELF_CHECKS[id].optimised.length,
    0
  );
  console.log("self-checks: questions=" + ids.length + " checks=" + total);
}

module.exports = { SELF_CHECKS };
