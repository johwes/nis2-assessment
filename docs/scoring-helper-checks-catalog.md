# Reality Check Litmus Catalog — All 53 Questions (Draft for Review)

> **Status:** Historical pre-implementation research catalog accompanying [docs/scoring-helper-prototype-spec.md](scoring-helper-prototype-spec.md). The live, authoritative source of truth for all 212 checks is [content-src/self-checks.js](../content-src/self-checks.js).  
> **Method & prior art:** Grounded in ENISA Technical Implementation Guidance v1.0 (June 2025, Reg. EU 2024/2690, CC BY 4.0), which remains the **sole source of record**. Diagnostic phrasing is patterned on **UK NCSC CAF v4.0 Indicators of Good Practice (IGPs)** (*"evidence, not intentions; test how controls operate under pressure"*) and **CISA CPG 2.0** (pattern inspiration only — UK/US guidance is not NIS2 law). All 212 checks are vendor-neutral and aligned with each question's Level 3 (ENISA baseline) and Level 4 (Optimised) rubrics.

Each question carries **3 Baseline (Level 3)** checks (`B1`–`B3`) and **1 Optimised (Level 4)** check (`O1`).  
**All-or-nothing rule:** When a check lists multiple parts, tick **Yes** only if all parts hold across your in-scope estate (otherwise leave unchecked).  
**Scoring rule:** `0/3` baseline → Level 0–1 (no auto-apply); `1/3` → Level 1; `2/3` → Level 2; `3/3` → Level 3; `3/3 + O1` → Level 4 (`O1` alone without all 3 baseline checks never unlocks Level 4).

---

## Chapter 1 — Policy on the Security of Network and Information Systems

### `1-1-policy-security`
- **B1:** Can you produce dated board or executive minutes showing active approval (not just IT sign-off) of your current information security policy within the last 12 months?
- **B2:** Does the policy explicitly cover all required Annex 1.1 areas — risk, roles, incident handling, continuity, supply chain, lifecycle, effectiveness, training, crypto, HR, access, assets, and physical (all areas must be covered — otherwise No)?
- **B3:** Can you show acknowledgement records confirming employees and key contractors have received and accepted the current policy?
- **O1:** Do compliance KPIs and incident/regulatory changes trigger tracked policy updates and board reviews throughout the year?

### `1-2-roles-responsibilities`
- **B1:** Is a named person formally accountable (with management reporting line and authority) for security governance, risk, incident response, and each critical system?
- **B2:** Are conflicting duties separated so no single person can deploy production changes, self-approve them, and erase their own audit logs?
- **B3:** Are security roles and responsibilities documented (e.g., RACI/job descriptions) and reviewed when teams or leadership change?
- **O1:** Are segregation-of-duties conflicts checked automatically against live access rights, with quarterly executive trend reporting on role gaps and reassignment speed?

---

## Chapter 2 — Risk Management Policy

### `2-1-risk-framework`
- **B1:** Do you use a documented risk methodology with management-approved likelihood/impact scales and risk tolerance covering IT, cloud, OT, and key suppliers?
- **B2:** Does your latest risk register link every high/medium risk to a named owner, target due date, and signed management acceptance for any residual risk?
- **B3:** Has the risk assessment been updated within the last 12 months or after your most recent major architecture or threat change?
- **O1:** Do live vulnerability telemetry, threat intelligence, and incident trends continuously update risk scores and treatment priorities?

### `2-2-compliance-monitoring`
- **B1:** Do you run scheduled technical and procedural compliance checks across all in-scope systems (not just before an external audit)?
- **B2:** Is every temporary policy exception logged with compensating controls, named approver, and a hard expiry date?
- **B3:** Are non-compliant findings tracked in tickets to verified remediation?
- **O1:** Does automated continuous compliance monitoring detect technical baseline drift in near real time and feed time-bound exception dashboards?

### `2-3-independent-review`
- **B1:** Have your security measures and incident handling been reviewed by qualified reviewers independent of the team operating them (internal audit or external specialists)?
- **B2:** Are independent review reports delivered directly to senior management with scope and findings documented?
- **B3:** Are audit findings tracked to verified closure with owners and deadlines?
- **O1:** Do independent reviews follow a multi-year risk-based assurance programme with recurring-finding trend analysis?

---

## Chapter 3 — Incident Handling

