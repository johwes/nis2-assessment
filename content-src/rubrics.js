"use strict";

// NIS-017: Control-specific, concrete 0-4 maturity rubrics for all 53 ENISA
// sections (Reg. EU 2024/2690 Annex). Level 3 is anchored to each section's
// ENISA requirement baseline; levels 0, 1, 2 and 4 describe recognizable
// real-world states so respondents can score accurately without guessing.
//
// Vendor-neutral: must contain zero terms from config/neutrality-terms.json.

const RUBRICS = {
  "1.1": {
    "0": "No formal network and information security policy exists; security expectations are unwritten or decided case by case.",
    "1": "Informal IT security guidelines exist in some teams without management-body review, approval, or coverage of the required Annex 1.1 topics.",
    "2": "A documented security policy exists and is signed off informally by IT leadership, but active board/management-body oversight, staff acknowledgement, or annual review is inconsistent.",
    "3": "A security policy actively approved and overseen by the management body (with recorded approval/minutes) covers all required Annex 1.1 elements, is communicated and acknowledged by staff and relevant external parties, and is reviewed at least annually.",
    "4": "The security policy is actively governed by the management body with compliance KPIs, linked to business strategy, updated promptly after incidents or regulatory shifts, and backed by tracked acknowledgement and exception records."
  },
  "1.2": {
    "0": "Security roles and responsibilities are unassigned; no one is formally accountable for network and information security.",
    "1": "Security duties are handled informally by IT staff alongside day-to-day operations, with overlapping or unclear authority and no segregation of conflicting duties.",
    "2": "Key security roles (such as security lead and system owners) are defined in job descriptions, but reporting lines to management or segregation of duties are incomplete.",
    "3": "Security roles, responsibilities, and management reporting lines are formally assigned, communicated, and resourced, with conflicting duties segregated and reviewed periodically.",
    "4": "Role accountability is tracked with clear RACI matrices, regular segregation-of-duties checks, executive security reporting, and prompt reassignment on organisational changes."
  },
  "2.1": {
    "0": "No cybersecurity risk management framework or risk assessment process exists.",
    "1": "Risks are discussed ad hoc after incidents or audits, with no consistent methodology, risk criteria, or documented risk register.",
    "2": "Risk assessments are performed for major systems using a basic method, but risk acceptance criteria, treatment plans, or annual reassessments are uneven.",
    "3": "A documented risk management framework defines methodology, risk criteria, and tolerance; assessments cover all in-scope systems, feed a tracked risk treatment plan, and are reviewed at least annually and on major change.",
    "4": "Risk management is continuous and data-driven: threat intelligence, vulnerability telemetry, and incident trends dynamically update risk scores, treatment SLAs, and management decisions."
  },
  "2.2": {
    "0": "Compliance with security policies and legal/contractual requirements is not monitored.",
    "1": "Compliance is checked reactively only when an external audit, customer questionnaire, or incident forces a manual review.",
    "2": "Periodic manual compliance checks cover major systems and policies, but exceptions are tracked informally and technical drift goes unnoticed between audits.",
    "3": "Scheduled compliance monitoring verifies adherence to security policies, technical standards, and legal obligations across all in-scope systems, with documented exception approvals and remediation tracking.",
    "4": "Continuous automated compliance monitoring checks technical baselines in near real time, flags policy drift automatically, and feeds time-bound exception and remediation dashboards."
  },
  "2.3": {
    "0": "Security measures and incident handling have never been independently reviewed.",
    "1": "Informal peer checks or self-assessments happen occasionally, but reviewers are not independent and findings are not formally tracked.",
    "2": "Independent internal or external reviews occur sporadically (for example for one compliance scope), but follow-up on findings lacks clear deadlines or management oversight.",
    "3": "Planned independent reviews of security measures and incident handling are conducted at defined intervals by qualified, objective reviewers, with findings reported to management and tracked to closure.",
    "4": "Independent reviews follow a risk-based multi-year assurance programme covering technical, operational, and supplier controls, with verified remediation and recurring-finding analysis."
  },
  "3.1": {
    "0": "No incident handling policy or procedure exists; security incidents are improvised as they occur.",
    "1": "Basic IT outage contact lists exist, but cyber-specific roles, out-of-hours escalation, and NIS2 regulatory reporting timelines (24h early warning / 72h notification / 1-month final report) are undocumented.",
    "2": "A documented incident handling policy defines roles and escalation for business-hours incidents, but out-of-hours coverage, CSIRT notification workflows, or periodic testing are incomplete.",
    "3": "An approved incident handling policy defines roles, 24/7 or on-call escalation, internal/external communication, evidence preservation, and NIS2 reporting timelines (24h early warning, 72h notification, 1-month final report), and is tested and reviewed periodically.",
    "4": "The incident handling policy is validated through regular realistic exercises (including out-of-hours, executive, and CSIRT/supplier coordination) and continuously refined from real incidents and threat trends."
  },
  "3.2": {
    "0": "Systems and networks are not monitored for security events, and security logs are not collected or retained.",
    "1": "Local logs exist on some servers or firewalls, but there is no central collection, time synchronisation, or active alerting.",
    "2": "Core infrastructure logs are forwarded to a central log platform with basic alerts, but coverage misses key workloads (such as Linux hosts, containers, or OT) or log integrity protection is partial.",
    "3": "Centralised monitoring and logging cover all in-scope networks, hosts, and applications with synchronised timestamps, tamper-resistant storage, correlation rules, defined retention, and documented alert triage.",
    "4": "Automated detection engineering tunes correlation rules against current threat frameworks, verifies log pipeline health continuously, and links high-fidelity alerts directly to response workflows."
  },
  "3.3": {
    "0": "There is no defined channel for staff or systems to report suspicious security events.",
    "1": "Employees email or message IT informally when something looks wrong; automated event feeds are noisy or unmonitored outside office hours.",
    "2": "A service desk or security email channel exists for staff reports, but reporting timelines, automated alert routing, or 24/7 coverage are inconsistent.",
    "3": "Clear, accessible reporting channels and timelines are communicated to all personnel and suppliers, supported by reliable automated alerting and timely escalation to the incident team.",
    "4": "Frictionless reporting tools (such as one-click phishing and portal reporting) combine with automated alert enrichment, measured time-to-report metrics, and regular staff feedback."
  },
  "3.4": {
    "0": "Security events are not assessed or classified; there are no criteria for declaring an incident.",
    "1": "Analysts judge severity subjectively without written criteria, causing delayed escalation and uncertainty over what triggers a NIS2 significant-incident notification.",
    "2": "Basic severity tiers exist for IT outages and common cyber events, but quantitative impact thresholds for NIS2 significant incidents (24h early warning / 72h notification) and out-of-hours triage are still inconsistent.",
    "3": "Documented assessment and classification criteria define severity levels, objective NIS2 significant-incident thresholds (service disruption, financial/user impact, cross-border/malicious indicators), and triage workflows that meet the 24h/72h reporting clock.",
    "4": "Event classification is supported by automated alert enrichment and pre-filled regulatory notification templates, regularly calibrated against exercises and authority guidance, with audited triage speed and accuracy."
  },
  "3.5": {
    "0": "No incident response procedures exist for containment, eradication, recovery, or evidence handling.",
    "1": "Responders improvise containment via manual logins and ad-hoc scripts, with high risk of incomplete eradication or lost forensic evidence.",
    "2": "Documented response runbooks exist for common scenarios (such as phishing or malware), but containment, recovery verification, and forensic chain-of-custody are manual and uneven.",
    "3": "Documented response procedures cover containment, eradication, clean recovery, and forensic evidence preservation across all critical systems, with trained responders and logged actions.",
    "4": "Automated containment and orchestration playbooks accelerate isolation and recovery, backed by rehearsed forensic workflows, strict Mean Time to Respond & Recover (MTTR) targets, and verified eradication checks."
  },
  "3.6": {
    "0": "No post-incident reviews are conducted after security incidents.",
    "1": "Informal debriefs happen only after major outages, with no written root-cause analysis or tracked follow-up actions.",
    "2": "Post-incident reports are written for high-severity incidents, but root-cause actions are tracked inconsistently and rarely fed back into risk assessments or training.",
    "3": "Structured post-incident reviews are completed after significant incidents, documenting root cause, timeline, response effectiveness, and tracked remediation actions that update controls and policies.",
    "4": "Blameless post-incident reviews systematically feed lessons into detection rules, automation playbooks, risk registers, and exercises, with management tracking closure and recurrence reduction."
  },
  "4.1": {
    "0": "No business continuity or disaster recovery plans exist.",
    "1": "Informal recovery notes exist for a few critical servers, with no defined recovery time/point objectives (RTO/RPO) or business impact analysis.",
    "2": "Business continuity and disaster recovery plans exist for core services with initial RTO/RPO targets, but secondary systems are omitted or plans are rarely tested.",
    "3": "Approved business continuity and disaster recovery plans based on business impact analysis define RTO/RPO, recovery steps, and responsibilities for all critical services, and are tested and updated at least annually.",
    "4": "Continuity and failover plans are validated through regular live or simulated failover drills against strict RTO/RPO metrics, including cyber-attack and supplier-outage scenarios."
  },
  "4.2": {
    "0": "No regular backups or redundancy arrangements exist for critical systems and data.",
    "1": "Backups run on some systems without a consistent schedule, off-site copy, or verification that restores actually work.",
    "2": "Scheduled backups and basic redundancy cover critical databases and servers, but off-site/offline isolation against ransomware or periodic restore tests are incomplete.",
    "3": "Backup and redundancy plans cover all critical data, configurations, and systems with secure off-site/immutable copies, access restrictions, and documented periodic restore tests.",
    "4": "Automated, immutable, and geo-redundant backups undergo scheduled automated restore verification, with measured recovery times and full coverage of infrastructure-as-code and container workloads."
  },
  "4.3": {
    "0": "No crisis management plan, crisis team, or escalation structure exists.",
    "1": "Senior leaders assemble ad hoc during severe disruptions with unclear decision authority and no prepared internal or external communication templates.",
    "2": "A crisis management team and basic escalation procedures exist (often focused on physical/IT outages), but cyber crisis communication and exercises are limited.",
    "3": "A documented crisis management process defines crisis roles, decision authority, out-of-band communication channels, stakeholder/authority notification, and regular crisis exercises.",
    "4": "Multi-disciplinary crisis exercises (spanning technical, legal, PR, executive, and key suppliers) run regularly, with out-of-band comms tested and lessons applied to crisis playbooks."
  },
  "5.1": {
    "0": "No supply chain security policy or supplier/open-source security requirements exist.",
    "1": "Supplier security is considered ad hoc during procurement, with no standard security clauses, supplier risk assessments, or governance over community-supported Linux, container platforms, or open-source libraries.",
    "2": "Security clauses exist in major commercial vendor contracts, but ongoing supplier monitoring and governance of community-supported open-source software (with no vendor SLA or support contract) are largely missing.",
    "3": "A documented supply chain security policy governs both commercial suppliers (risk-based selection, contractual security/notification clauses, periodic reviews) and open-source software (risk assessment, support/stewardship accountability, and vulnerability monitoring).",
    "4": "Continuous supplier and open-source risk monitoring integrates SBOM and build-provenance verification, contractual/support SLA tracking, OSS stewardship engagement, and formal exit plans."
  },
  "5.2": {
    "0": "No registry of direct suppliers and service providers exists.",
    "1": "Supplier details are scattered across procurement emails and finance spreadsheets with no security contacts or mapping to supported systems.",
    "2": "A central list tracks major ICT suppliers and contracts, but security contact points, supplied products/services, or periodic review records are incomplete.",
    "3": "An up-to-date registry of all direct ICT suppliers and service providers records supplied products/services, criticality, and security/incident contacts, and is reviewed periodically.",
    "4": "The supplier registry is integrated with the asset inventory and risk register, tracks critical fourth-party/open-source dependencies, and triggers automated contact and review updates."
  },
  "6.1": {
    "0": "Security requirements are not considered when acquiring commercial ICT products, services, or open-source software.",
    "1": "Buyers occasionally ask commercial vendors basic security questions, while community-supported OS distributions, container images, and open-source tools are adopted ad hoc with no vetting or support checks.",
    "2": "Security questionnaires cover major commercial purchases, but pre-production acceptance testing, end-of-life/support-lifecycle verification, and open-source intake criteria are inconsistent.",
    "3": "Documented acquisition procedures require security criteria in tenders and open-source selection, verify support/end-of-life commitments and security properties before go-live, and record formal acceptance sign-off.",
    "4": "Standardised security-by-design acquisition gates verify SBOMs, provenance attestations, support lifecycles, and pre-deployment hardening automatically before any commercial or open-source component enters production."
  },
  "6.2": {
    "0": "No secure development lifecycle or coding/build security rules exist for in-house or customised software.",
    "1": "Developers build on unmanaged machines or ad-hoc scripts with floating upstream open-source dependencies, unverified community base images, no SBOMs, and no build provenance.",
    "2": "Code reviews and basic repository/SCA checks exist for main applications, but threat modelling, third-party open-source dependency vetting, build-time SBOM generation, and cryptographically signed builds are inconsistent.",
    "3": "A documented secure development lifecycle enforces security requirements, peer/security code reviews, separated dev/test/prod environments, vetted third-party/open-source dependencies, machine-readable SBOMs, and signed build/artifact integrity controls.",
    "4": "Automated CI/CD security gates enforce SAST/DAST, build-time SBOMs (CycloneDX/SPDX), VEX/CSAF triage, cryptographically signed build provenance (aligned with SLSA/SSDF), and policy-as-code checks on every release."
  },
  "6.3": {
    "0": "No secure configuration baselines or configuration management processes exist; servers and clusters run with default or ad-hoc settings.",
    "1": "Some servers are manually hardened at build time, while community Linux fleets and DIY container/Kubernetes clusters lack standard baselines, admission controls, change records, or drift checks.",
    "2": "Hardening checklists exist for common OS/network platforms, but deployment relies on ad-hoc scripts and configuration drift occurs across server fleets and container clusters.",
    "3": "Documented secure baseline configurations (aligned with recognised benchmarks) cover all in-scope OS, network, and container/Kubernetes assets; configurations are applied consistently, changes are recorded, and baselines are reviewed periodically.",
    "4": "Declarative configuration-as-code and GitOps enforce hardened OS and cluster baselines continuously (with admission policy-as-code), automatically detect and remediate drift, and produce audit-ready compliance evidence."
  },
  "6.4": {
    "0": "No change, repair, or maintenance procedures exist; production changes are made directly without approval or recovery plans.",
    "1": "Major outages trigger informal change coordination, but routine maintenance and emergency fixes lack testing, approval records, or rollback/recovery procedures.",
    "2": "A change process exists for core systems, but pre-production testing, recovery verification, or peer-review controls for secondary/open-source infrastructure are uneven.",
    "3": "Formal change, repair, and maintenance procedures—enforced via structured change workflows or peer-reviewed pull requests and CI/CD pipelines—require impact assessment, independent approval, pre-deployment testing, documented rollback or safe roll-forward plans, and post-change verification across all in-scope systems.",
    "4": "Automated CI/CD and GitOps pipelines enforce peer review, automated pre-prod testing, canary/blue-green rollouts, automated rollback or tested roll-forward recovery, and full immutable change audit trails."
  },
  "6.5": {
    "0": "No security testing (vulnerability scanning or penetration testing) is performed on systems or applications.",
    "1": "One-off scans or tests happen only after an incident or when demanded by a customer, with no structured scope or remediation tracking.",
    "2": "Periodic vulnerability scans or annual penetration tests cover internet-facing portals, but internal infrastructure, containers, or major release changes are missed.",
    "3": "Risk-based security testing combines scheduled vulnerability scanning, pre-release security checks, and periodic independent penetration testing across in-scope assets, with findings tracked to closure.",
    "4": "Continuous automated vulnerability, container, and dependency scanning runs in pipelines and production alongside recurring red/purple-team exercises, with SLA-tracked remediation metrics."
  },
  "6.6": {
    "0": "No security patch management process exists; systems and dependencies are rarely or never patched.",
    "1": "Patches are applied reactively after publicized breaches or outages, using manual steps with no inventory coverage, no CVE timelines, and unsupported/end-of-life software still running.",
    "2": "Routine patching covers standard office IT, but community-supported Linux servers (exposed to upstream rebuild lag), DIY container clusters, network appliances, and open-source libraries suffer delays or untested manual rollouts.",
    "3": "A documented patch management procedure tied to the asset inventory prioritises patches by risk/exposure across OS, containers, appliances, and open-source dependencies, tests before rollout, enforces timely deployment SLAs, removes unsupported software, and logs all deployments.",
    "4": "Automated, risk-prioritised patching (including live/rolling updates and backported library fixes) meets strict CVE SLAs across all OS, container, and application layers, with real-time compliance telemetry and verified rollback."
  },
  "6.7": {
    "0": "No network security controls exist beyond basic connectivity; traffic is unfiltered and unencrypted.",
    "1": "A basic perimeter firewall exists, but rules are overly permissive, internal/east-west and hybrid-cloud/OT traffic is unmonitored, and encryption in transit is inconsistent.",
    "2": "Perimeter filtering and external HTTPS/VPN encryption are in place, but firewall rule reviews, east-west internal/API traffic controls, and hybrid-cloud or OT/edge link protections are partial.",
    "3": "Documented network security architecture enforces least-privilege filtering, strong encryption in transit across perimeter, internal/API, hybrid-cloud, and remote/OT links, periodic firewall/rule reviews, and active traffic monitoring.",
    "4": "Zero-trust network controls combine firewall-rules-as-code, encrypted east-west and north-south traffic, passive OT/cloud flow anomaly detection, and automated response to unauthorised lateral movement."
  },
  "6.8": {
    "0": "Networks are completely flat; critical production, OT, administration, corporate, and guest systems share the same zone.",
    "1": "Basic VLANs separate guest Wi-Fi from corporate IT, but production, OT/industrial planes, management interfaces, and container workloads can reach each other freely.",
    "2": "Major zones (such as corporate, DMZ, and core production) are separated by firewalls, but inter-zone rules are broad, IT-to-OT boundaries lack strict proxy/DMZ enforcement, and container/workload micro-segmentation is missing.",
    "3": "Critical networks, OT/industrial zones, administration planes, and sensitive workloads are segmented into distinct zones with enforced least-privilege inter-zone rules, documented diagrams, and periodic access reviews.",
    "4": "Fine-grained micro-segmentation, software-defined/workload network policies, and CI/CD-verified firewall rules enforce default-deny east-west and IT/OT isolation automatically, validated by continuous flow monitoring."
  },
  "6.9": {
    "0": "No malware protection or unauthorised-software controls are deployed.",
    "1": "Basic antivirus runs on some user laptops, while Linux servers, email gateways, and container runtimes run unverified upstream images and packages with no execution controls.",
    "2": "Managed endpoint protection covers corporate workstations and mail gateways, but server/container runtime threat detection, image signature verification, and application allow-listing are incomplete.",
    "3": "Up-to-date protection against malicious and unauthorised software covers endpoints, servers, container runtimes, and email/web gateways, enforcing software execution controls (such as allow-listing or signed-image admission) with central alerting.",
    "4": "Layered prevention and runtime threat detection span endpoints, servers, and containers with cryptographic signature and provenance enforcement at admission, automated containment, and regular detection testing."
  },
  "6.10": {
    "0": "No vulnerability handling or coordinated disclosure process exists.",
    "1": "Security advisories or external vulnerability reports arrive in random inboxes and are handled ad hoc with no triage, upstream open-source advisory tracking, or disclosure contact.",
    "2": "Major commercial vendor advisories are tracked manually in tickets, but upstream open-source/container CVEs, external reporting channels (such as security.txt), and SLA-based triage are incomplete.",
    "3": "Documented vulnerability handling and coordinated disclosure procedures provide a public intake channel, monitor both commercial and open-source advisories, apply structured severity scoring (such as CVSS/EPSS), track remediation, and coordinate disclosure with suppliers/maintainers/authorities.",
    "4": "Automated vulnerability intake correlates SBOM and VEX/CSAF data with threat intelligence for rapid triage across commercial and open-source components, tracks time-to-remediate SLAs, and maintains an active coordinated disclosure programme."
  },
  "7.1": {
    "0": "No policy exists for assessing the effectiveness of cybersecurity risk-management measures.",
    "1": "Effectiveness is assumed from occasional audit passes, with no written policy defining what should be assessed, how often, or by whom.",
    "2": "A high-level statement calls for periodic security reviews, but scope, assessment methods, and reporting expectations to management are vague.",
    "3": "An approved policy defines how the effectiveness of all cybersecurity risk-management measures is assessed, including scope, methods, cadence, roles, and management reporting.",
    "4": "The effectiveness-assessment policy ties technical metrics, audit outcomes, and exercise results directly to executive risk appetite and continual governance improvement."
  },
  "7.2": {
    "0": "The effectiveness of security measures is not monitored or measured.",
    "1": "Policies exist on paper only; ad-hoc counts or manual screenshots are compiled just before audits without defined indicators, targets, or technical verification.",
    "2": "Basic security metrics (such as training completion or IT patch rates) are reported periodically, but technical posture across servers, clusters, IAM, and controls is not systematically measured.",
    "3": "Defined KPIs and repeatable assessment methods systematically measure the effectiveness of technical and organisational controls (beyond paper policies), with documented evidence reported regularly to management.",
    "4": "Automated continuous control monitoring pulls live API telemetry across IAM, patching, hardening, and network controls into executive dashboards, generating audit-ready evidence and triggering corrective actions when performance degrades."
  },
  "7.3": {
    "0": "Effectiveness-assessment policies and procedures are never reviewed or updated.",
    "1": "Updates happen only after a major regulatory finding or leadership change, with no scheduled review cycle.",
    "2": "Reviews occur informally every couple of years, but changes are rarely linked to incidents, risk-register shifts, or new threats.",
    "3": "Effectiveness-assessment policies and procedures are reviewed and updated at planned intervals and after significant incidents or operational changes, with review records kept.",
    "4": "Review cycles continuously calibrate assessment criteria and KPIs against evolving threats, audit lessons, and business changes, with management sign-off on improvements."
  },
  "8.1": {
    "0": "No cybersecurity awareness or basic cyber hygiene guidance is provided to personnel.",
    "1": "Occasional warning emails are sent after a phishing wave, with no structured hygiene guidance or onboarding awareness.",
    "2": "Annual general awareness briefings cover phishing and passwords, but hygiene practices (clean desk, safe remote work, update hygiene) are unevenly reinforced.",
    "3": "A documented awareness programme covers all personnel (including management) on cyber hygiene, social engineering, and reporting channels, delivered at onboarding and regularly thereafter with participation records.",
    "4": "Ongoing awareness combines realistic simulations, targeted micro-learning, clear hygiene benchmarks, and behavioural metrics that drive continual improvement."
  },
  "8.2": {
    "0": "No security training is provided to staff, administrators, developers, or management.",
    "1": "Staff learn security practices informally on the job, and management bodies have no cybersecurity training or completion records.",
    "2": "Annual general security training is tracked for employees, but mandatory management-body (board/executive) risk-management training and role-based technical training (admins, developers, responders) are ad hoc or undocumented.",
    "3": "A documented training programme delivers mandatory cybersecurity risk-management training for management bodies (with verifiable completion records) alongside periodic role-based training for general staff and technical specialists.",
    "4": "Role-based and executive training includes hands-on labs, board cyber-crisis simulations, and secure-engineering drills, mapped to competency matrices and adapted from incidents, audits, and emerging threats."
  },
  "9.1": {
    "0": "No cryptography policy exists; use of encryption and digital signatures is ad hoc.",
    "1": "Teams enable encryption informally where convenient, with no policy defining where confidentiality, integrity, or authenticity cryptography is required.",
    "2": "A basic encryption guideline covers external web traffic and laptops, but internal data at rest, service-to-service traffic, and signing requirements are not fully covered.",
    "3": "An approved cryptography policy defines when and how cryptography must be used to protect confidentiality, integrity, and authenticity across data in transit, at rest, and in signing, aligned with risk assessments.",
    "4": "The cryptography policy is enforced through platform-wide crypto profiles, covers post-quantum readiness planning, and is continuously verified against asset classifications."
  },
  "9.2": {
    "0": "No cryptographic standards (algorithms, key lengths, protocols) or key management procedures exist.",
    "1": "Default or legacy ciphers and self-signed certificates are used inconsistently, with keys stored manually and rotated only after expiry outages.",
    "2": "Approved TLS/cipher guidelines exist for external services, but internal servers, SSH keys, and key lifecycle processes (generation, storage, rotation, revocation) are manual and uneven.",
    "3": "Documented cryptographic requirements specify approved algorithms, protocols, and key lengths, backed by formal key management procedures covering generation, secure storage, rotation, backup, and revocation.",
    "4": "Automated system-wide crypto policies and certificate/key lifecycle management enforce strong approved algorithms everywhere, prevent weak ciphers, and rotate keys/certificates automatically with full audit logs."
  },
  "9.3": {
    "0": "Cryptographic algorithms, protocols, and key lengths are never reviewed against the state of the art.",
    "1": "Deprecated protocols or weak ciphers are replaced only when a scanner, browser, or external auditor flags an urgent breakage.",
    "2": "External certificates and major protocols are checked occasionally, but there is no scheduled review of internal cryptography or legacy applications.",
    "3": "Cryptographic policies, algorithms, protocols, and implementations are reviewed at planned intervals against current standards and state-of-the-art guidance, with documented migration plans for deprecated items.",
    "4": "A maintained cryptographic inventory (CBOM) supports automated discovery of weak/expiring crypto, proactive deprecation roadmaps, and crypto-agility readiness."
  },
  "10.1": {
    "0": "No human resources security practices exist; staff and contractors have no defined security responsibilities.",
    "1": "Confidentiality clauses appear in some contracts, but security expectations before, during, and after employment are inconsistent.",
    "2": "Standard employment contracts include security clauses and onboarding covers basic rules, but contractor/third-party HR security controls are uneven.",
    "3": "Documented HR security procedures ensure security responsibilities are communicated before hiring, included in employment/contractor agreements, and maintained throughout employment.",
    "4": "HR and security workflows are tightly integrated across the full personnel lifecycle (employees and contractors), with audited compliance and automated onboarding/offboarding triggers."
  },
  "10.2": {
    "0": "No background or qualification verification is performed for hires or contractors.",
    "1": "Basic CV or reference checks happen informally for some hires, with no risk-based criteria for privileged or sensitive roles.",
    "2": "Background checks are performed for senior or core operations hires, but criteria, contractor coverage, or verification records are inconsistent.",
    "3": "Documented background and qualification verification procedures are applied proportionately to role risk (in line with applicable law) for employees and contractors, with completion records kept.",
    "4": "Risk-tiered screening covers initial hiring, internal transfers to privileged roles, and periodic re-verification where legally permitted, integrated with access approval gates."
  },
  "10.3": {
    "0": "No formal termination or role-change procedures exist; leavers often retain active accounts and access.",
    "1": "Managers email IT when someone leaves, but access revocation across local accounts, SSH keys, and cloud/vendor tools is delayed or incomplete.",
    "2": "HR notifies IT on termination to disable corporate directory accounts, but role-change reviews and revocation of non-SSO/local accounts are manual and error-prone.",
    "3": "Documented termination and transfer procedures define timely revocation or adjustment of physical and logical access across all systems, asset return, and post-employment obligations, with verified completion records.",
    "4": "HR-driven automated identity lifecycle workflows revoke or adjust logical and physical access immediately on termination or transfer, verified by regular reconciliation against active HR rosters."
  },
  "10.4": {
    "0": "No disciplinary process exists for intentional or repeated violations of security policies.",
    "1": "Policy breaches are handled informally by line managers with inconsistent outcomes and no documented procedure.",
    "2": "General HR misconduct rules exist, but they do not explicitly reference security policy violations or involve security/legal review.",
    "3": "A formal, communicated disciplinary process covers violations of network and information security policies fairly and consistently in line with employment law, with records maintained.",
    "4": "The disciplinary process is integrated with incident investigation and HR governance, communicated during onboarding/training, and periodically reviewed for fairness and effectiveness."
  },
  "11.1": {
    "0": "No access control policy exists; logical and physical access is granted informally.",
    "1": "Basic rules exist for corporate email or file shares, but least privilege, need-to-know, and periodic access review principles are not formally defined.",
    "2": "A written access control policy states least-privilege principles, but enforcement across legacy applications, servers, and third parties is uneven.",
    "3": "An approved access control policy defines logical and physical access rules based on least privilege, need-to-know, and segregation of duties across all in-scope systems, and is reviewed periodically.",
    "4": "The access control policy is enforced through role- and attribute-based access models, continuous policy-compliance checks, and regular executive review of access risk."
  },
  "11.2": {
    "0": "No formal process exists to provision, modify, review, or remove user access rights.",
    "1": "Access is granted via informal requests and rarely reviewed or removed when users change roles, leading to widespread privilege creep.",
    "2": "Tickets are used to request access for core corporate apps, but periodic access recertifications and provisioning/removal on servers or legacy tools are manual and inconsistent.",
    "3": "Documented access lifecycle procedures govern formal approval, provisioning, modification on role change, timely revocation, and periodic access-rights reviews across all in-scope systems with audit logs.",
    "4": "Automated identity governance enforces role-based provisioning, self-service approved requests, scheduled recertification campaigns with manager sign-off, and automated orphan-account detection."
  },
  "11.3": {
    "0": "Privileged and administrator accounts are uncontrolled; shared root/admin passwords and unmanaged SSH keys are used widely without logging.",
    "1": "Named admin accounts exist on some systems, but shared root credentials, sprawling static SSH authorized_keys files, or broad sudo/cluster-admin rights remain common without session monitoring.",
    "2": "Separate privileged accounts are used for core platforms, but credential vaulting, SSH key expiration/rotation, just-in-time elevation, and privileged session auditing are incomplete.",
    "3": "Privileged and administration accounts (including root/sudo, SSH keys, and cluster/cloud admin roles) are strictly restricted to authorised personnel, separated from standard accounts, vaulted/rotated, logged, and reviewed periodically.",
    "4": "Just-in-time privileged elevation, short-lived SSH certificates/ephemeral vaulted credentials, recorded admin sessions, and automated discovery/quarantine of unauthorised SSH keys are enforced across all infrastructure."
  },
  "11.4": {
    "0": "Administration systems and control planes are unprotected; critical infrastructure is managed directly from general-purpose, internet-browsing devices.",
    "1": "Some network appliances use a jump host, but Linux servers, Kubernetes/cloud control planes, hypervisors, CI/CD runners, and out-of-band BMC interfaces are administered from standard user laptops.",
    "2": "Bastion/jump hosts protect core network or production environments, but hardening, network isolation of management/BMC/control-plane interfaces, or dedicated admin workstation controls are partial.",
    "3": "Administration systems, control planes (Kubernetes, cloud, hypervisors), CI/CD infrastructure, and out-of-band management interfaces are isolated on dedicated networks, hardened, strictly access-controlled, and accessed only from authorised protected endpoints.",
    "4": "Dedicated hardened privileged-access workstations and audited bastion tiers enforce strict network isolation, hardware-backed MFA, and continuous device-posture verification before any control-plane or admin session opens."
  },
  "11.5": {
    "0": "Users share generic accounts; there is no unique identification or central inventory of human or machine accounts.",
    "1": "Corporate staff have individual emails/logins, but shared team logins, local Linux/OS accounts, and unmanaged non-human identities (service accounts, API keys, CI/CD tokens) are widespread.",
    "2": "Unique user IDs are enforced in the primary corporate directory, but local OS accounts, vendor accounts, and non-human/service identities lack a complete inventory, owner assignment, and expiry tracking.",
    "3": "Every human user and non-human/service identity has a unique identifier (shared accounts prohibited or tightly justified/logged), backed by a maintained inventory of all active accounts, service principals, and owners.",
    "4": "Centralised federated identity and automated identity discovery ensure 100% unique human and workload identities, eliminating unmanaged local accounts and automatically quarantining stale or orphaned service accounts."
  },
  "11.6": {
    "0": "Authentication is weak or absent; default passwords, no lockout, or plaintext/hardcoded credentials exist.",
    "1": "Basic password rules exist on corporate directory accounts, while local server accounts, static SSH keys, legacy apps, and CI/CD pipelines use weak passwords or hardcoded API secrets with no expiration.",
    "2": "Central SSO and password policies cover main business portals, while server SSH keys, non-human/service credentials, and internal tools have inconsistent authentication rules and manual secret rotation.",
    "3": "Strong authentication rules (complexity/length, lockout/throttling, secure credential storage, and secret-scanning/vaulting to prevent hardcoded credentials) are enforced consistently across human users, SSH keys, and service identities.",
    "4": "Phishing-resistant authentication, centralised SSO/federation, automated secret discovery in repos/CI, short-lived dynamic secrets/SSH certificates, and continuous credential-hygiene monitoring protect all human and machine authentication."
  },
  "11.7": {
    "0": "Multi-factor authentication (MFA) is not used anywhere.",
    "1": "MFA is enabled optionally or only for a few executives/cloud admins, leaving VPN, remote access, and most privileged logins password-only.",
    "2": "MFA is enforced on corporate VPN and email, but missing on direct server SSH, Kubernetes/platform APIs, internal admin consoles, or third-party remote access.",
    "3": "MFA is mandatory and enforced for all privileged accounts, remote access, and critical network and information systems, with secure recovery procedures and documented exceptions.",
    "4": "Phishing-resistant MFA (such as FIDO2/WebAuthn or smartcards) is enforced across all privileged, remote, and critical access paths with continuous conditional-access verification."
  },
  "12.1": {
    "0": "No asset classification scheme exists; information and systems are treated identically regardless of sensitivity.",
    "1": "Staff informally know which systems are sensitive, but there are no defined classification levels, ownership rules, or labelling guidelines.",
    "2": "A classification scheme (such as public/internal/confidential) is documented, but ownership assignment and labelling across systems, databases, and repositories are partial.",
    "3": "A documented asset classification scheme defines sensitivity/criticality levels, assigns asset owners, and is applied consistently across in-scope information, systems, and services with periodic reviews.",
    "4": "Classification metadata is integrated into the CMDB, data-loss prevention, and access policies, automatically enforcing handling and encryption rules based on asset sensitivity."
  },
  "12.2": {
    "0": "No rules exist for handling, storing, transferring, or disposing of assets according to sensitivity.",
    "1": "Staff store and transfer sensitive files via ad-hoc methods (such as personal drives or unencrypted exports) with no standard handling or disposal rules.",
    "2": "Handling guidelines exist for core customer/regulated data, but backups, developer test data, physical documents, and secure disposal procedures are inconsistent.",
    "3": "Documented asset handling procedures govern storage, transmission, labelling, retention, and secure disposal/sanitisation in line with asset classification, with records kept for sensitive disposal.",
    "4": "Automated data-handling controls, encrypted transfer channels, and certified media sanitisation workflows enforce classification rules continuously with full lifecycle audit trails."
  },
  "12.3": {
    "0": "No removable media policy or technical control exists; unencrypted USB drives can be used freely on any system.",
    "1": "Staff are verbally discouraged from using personal USB drives, but there is no formal policy, encryption rule, or technical restriction.",
    "2": "Removable media is restricted on corporate laptops, but servers, field/OT maintenance devices, or exception tracking lack consistent authorisation and encryption.",
    "3": "A documented removable media policy restricts use to authorised business cases, requires encryption and malware scanning before use, enforces technical port controls where feasible, and logs exceptions.",
    "4": "Endpoint and host device-control policies block unauthorised removable media automatically, enforce hardware/software encryption on approved devices, and alert on policy violations."
  },
  "12.4": {
    "0": "No asset inventory exists; the organisation does not know what hardware, software, or services it runs.",
    "1": "Partial spreadsheets track laptops or major vendor appliances, while virtual machines, community Linux hosts, DIY Kubernetes clusters, container images, and open-source dependencies are untracked.",
    "2": "A CMDB tracks core hardware and commercial software, but ownership, virtual/container workloads, open-source software components, end-of-life dates, and periodic network reconciliation are incomplete.",
    "3": "A complete, up-to-date inventory covers all in-scope hardware, operating systems, container platforms, software, and services with assigned owners, classification, and end-of-life/support status, reviewed and reconciled periodically.",
    "4": "Automated asset and software discovery (including build-time SBOM and package inventories) continuously reconciles live hosts and clusters against the CMDB, flagging shadow IT, vulnerable dependencies, and end-of-life components in real time."
  },
  "12.5": {
    "0": "No procedures exist to recover or securely wipe organisational assets when personnel leave or change roles.",
    "1": "Equipment return is handled informally by line managers; laptops, phones, badges, or local data copies are sometimes missed.",
    "2": "HR tracks laptop and badge return for employees, but contractors, mobile devices, and secure deletion of organisational data on BYOD/virtual assets are inconsistent.",
    "3": "Documented procedures ensure timely return, deposit, or verified secure deletion of all physical and digital organisational assets upon termination or transfer, with signed return/wipe records.",
    "4": "HR offboarding triggers automated asset-return tracking, remote device lock/wipe verification, and reconciliation against the asset inventory before offboarding tickets can close."
  },
  "13.1": {
    "0": "Critical facilities have no protection against power, cooling, or connectivity utility failures.",
    "1": "Basic surge protection or a small UPS exists in server closets, but generator backup, redundant cooling, or utility maintenance checks are absent.",
    "2": "Main data centres have UPS and cooling, but redundancy (N+1), dual telecom paths, or periodic generator/failover testing are incomplete across sites.",
    "3": "Critical facilities are protected against utility failures with redundant power (UPS/generators), climate control, dual connectivity, and scheduled maintenance and load testing with logs.",
    "4": "Continuously monitored redundant utilities with automated failover telemetry, regular full-load failover drills, and strict vendor SLAs protect all core and edge facilities."
  },
  "13.2": {
    "0": "Facilities have no protection against physical or environmental threats such as fire, flood, heat, or physical damage.",
    "1": "Basic office smoke detectors exist, but server rooms lack dedicated fire suppression, water-leak detection, or environmental risk assessments.",
    "2": "Core data centres have fire suppression and temperature sensors, but secondary equipment rooms or periodic environmental inspections are uneven.",
    "3": "Risk-based physical and environmental controls (fire detection/suppression, flood/humidity/temperature sensors, protective siting) cover all critical facilities, with regular inspections and maintenance records.",
    "4": "Real-time environmental telemetry feeds 24/7 facility monitoring with automated alerts, redundant suppression/containment systems, and periodic independent physical risk reviews."
  },
  "13.3": {
    "0": "No physical perimeter or access controls exist; unauthorised persons can enter server rooms or critical areas unchallenged.",
    "1": "Doors have basic keys or shared PIN codes with no entry logs, visitor sign-in, or regular review of who holds physical access.",
    "2": "Badge access and reception sign-in protect main buildings, but server-room cabinet access, visitor escort enforcement, or periodic physical-access reviews are inconsistent.",
    "3": "Physical perimeters and critical zones enforce individual badge/access controls, logged entry/exit, escorted visitor procedures, and periodic access-rights reviews.",
    "4": "Multi-layered physical security (mantraps/biometrics, CCTV integrated with access logs, automated revocation on HR offboarding, and regular physical penetration/tailgating tests) protects all critical sites."
  }
};

module.exports = { RUBRICS };
