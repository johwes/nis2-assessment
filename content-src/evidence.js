"use strict";

// Plain-English, findable audit-evidence artifacts for all 53 ENISA sections
// (adapted from ENISA Technical Implementation Guidance v1.0, CC BY 4.0, per
// docs/question-bank-review.md). Each item names the concrete file, log,
// ticket, register, or sign-off an IT admin or CISO would actually open,
// retaining Annex references for traceability with zero PDF footnote noise,
// duplicates, or fragments.
//
// Vendor-neutral: must contain zero terms from config/neutrality-terms.json.

const EVIDENCE = {
  "1.1": [
    "Current signed security policy (PDF or wiki page with version and date) covering risk, roles, incident handling, continuity, supply chain, secure lifecycle, effectiveness, training, cryptography, HR, access, assets, and physical security (Annex 1.1).",
    "Dated board or executive approval record (board minutes or signed management decision showing approval date).",
    "Sample onboarding policy acknowledgements (signed forms or HR-system acknowledgement export) for employees and key contractors."
  ],
  "1.2": [
    "Security role register naming the current holder and contact details for each security role (security lead, risk owner, system owners, incident lead).",
    "Formal appointment records (org chart, job descriptions, or management decision naming assigned security authorities).",
    "One-page RACI or responsibility matrix showing segregation of duties (who approves, who implements, and who audits)."
  ],
  "2.1": [
    "Documented risk management methodology (likelihood and impact scales plus management-approved risk tolerance, dated).",
    "Latest risk assessment register covering in-scope assets, identified threats/vulnerabilities, risk scores, and assessment date.",
    "Risk treatment plan extract linking each risk to a named owner, target due date, mitigation status, and signed acceptance for any residual risk."
  ],
  "2.2": [
    "Latest compliance review report (dated, stating scope, controls checked, and open findings).",
    "Policy exception log recording each deviation, compensating control, approver, and expiry date (for example, a legacy host without MFA isolated on an admin VLAN until a target retirement date).",
    "Technical compliance check output (such as baseline scan summary or remediation ticket tracker) showing follow-up on non-compliant systems."
  ],
  "2.3": [
    "Independent review schedule and reviewer independence statement (internal audit charter or external auditor engagement letter).",
    "Latest independent review or audit report covering security measures and incident handling, with scope, date, and findings.",
    "Management follow-up tracker showing remediation owners, due dates, and verified closure for independent review findings."
  ],
  "3.1": [
    "Approved incident handling policy (dated) covering roles, 24/7 escalation, internal/external comms, forensic preservation, supplier coordination, and NIS2 24h/72h/1-month CSIRT reporting workflows (Annex 3.1).",
    "On-call contact sheet (CSIRT, competent authority, legal, PR, critical suppliers) with last-verified date and out-of-band communication channel.",
    "Incident-plan test or tabletop exercise summary (date, scenario tested, participants, and resulting policy updates)."
  ],
  "3.2": [
    "Log-source inventory mapping networks, firewalls, identity provider, Linux/Windows servers, containers, and critical apps to the central log platform with retention periods stated.",
    "Log-integrity and time-synchronisation configuration note (tamper-resistant/write-once storage, NTP sync, restricted log access) plus pipeline-health check record.",
    "Sample correlation/alert rules and recent alert triage tickets showing active monitoring and follow-up."
  ],
  "3.3": [
    "Documented event-reporting procedure and channel details (service-desk form, dedicated security email/hotline, and automated alert routing).",
    "Reporting template or ticket form for suspicious events (phishing, lost device, anomaly) showing required fields and escalation target.",
    "Evidence staff know how to report (onboarding slide or intranet guide plus a recent phishing-simulation or reporting participation export)."
  ],
  "3.4": [
    "Severity-tier classification table mapping observable impact (downtime, users affected, data exposure, malicious or cross-border indicators) to severity levels and explicit NIS2 significant-incident triggers (Annex 3.4).",
    "Sample triage tickets or incident classification logs showing how recent events were scored, escalated, and decided within the 24h/72h reporting window."
  ],
  "3.5": [
    "Incident response team roster with assigned roles (incident commander, technical containment, forensics, comms) and on-call coverage.",
    "Two sample response runbooks (for example phishing and malware/ransomware) covering host isolation, token revocation, eradication, clean recovery from trusted sources, and forensic log preservation.",
    "Completed incident response log or drill record showing timestamps, actions taken, and chain-of-custody evidence handling."
  ],
  "3.6": [
    "Post-incident review reports for recent significant incidents documenting timeline, root-cause analysis, and response effectiveness.",
    "Action tracker showing lessons learned converted into updated controls, detection rules, or runbooks with owners and closure dates.",
    "Evidence of findings shared with relevant internal teams or external stakeholders (such as suppliers or upstream maintainers where applicable)."
  ],
  "4.1": [
    "Business Impact Analysis (BIA) extract listing critical services with approved recovery time (RTO) and recovery point (RPO) targets, dated.",
    "Business continuity and disaster recovery plans with step-by-step recovery order (identity, DNS, network, core apps, supplier dependencies).",
    "Latest continuity/DR test report (date, scenario including cyber/outage, actual vs target recovery times, and follow-up fixes)."
  ],
  "4.2": [
    "Backup schedule and architecture summary covering critical data, configurations, and infrastructure-as-code, including off-site/immutable isolation and access controls.",
    "Documented periodic restore-test logs (date, system restored, verification result, and recovery duration).",
    "Supplier SLA extract for outsourced backup or hosting services (RPO/RTO commitment and restore-test clause), where applicable."
  ],
  "4.3": [
    "Crisis management plan naming crisis roles, executive decision authority, escalation thresholds, and stakeholder/authority communication templates.",
    "Out-of-band communication directory and test record confirming crisis comms work when primary email or chat is unavailable.",
    "Recent crisis tabletop exercise report (participants, scenario, decisions tested, and improvements tracked)."
  ],
  "5.1": [
    "Supply chain security policy (dated) covering both commercial suppliers (risk assessment, security/notification SLAs, sub-processors, exit plans) and open-source software governance (Annex 5.1).",
    "Sample supplier risk assessment or contractual security addendum showing incident-notification timelines and end-of-life/support clauses.",
    "Open-source component governance record (list of critical community/FOSS stacks with support/stewardship model, risk review, or SBOM/CVE monitoring plan)."
  ],
  "5.2": [
    "Direct supplier and service provider registry listing supplier name, supplied ICT products/services, criticality tier, and named 24/7 security contacts.",
    "Supplier registry review record showing last review date, named owner, and recent additions or offboarded vendors."
  ],
  "6.1": [
    "Documented ICT acquisition procedure integrating mandatory cybersecurity criteria into tenders, vendor evaluations, and open-source component selection (Annex 6.1).",
    "Two sample tender/procurement or open-source intake records showing security requirements, support/end-of-life commitments, and pre-live acceptance sign-off, dated."
  ],
  "6.2": [
    "Documented secure development lifecycle (SSDLC) rules covering security requirements, threat modelling, peer code review, and separated dev/test/prod environments.",
    "Lifecycle evidence sample: repository branch-protection policy, one completed security code-review record, and one CI/CD security test report.",
    "Build and dependency evidence sample: one build-time SBOM (CycloneDX or SPDX) plus cryptographic signing/provenance record for a shipped release."
  ],
  "6.3": [
    "Hardened baseline configuration documents covering OS, network devices, and container/Kubernetes clusters (allowed ports, protocols, services, and default-deny settings).",
    "Configuration management and drift-check output (configuration-as-code repo history, GitOps sync status, or baseline compliance scan report).",
    "Baseline review log showing last review date, approver, and recorded configuration changes."
  ],
  "6.4": [
    "Documented change, repair, and maintenance procedure (covering ITSM change workflows and/or peer-reviewed GitOps/CI-CD pipelines) defining impact assessment, independent approval, pre-production testing, rollback or safe roll-forward plans, and emergency change review.",
    "Sample closed change tickets or merged, peer-reviewed pull requests and CI/CD deployment logs (standard and emergency) showing impact assessment, independent approval, pre-prod test result, recovery plan, and post-change verification."
  ],
  "6.5": [
    "Risk-based security testing schedule covering recurring vulnerability scans and periodic independent penetration tests across in-scope networks, hosts, containers, and apps (Annex 6.5).",
    "Recent vulnerability scan and penetration test reports (scope, test date, methodology, and severity-ranked findings).",
    "Remediation and retest tracker showing critical/high findings assigned to owners and verified closed."
  ],
  "6.6": [
    "Documented security patch management procedure defining risk-based prioritisation, deployment SLAs, pre-rollout testing, and removal/isolation of unsupported software.",
    "Patch deployment log extract (system, CVE/advisory ID, deployed date, verification status, and responsible owner).",
    "Evidence linking patch tracking to the asset inventory (such as vulnerability/patch dashboard or scheduled rollout plan across OS, containers, and appliances)."
  ],
  "6.7": [
    "Up-to-date network architecture diagrams showing perimeter, internal/east-west, hybrid-cloud, remote-access, and OT/edge boundaries.",
    "Firewall and routing rule-base extract plus latest periodic rule-review sign-off showing stale or overly permissive rules removed.",
    "Encryption-in-transit configuration summary (TLS/VPN/IPsec standards across external, internal API, and remote links) and network monitoring alerts."
  ],
  "6.8": [
    "Network segmentation diagram and zone matrix separating production, OT/industrial, administration, corporate IT, and guest zones.",
    "Container or cloud network policy extract (default-deny workload isolation rules) and firewall zone enforcement configuration.",
    "Inter-zone access review record (last review date, stale rules removed, and verification that IT-to-OT traffic routes only through monitored DMZ proxies)."
  ],
  "6.9": [
    "Endpoint protection / detection and response (EPP/EDR) deployment coverage report across workstations, servers, and email/web gateways.",
    "Server and container execution-control configuration (application allow-listing, integrity enforcement, or signed-image admission policy).",
    "Recent malware or runtime-threat alert logs showing quarantine, containment, and resolution."
  ],
  "6.10": [
    "Public vulnerability disclosure policy and intake channel (such as published security.txt or disclosure web page with response commitments).",
    "Vulnerability intake and triage tracker covering commercial vendor advisories, upstream open-source CVEs (correlated with SBOM/VEX), CVSS/EPSS scores, and remediation SLAs.",
    "Sample coordinated disclosure or upstream-reporting record (communication with supplier, open-source maintainer, or national CSIRT)."
  ],
  "7.1": [
    "Approved effectiveness-assessment policy (dated) defining scope, assessment methods (audits, technical tests, KPIs, exercises), cadence, roles, and board reporting (Annex 7.1).",
    "Annual effectiveness-assessment plan or calendar showing scheduled reviews across technical and organisational controls."
  ],
  "7.2": [
    "Defined security KPI and control-effectiveness register (for example patch SLA rates, MFA coverage, restore-test pass rates, baseline drift, and Mean Time to Recovery (MTTR) targets).",
    "Sample management effectiveness report (dated) combining repeatable technical check results, audit/test findings, and open remediation priorities."
  ],
  "7.3": [
    "Periodic review record for the effectiveness-assessment policy and KPIs (review date, participants, and changes approved).",
    "Evidence of assessment updates triggered by recent incidents, architecture shifts, or audit lessons."
  ],
  "8.1": [
    "Cyber hygiene and awareness programme outline covering phishing, safe remote work, password/MFA hygiene, device security, and incident reporting.",
    "Employee and contractor participation records (who completed awareness briefings and when) plus one sample awareness material or phishing-simulation report."
  ],
  "8.2": [
    "Role-based security training curriculum covering general staff, technical specialists (admins, developers, cloud/container operators, responders), and management bodies.",
    "Training completion matrix by role plus verifiable management-body (board/executive) cybersecurity risk-training attendance records (NIS2 Article 20)."
  ],
  "9.1": [
    "Approved cryptography policy (dated) defining where encryption and digital signatures are required for data in transit, data at rest, backups, and code/artifact signing (Annex 9.1).",
    "Mapping or compliance record showing how cryptographic controls align with asset classification and risk assessments."
  ],
  "9.2": [
    "Approved cryptographic standards list (permitted algorithms, minimum key lengths, TLS 1.2+/SSH cipher suites, and prohibited legacy protocols) (Annex 9.2).",
    "Key and certificate management procedure covering generation, secure storage (HSM or secrets vault), rotation schedules, backup, and revocation.",
    "Sample key/certificate inventory or automated renewal log showing active lifecycle management."
  ],
  "9.3": [
    "Summary of active cryptographic protocols, certificates, and cipher suites across external and internal services (or CBOM extract where maintained).",
    "Latest periodic cryptography review record (dated) comparing current algorithms against state-of-the-art guidance, with a migration plan for deprecated items."
  ],
  "10.1": [
    "HR security procedure covering security responsibilities before, during, and after employment for both permanent staff and contractors.",
    "Employment and contractor agreement template extract showing confidentiality and information-security obligations."
  ],
  "10.2": [
    "Risk-tiered background verification policy defining screening depth by role sensitivity in line with applicable employment law (Annex 10.2).",
    "Background verification completion log (role tier, checks completed, completion date, and contractor/agency assurance route)."
  ],
  "10.3": [
    "Documented termination and role-change checklist covering physical badges, corporate SSO/VPN, local Linux/OS accounts, SSH keys, cloud/cluster roles, and third-party tools.",
    "Sample completed offboarding tickets with timestamps verifying timely access revocation and reconciliation against active directories."
  ],
  "10.4": [
    "Documented HR disciplinary procedure explicitly covering intentional or repeated violations of information security policies, communicated to staff.",
    "Redacted review or HR/security governance record confirming consistent handling of policy-breach cases (where applicable)."
  ],
  "11.1": [
    "Approved access control policy (dated) defining least privilege, need-to-know, segregation of duties, session timeouts, and review cadence across all logical and physical systems.",
    "Policy review record showing last review date, approver, and updates made."
  ],
  "11.2": [
    "Access provisioning and review procedure covering formal approval, role-change updates, revocation, and periodic recertification for human and non-human/service accounts.",
    "Sample approved access-request ticket plus account-change register extract showing grant, modify, and revoke dates.",
    "Latest periodic access-rights recertification sign-off showing stale or excess permissions removed."
  ],
  "11.3": [
    "Privileged account register listing root, sudo, domain, cloud, and Kubernetes admin accounts with named owners and separation from daily user accounts.",
    "Privileged access vault, SSH key/certificate governance, or just-in-time elevation configuration summary.",
    "Sample privileged session audit logs and latest periodic privileged-access review record."
  ],
  "11.4": [
    "Hardening and network-isolation summary for administration systems, bastion/jump hosts, Kubernetes/cloud control planes, CI/CD runners, and out-of-band BMC interfaces.",
    "Sample administrative access logs showing admin sessions originating only from authorised bastions, identity-aware proxies (ZTNA), or hardened administration workstations."
  ],
  "11.5": [
    "Active account inventory covering corporate directory users, local OS accounts, vendor accounts, and non-human/service identities (API keys, CI/CD tokens) with named owners.",
    "Policy or audit check confirming unique identifiers and documenting any break-glass shared account (vaulted and individually logged)."
  ],
  "11.6": [
    "Authentication configuration summary across identity provider, servers, and APIs (password/passphrase rules, brute-force lockout, secure credential storage).",
    "Secret-scanning or secrets-vault report demonstrating elimination of hardcoded credentials in code repositories and CI/CD pipelines."
  ],
  "11.7": [
    "MFA policy and coverage report showing enforced MFA across corporate SSO/VPN, direct server SSH, Kubernetes/cloud APIs, internal admin consoles, and third-party remote access.",
    "MFA recovery verification procedure and documented exception log (with compensating controls and expiry dates) for any non-MFA legacy system."
  ],
  "12.1": [
    "Asset classification scheme defining sensitivity and criticality tiers, labelling rules, and owner responsibilities.",
    "Sample classified asset list (systems, databases, repositories, and data stores) showing assigned classification labels and named owners."
  ],
  "12.2": [
    "Asset handling procedures mapping each classification tier to storage, labelling, transfer, test-data masking, retention, and secure disposal rules.",
    "Sample media sanitisation or secure disposal certificates for decommissioned drives, servers, or sensitive media."
  ],
  "12.3": [
    "Removable media policy extract covering permitted business cases, mandatory encryption, malware scanning, technical port-blocking, and field-exception approval (Annex 12.3).",
    "Endpoint device-control policy status or approved removable-media exception register (with owner and expiry)."
  ],
  "12.4": [
    "Asset inventory / CMDB extract covering hardware, VMs, Linux/Windows hosts, Kubernetes clusters, cloud services, commercial software, and open-source components (with owner, classification, and end-of-life date).",
    "Inventory reconciliation record showing last periodic discovery or reconciliation against your authoritative asset inventory / CMDB and remediation of shadow IT or decommissioned assets."
  ],
  "12.5": [
    "Asset return and remote-wipe procedure covering laptops, phones, badges, tokens, and organisational data on BYOD or virtual/cloud test assets upon termination or transfer.",
    "Sample signed asset-return forms or MDM remote-wipe completion logs reconciled against the asset inventory."
  ],
  "13.1": [
    "Facility utilities architecture summary documenting redundant power (UPS, generators), climate/cooling systems, and dual connectivity paths for critical sites.",
    "Preventive maintenance and utility load-test logs (UPS battery tests, generator failover tests, and dates)."
  ],
  "13.2": [
    "Site environmental risk assessment covering fire, flood, heat, humidity, and physical damage per critical location.",
    "Physical/environmental control list (fire detection/suppression, water-leak and temperature sensors) with latest inspection and maintenance dates."
  ],
  "13.3": [
    "Physical perimeter and server-room access control summary (badge/biometric zones, CCTV, locked racks, and escorted visitor rules).",
    "Access evidence sample: recent badge entry/exit log extract, visitor sign-in log, and latest periodic physical-access review."
  ]
};

module.exports = { EVIDENCE };