### `3-1-incident-policy`
- **B1:** Does an approved incident policy define roles, 24/7 or on-call escalation, evidence preservation, and NIS2 notification timelines (24h early warning, 72h notification, 1-month final report; trust services: notification at 24h)?
- **B2:** If an incident starts Friday at 22:00, can your on-call team reach legal, management, CSIRT, and key suppliers via verified out-of-band contacts?
- **B3:** Has the incident handling policy been tested (tabletop or live drill) and reviewed within the last 12 months?
- **O1:** Do regular multi-disciplinary exercises (including out-of-hours, executive, and CSIRT/supplier coordination) continuously refine the policy?

### `3-2-monitoring-logging`
- **B1:** Do security logs from networks, firewalls, identity providers, Linux/Windows servers, containers, and critical apps stream to a central, time-synchronised log platform?
- **B2:** Are logs protected against tampering/deletion with defined retention periods and monitored pipeline health?
- **B3:** Are correlation rules actively triaged (including alerts for upstream/open-source vulnerabilities), not just archived?
- **O1:** Does detection engineering continuously tune rules against current threat frameworks and trigger automated response workflows?

### `3-3-event-reporting`
- **B1:** Do all staff and contractors know a single, simple channel to report suspicious events (phishing, anomalies, lost devices) promptly?
- **B2:** Do automated security alerts route reliably into an actively monitored triage queue, including outside business hours?
- **B3:** Can you show evidence (onboarding material, reporting templates, or simulation exports) that personnel actually use the reporting channel?
- **O1:** Do one-click reporting tools combine with automated alert enrichment and measured time-to-report metrics?

### `3-4-event-classification`
- **B1:** Do you have a written severity-tier table mapping observable impact (outage duration, users affected, data exposure, malicious/cross-border flags) to incident levels?
- **B2:** Does the table define explicit NIS2 significant-incident thresholds so on-call staff know within hours whether a 24h early warning is triggered?
- **B3:** Can you show sample triage tickets demonstrating consistent classification within the 24h/72h reporting clock?
- **O1:** Are alert enrichment and pre-filled regulatory notification templates automated and calibrated through timed exercises?

### `3-5-incident-response`
- **B1:** Do tested response runbooks cover containment, eradication, clean recovery from trusted sources, and forensic evidence preservation for critical systems?
- **B2:** Can responders isolate compromised hosts, revoke tokens, and block traffic repeatably without relying on one engineer improvising manual SSH commands?
- **B3:** Are incident actions logged with timestamps and chain-of-custody records?
- **O1:** Do automated containment and orchestration playbooks isolate workloads and verify clean eradication against strict MTTR targets?

### `3-6-post-incident-review`
- **B1:** Do you produce a written post-incident review (timeline, root cause, response effectiveness) after every significant incident?
- **B2:** Are resulting remediation actions assigned owners and tracked to verified closure?
- **B3:** Do lessons feed back into risk registers, runbooks, detection rules, or supplier/maintainer notifications where relevant?
- **O1:** Do blameless post-incident reviews systematically measure recurrence reduction and drive automated detection/playbook updates?

---

## Chapter 4 — Business Continuity and Crisis Management

### `4-1-continuity-recovery-plan`
- **B1:** Are your business continuity and disaster recovery plans backed by a dated Business Impact Analysis with approved RTO and RPO targets per critical service?
- **B2:** Do plans document recovery order and dependencies (identity, DNS, network, cloud/containers, critical suppliers)?
- **B3:** Have you tested and updated the plans within the last 12 months (including a cyber-attack scenario where primary systems cannot be trusted)?
- **O1:** Are failover and recovery plans validated through regular live or simulated failover drills against measured RTO/RPO targets?

### `4-2-backup-redundancy` *(pilot)*
- **B1:** Are backups of critical data, configurations, and infrastructure-as-code stored off-site AND isolated/immutable so compromised production admin credentials cannot encrypt or delete them (both must hold — otherwise No)?
- **B2:** Have you actually restored a critical system from backup in the last 6–12 months and recorded the verified recovery time against your RTO/RPO?
- **B3:** Do critical services have documented redundancy (and supplier restore-test SLAs where hosted externally)?
- **O1:** Do automated, immutable, geo-redundant backups undergo scheduled automated restore verification covering infrastructure-as-code and container workloads?

### `4-3-crisis-management`
- **B1:** Do you have a named crisis team (executive, technical, legal, comms, HR) with clear decision authority and stakeholder/regulator templates?
- **B2:** Have you tested out-of-band communication channels that work if corporate email and chat are compromised?
- **B3:** Has the crisis team run a realistic tabletop exercise (such as multi-day ransomware or major supplier outage) within the last 12 months?
- **O1:** Do multi-disciplinary crisis exercises regularly include key suppliers/authorities with tracked improvements to crisis playbooks?

---

## Chapter 5 — Supply Chain Security

### `5-1-supply-chain-policy` *(pilot)*
- **B1:** Do your critical commercial supplier contracts include security requirements and fast incident-notification SLAs aligned with your 24h/72h NIS2 clock?
- **B2:** For every critical open-source or community-supported stack (OS, container platform, libraries), can you show either a commercial support/stewardship contract or a management-signed risk assessment accepting the lack of a vendor SLA?
- **B3:** Do you actively monitor upstream security advisories and end-of-life dates for both commercial suppliers and critical open-source components?
- **O1:** Do you continuously verify build-time SBOMs and cryptographic provenance across critical dependencies, backed by a tested exit/migration plan if a supplier or upstream community stalls?

### `5-2-supplier-registry`
- **B1:** Do you maintain a single up-to-date registry of all direct ICT suppliers and service providers (not scattered across finance emails)?
- **B2:** Does each entry list supplied products/services, operational criticality, and named 24/7 security/incident contacts?
- **B3:** Has the registry been reviewed and updated by a named owner within the last 12 months?
- **O1:** Is the supplier registry linked to your asset inventory and risk register, tracking critical fourth-party/open-source dependencies automatically?

---

## Chapter 6 — Security in Acquisition, Development and Maintenance

### `6-1-secure-acquisition`
- **B1:** Are security requirements (hardening, SSO/MFA, encryption, logging, CVE handling) mandatory criteria in tenders and open-source intake before selection?
- **B2:** Do you verify support lifecycles and clear end-of-life commitments (who ships security fixes and until when) before adopting commercial or open-source software?
- **B3:** Can you show dated pre-production security acceptance sign-offs for recently acquired or adopted systems?
- **O1:** Do automated security-by-design acquisition gates verify SBOMs, provenance attestations, support lifecycles, and pre-live hardening before production entry?

### `6-2-secure-development`
- **B1:** Do in-house and customised apps follow documented SSDLC rules (security requirements, peer/security code review, separated dev/test/prod environments)?
- **B2:** Are third-party open-source dependencies and base container images vetted before use, with SBOMs (CycloneDX/SPDX) generated for critical releases?
- **B3:** Are build artifacts and releases cryptographically signed with verified build integrity (preventing unmanaged local production builds)?
- **O1:** Do automated CI/CD gates block releases that lack SAST/DAST passes, verified build-time SBOMs, VEX/CSAF triage, and signed build provenance (SLSA/SSDF)?

### `6-3-configuration-management`
- **B1:** Do documented hardened baselines (aligned with recognised benchmarks) exist for all in-scope OS fleets, network devices, cloud accounts, and container/Kubernetes clusters?
- **B2:** Are baselines applied consistently (not ad-hoc manual setups) with configuration changes recorded and reviewed periodically?
- **B3:** Can you produce recent compliance/drift check evidence showing production hosts and clusters match their baselines?
- **O1:** Do declarative configuration-as-code and GitOps (plus cluster admission policy-as-code) continuously detect and remediate drift automatically?

### `6-4-change-maintenance`
- **B1:** Do production changes across servers, networks, and platforms require documented impact assessment, independent approval, and pre-production testing?
- **B2:** Does every production change include a documented rollback plan and post-change verification (no live unlogged SSH edits)?
- **B3:** Are emergency changes logged and reviewed retrospectively with an audit trail?
- **O1:** Do automated CI/CD and infrastructure pipelines enforce peer review, automated pre-prod tests, canary/blue-green rollouts, and instant rollback?

### `6-5-security-testing`
- **B1:** Do you run scheduled vulnerability scanning across networks, servers, containers, and application dependencies (not only one-off scans)?
- **B2:** Are critical and internet-facing systems tested periodically by independent penetration testers with documented scope and reports?
- **B3:** Are critical and high findings tracked to verified remediation and retesting?
- **O1:** Do continuous automated scanning in CI/CD and production combine with recurring red/purple-team exercises and SLA-tracked closure metrics?

### `6-6-patch-management` *(pilot)*
- **B1:** Can you list every host, container image, or appliance affected by a newly disclosed critical CVE within hours (not days of manual spreadsheets) using your asset/software inventory?
- **B2:** Do you enforce risk-based patch SLAs (with pre-rollout testing and deployment logs) across OS fleets, containers, appliances, and open-source libraries—not just office laptops?
- **B3:** Are end-of-life/unsupported OS versions and software tracked and removed on a risk-based schedule (or isolated with documented compensating controls)?
- **O1:** Does automated, risk-prioritised patching (including rolling/live updates and backported library fixes) meet strict CVE SLAs with real-time compliance telemetry and verified rollback?

### `6-7-network-security`
- **B1:** Do you enforce least-privilege filtering and strong encryption in transit across perimeter, internal/API, hybrid-cloud, remote, and OT/edge links?
- **B2:** Are network architecture diagrams current and firewall/routing rules periodically reviewed to remove stale or overly permissive entries?
- **B3:** Is network traffic actively monitored for anomalies and unauthorised flows?
- **O1:** Do zero-trust controls combine firewall-rules-as-code, encrypted east-west/north-south traffic, and automated response to unauthorised lateral movement?

### `6-8-network-segmentation`
- **B1:** Are critical production, OT/industrial, administration, corporate IT, and guest networks isolated into distinct zones with default-deny inter-zone rules?
- **B2:** Do container/cloud workloads enforce network policies to block lateral movement, and does IT-to-OT traffic pass only through monitored DMZ/proxy points?
- **B3:** Can you show a dated inter-zone access review verifying stale rules were removed?
- **O1:** Do fine-grained micro-segmentation and CI/CD-verified network policies enforce default-deny east-west and IT/OT isolation with continuous flow validation?

### `6-9-malware-protection`
- **B1:** Is managed, up-to-date anti-malware / endpoint detection (EPP/EDR) deployed across workstations, email/web gateways, and servers with central alerting?
- **B2:** Do servers and container runtimes enforce execution controls (such as application allow-listing, integrity checks, or signed-image admission) blocking unverified binaries/images?
- **B3:** Can you show alert logs verifying malware or runtime threats are quarantined and resolved?
- **O1:** Do layered prevention and runtime threat detection enforce cryptographic signature/provenance admission across all hosts and containers with automated containment?

### `6-10-vulnerability-disclosure`
- **B1:** Do you publish an external vulnerability-reporting channel (such as security.txt) with clear intake and response handling?
- **B2:** Are commercial vendor advisories and upstream open-source CVEs triaged centrally using structured severity scoring (e.g., CVSS/EPSS) and tracked to SLA closure?
- **B3:** Do you have a documented process to coordinate vulnerability disclosure with suppliers, open-source maintainers, or national CSIRTs?
- **O1:** Does automated vulnerability intake correlate SBOM and VEX/CSAF data with threat intelligence to drive SLA-tracked remediation across commercial and open-source stacks?

---

## Chapter 7 — Policies and Procedures to Assess the Effectiveness of Measures

### `7-1-effectiveness-policy`
- **B1:** Is there a management-approved policy defining how you verify that cybersecurity controls actually work (scope, methods, cadence, roles)?
- **B2:** Does the policy require technical tests, audits, KPIs, and exercises (not just paperwork checks)?
- **B3:** Does it define regular reporting of effectiveness results to senior management / the board?
- **O1:** Does the policy tie live technical metrics, audit outcomes, and exercise results directly to executive risk appetite and governance investment decisions?

### `7-2-effectiveness-measurement`
- **B1:** Do you track concrete technical and operational KPIs (e.g., patch SLA rates, MFA coverage, backup restore success, baseline drift, MTTR) rather than only self-reported checklists?
- **B2:** Is effectiveness evidence pulled from repeatable technical checks and live telemetry (not manual pre-audit screenshots)?
- **B3:** Can you show recent dated management reports presenting control effectiveness trends and open gaps?
- **O1:** Does automated continuous control monitoring feed live executive dashboards via APIs and trigger corrective workflows when control performance degrades?

### `7-3-effectiveness-review`
- **B1:** Are your effectiveness-assessment policy, KPIs, and testing methods reviewed on a planned schedule with dated review records?
- **B2:** Do significant incidents, major architecture shifts (e.g., cloud/container adoption), or audit findings trigger updates to what you measure?
- **B3:** Are stale metrics retired and replaced when they no longer reflect real risk?
- **O1:** Are assessment KPIs continuously calibrated against incident post-mortems, repeat-finding trends, and emerging threats, with tracked management sign-off on every change?

---

## Chapter 8 — Basic Cyber Hygiene Practices and Security Training

### `8-1-awareness-hygiene`
- **B1:** Do all staff and contractors receive practical cyber hygiene guidance (phishing, safe remote work, password/MFA hygiene, incident reporting) at onboarding and regularly thereafter?
- **B2:** Can you show participation records proving who completed awareness briefings and when?
- **B3:** Do you reinforce awareness through practical exercises (such as phishing simulations) or multi-channel updates?
- **O1:** Does ongoing awareness combine realistic simulations, targeted micro-learning, and behavioural metrics that drive continual improvement?

### `8-2-security-training`
- **B1:** Can you produce verifiable completion records showing management bodies (board/executives) have completed mandatory cybersecurity risk-management training (NIS2 Art. 20)?
- **B2:** Do technical roles (sysadmins, developers, cloud/Kubernetes operators, incident responders) receive periodic role-based security training?
- **B3:** Is training completion tracked in a role-based matrix and reviewed periodically?
- **O1:** Does role-based and executive training include hands-on labs, board cyber-crisis simulations, and competency-matrix tracking updated from real incidents?

---

## Chapter 9 — Cryptography

### `9-1-cryptography-policy`
- **B1:** Does an approved cryptography policy specify where encryption and digital signatures are mandatory (external/internal transit, sensitive data at rest, backups, artifact signing)?
- **B2:** Are cryptographic requirements linked directly to asset classification and risk assessments?
- **B3:** Is the policy communicated to engineering/ops teams and reviewed periodically?
- **O1:** Is the cryptography policy enforced via platform-wide crypto profiles with post-quantum readiness planning continuously verified against classifications?

### `9-2-crypto-requirements`
- **B1:** Do written standards specify approved algorithms, protocols (e.g., TLS 1.2+/strong SSH ciphers), and minimum key lengths while prohibiting weak/legacy ciphers?
- **B2:** Do formal key-management procedures govern generation, secure storage (HSM/vault), rotation, backup, and revocation?
- **B3:** Can you show a maintained certificate/key inventory or renewal log preventing surprise expiry outages and unmanaged private-key copies?
- **O1:** Do automated system-wide crypto policies and automated certificate/key lifecycle management enforce approved algorithms everywhere with full audit logs?

### `9-3-crypto-review`
- **B1:** Do you maintain a cryptographic inventory (or CBOM) knowing which protocols, certificates, and ciphers run across external and internal services?
- **B2:** Are cryptographic policies and live implementations reviewed on a planned schedule against current state-of-the-art guidance?
- **B3:** Do you maintain a documented migration plan to replace deprecated algorithms or legacy protocols before they fail audits or break?
- **O1:** Does automated cryptographic discovery feed a living CBOM with proactive deprecation roadmaps and crypto-agility readiness?

---

## Chapter 10 — Human Resources Security

### `10-1-hr-security`
- **B1:** Are security and confidentiality responsibilities communicated before hiring and written into both employee and contractor agreements?
- **B2:** Do HR, legal, and security coordinate so temporary/agency staff face the same baseline security obligations as permanent employees?
- **B3:** Are ongoing security responsibilities reinforced throughout employment?
- **O1:** Are HR and security workflows tightly integrated across the entire personnel lifecycle with audited compliance and automated triggers?

### `10-2-background-verification`
- **B1:** Are background and qualification checks applied proportionately to role risk (in line with local employment law) before granting access?
- **B2:** Do checks cover both permanent hires and contractors (directly or via contractual agency assurance) for privileged/sensitive roles?
- **B3:** Can you produce a dated screening completion log?
- **O1:** Does risk-tiered screening cover hiring, internal transfers into privileged roles, and periodic re-verification (where permitted), integrated with access approval gates?

### `10-3-termination-procedures`
- **B1:** Does HR trigger a tracked workflow on exit or role change that revokes or adjusts physical badges, corporate SSO/VPN, local Linux/OS accounts, SSH keys, cloud/cluster roles, and third-party tools?
- **B2:** Can you show completed offboarding tickets with timestamps verifying timely revocation across non-SSO/local accounts (not just corporate email)?
- **B3:** Are post-employment confidentiality obligations reaffirmed and asset returns verified?
- **O1:** Do HR-driven automated identity lifecycle workflows revoke logical and physical access immediately on exit/transfer, verified by regular reconciliation against active HR rosters?

### `10-4-disciplinary-process`
- **B1:** Is there a formal, communicated HR disciplinary procedure explicitly covering intentional or repeated security policy violations (aligned with labour law)?
- **B2:** Are security and HR both involved to ensure fair, consistent handling (while encouraging blame-free reporting of honest mistakes)?
- **B3:** Are redacted governance records maintained where cases occur?
- **O1:** Is the disciplinary process integrated with incident investigation and HR governance and periodically reviewed for fairness and effectiveness?

---

## Chapter 11 — Access Control

### `11-1-access-policy`
- **B1:** Does a management-approved access control policy enforce least privilege, need-to-know, and segregation of duties across corporate IT, servers, cloud, containers, OT, and third parties?
- **B2:** Does it define account types, approval authority, session timeouts, and review cadence?
- **B3:** Can you show a dated policy review record with approver sign-off?
- **O1:** Is the access policy enforced through role/attribute-based access models with continuous compliance checks and regular executive access-risk reviews?

### `11-2-access-rights`
- **B1:** Does granting or modifying access across corporate apps, servers, and clusters require documented owner approval (not informal chat requests)?
- **B2:** Are access rights updated promptly on role change and revoked on exit across both human and non-human/service accounts?
- **B3:** Can you show a dated periodic access-rights recertification sign-off proving stale or excess permissions were actually removed?
- **O1:** Does automated identity governance enforce role-based provisioning, scheduled manager recertification campaigns, and automated orphan-account detection?

### `11-3-privileged-accounts` *(pilot)*
- **B1:** Are privileged accounts (root, sudo, domain/cloud/Kubernetes admin) strictly separated from daily user accounts and restricted to authorised staff?
- **B2:** Are shared root passwords and unmanaged static SSH authorized_keys files eliminated (or vaulted with rotation and periodic review)?
- **B3:** Can you audit who executed privileged commands (e.g., sudo or cluster-admin actions) on a production system last week?
- **O1:** Do all privileged sessions use just-in-time elevation, short-lived SSH certificates/ephemeral vaulted credentials, session recording, and automated discovery/quarantine of unauthorised SSH keys?

### `11-4-admin-systems`
- **B1:** Are administration interfaces — including Kubernetes/cloud control planes, hypervisors, CI/CD runners, and out-of-band BMC controllers — isolated on dedicated management networks and hardened?
- **B2:** Are admins required to connect through audited bastion/jump hosts or dedicated hardened administration workstations (never directly from general internet-browsing laptops)?
- **B3:** Can you show administrative access logs confirming sessions originate only from authorised bastions or admin endpoints?
- **O1:** Do dedicated hardened privileged-access workstations and audited bastion tiers enforce hardware-backed MFA and continuous device-posture verification before opening admin sessions?

### `11-5-identification`
- **B1:** Does every human user and non-human/service identity (API keys, CI/CD tokens, service principals) have a unique identifier, with shared generic logins prohibited (or strictly break-glass, vaulted, and logged)?
- **B2:** Do you maintain a complete inventory of active corporate, local OS, vendor, and service accounts?
- **B3:** Does every non-human/service account have a named human owner?
- **O1:** Do federated identity and automated account discovery eliminate unmanaged local accounts and automatically quarantine stale or orphaned service identities?

### `11-6-authentication`
- **B1:** Are strong authentication rules (password/passphrase rules, brute-force lockout/throttling, secure credential storage) enforced consistently across corporate portals, servers, SSH keys, and APIs?
- **B2:** Do you prevent hardcoded passwords and API secrets in source code, config files, and CI/CD pipelines (via secret scanning and vaulting)?
- **B3:** Are machine credentials and SSH keys rotated on a defined lifecycle?
- **O1:** Do phishing-resistant authentication, automated secret discovery in repos/CI, and short-lived dynamic secrets/SSH certificates protect all human and machine logins?

### `11-7-mfa`
- **B1:** Is MFA enforced across all privileged accounts, remote access, and critical systems — including direct server SSH, Kubernetes/cloud APIs, internal admin consoles, and third-party remote access (all paths must be covered — otherwise No)?
- **B2:** Are MFA reset and account recovery flows tightly verified against social engineering?
- **B3:** Is every rare non-MFA legacy exception documented with compensating controls and an expiry date?
- **O1:** Is phishing-resistant MFA (such as FIDO2/WebAuthn or smartcards) enforced across all privileged, remote, and critical access paths with continuous conditional-access verification?

---

## Chapter 12 — Asset Management

### `12-1-asset-classification`
- **B1:** Do you have a documented classification scheme defining sensitivity and criticality tiers and mapping each tier to protection rules?
- **B2:** Are classification labels and named owners actually applied to systems, databases, repositories, and data stores (not just written in a policy)?
- **B3:** Are asset classifications reviewed when system sensitivity or business criticality changes?
- **O1:** Is classification metadata integrated into your CMDB, data-loss prevention, and access policies to enforce handling and encryption automatically?

### `12-2-asset-handling`
- **B1:** Do practical handling procedures specify storage, labelling, transfer, retention, and secure disposal rules for each classification tier?
- **B2:** Is sensitive production data prevented from being copied unmasked into developer test environments or personal cloud drives?
- **B3:** Can you show media sanitisation or secure disposal certificates for decommissioned drives and sensitive media?
- **O1:** Do automated data-handling controls, encrypted transfer channels, and certified sanitisation workflows enforce classification rules continuously with lifecycle audit trails?

### `12-3-removable-media`
- **B1:** Does a documented policy restrict removable media (USB drives, external disks) to authorised business cases with mandatory encryption and malware scanning?
- **B2:** Are technical port controls enforced on endpoints/servers where feasible?
- **B3:** Are legitimate exceptions (such as field-maintenance drives for remote sites) formally approved, encrypted, and logged with expiry?
- **O1:** Do endpoint and host device-control policies automatically block unauthorised removable media, enforce encryption on approved devices, and alert on violations?

### `12-4-asset-inventory`
- **B1:** Does your inventory cover all in-scope hardware, VMs, Linux/Windows hosts, Kubernetes clusters, cloud services, commercial software, and open-source components (not just laptops/appliances)?
- **B2:** Does each asset carry a named owner, classification, and end-of-life/support status?
- **B3:** Can you show a recent reconciliation record comparing live network/cluster discovery against the CMDB?
- **O1:** Does automated asset and software discovery (including build-time SBOM/package inventories) continuously reconcile live infrastructure against the CMDB and flag shadow IT and EOL assets in real time?

### `12-5-asset-return`
- **B1:** Do offboarding and transfer checklists cover physical return of laptops, phones, badges, and hardware tokens for both employees and contractors?
- **B2:** Are organisational data copies on mobile/BYOD devices and virtual/cloud test machines securely wiped or deleted on exit?
- **B3:** Are signed return forms or remote-wipe logs reconciled against the asset inventory before offboarding closes?
- **O1:** Does HR offboarding automatically trigger asset-return tracking, remote lock/wipe verification, and inventory reconciliation before tickets can close?

---

## Chapter 13 — Environmental and Physical Security

### `13-1-supporting-utilities`
- **B1:** Do critical facilities and server rooms have redundant power (UPS and generators), climate/cooling control, and dual connectivity paths?
- **B2:** Do supporting utilities undergo scheduled preventive maintenance and load/failover testing?
- **B3:** Can you produce dated UPS battery and generator failover test logs across all critical sites (including secondary/aggregation rooms)?
- **O1:** Do continuously monitored redundant utilities with automated failover telemetry and regular full-load drills protect all core and edge facilities?

### `13-2-physical-threats`
- **B1:** Have all critical locations been assessed for physical and environmental threats (fire, flood, heat, humidity, physical damage)?
- **B2:** Are appropriate controls (fire detection/suppression, water-leak and temperature sensors) installed across both primary data centres and regional equipment rooms?
- **B3:** Can you show dated inspection and maintenance records with alarms routed to 24/7 monitoring?
- **O1:** Does real-time environmental telemetry feed 24/7 monitoring with automated alerts, redundant containment, and periodic independent physical risk reviews?

### `13-3-perimeter-access`
- **B1:** Do physical perimeters and server/network rooms enforce individual badge or biometric access (no shared door PINs or untracked keys) with logged entry/exit?
- **B2:** Are visitors signed in, escorted, and logged, and are sensitive server cabinets locked?
- **B3:** Are physical access lists reviewed periodically and revoked promptly when staff or contractors leave?
- **O1:** Do multi-layered controls (mantraps/biometrics, CCTV integrated with access logs, automated HR-triggered badge revocation, and periodic physical penetration/tailgating tests) protect all critical sites?
