"use strict";

// NIS-017: Plain-English "What good looks like" and "Common gap" guidance
// for all 53 ENISA sections (Reg. EU 2024/2690 Annex). Grounded in each
// section's ENISA requirements so respondents can immediately compare their
// day-to-day reality against Level 3 expectations without decoding legal prose.
//
// Vendor-neutral: must contain zero terms from config/neutrality-terms.json.

const GUIDANCE = {
  "1.1": [
    "Good practice: The board or executive management actively reviews and approves a written information security policy (with dated approval in board minutes), sets clear risk tolerance, and links the policy to supporting technical standards.",
    "Good practice: All employees and relevant external parties (contractors, key suppliers) acknowledge the policy at onboarding and after major updates, and the policy is reviewed at least once a year.",
    "Common gap: An IT manager writes a policy PDF that sits untouched on an intranet wiki with no board sign-off, no staff acknowledgement records, and no annual review."
  ],
  "1.2": [
    "Good practice: Named individuals own security governance, risk management, incident response, and each critical system, with a clear reporting line to senior management and enough budget/authority to act.",
    "Good practice: Conflicting duties are separated (for example, the person who writes or deploys production changes cannot also self-approve them or delete their own audit logs).",
    "Common gap: Security is treated as an informal side-duty of overworked IT admins, with unclear ownership across network, Linux/cloud, and application teams and no segregation of duties."
  ],
  "2.1": [
    "Good practice: You use a repeatable risk methodology with defined likelihood/impact scales and management-approved risk tolerance, covering all critical IT, OT, cloud, and supplier assets.",
    "Good practice: Identified risks flow into a tracked risk treatment plan with named owners, target dates, and documented management sign-off for any accepted residual risk, updated at least annually and on major changes.",
    "Common gap: A one-off risk spreadsheet is built for an audit, never updated when new systems or threats appear, and high risks sit open for years with no owner or deadline."
  ],
  "2.2": [
    "Good practice: Scheduled technical and procedural checks verify that systems actually follow your security policies and legal obligations, rather than assuming compliance once a policy is published.",
    "Good practice: Any temporary policy exception (such as a delayed patch on a legacy system) is formally logged with compensating controls, management approval, and an expiry date.",
    "Common gap: Compliance is checked only in a frantic scramble before an external audit, leaving configuration drift and undocumented exceptions invisible all year."
  ],
  "2.3": [
    "Good practice: Qualified reviewers who are independent of the team operating the controls (internal audit or external specialists) periodically review both your security measures and your incident handling.",
    "Good practice: Review reports go straight to senior management, and every finding is tracked to verified closure with clear deadlines.",
    "Common gap: Teams only self-assess their own work, or external audit reports are filed away without tracking whether findings were actually fixed."
  ],
  "3.1": [
    "Good practice: A written, tested incident handling policy defines who declares an incident, 24/7 or on-call escalation paths, internal/external comms, forensic preservation, and NIS2 notification timelines (24h early warning, 72h notification, 1-month final report; trust services: notification also at 24h).",
    "Good practice: Key contacts (national CSIRT, legal, PR, critical suppliers, and open-source/upstream escalation channels) are kept current and reachable even if primary email or chat is down.",
    "Common gap: Teams rely on an IT outage playbook that only works during office hours, with no tested path to hit the 24-hour early-warning clock on a Friday night."
  ],
  "3.2": [
    "Good practice: Security logs from networks, firewalls, identity directories, Linux/Windows servers, containers, and critical apps stream to a central, time-synchronised, tamper-resistant log platform with defined retention.",
    "Good practice: Correlation rules and alerts are actively monitored (not just stored), with clear triage ownership and coverage of upstream/open-source component alerts.",
    "Common gap: Only corporate firewalls or office IT feed the SIEM while Linux servers, container clusters, or OT/edge systems log only to local disks that attackers can wipe."
  ],
  "3.3": [
    "Good practice: Every employee, contractor, and supplier knows a simple, single channel to report suspicious activity (phishing, lost devices, anomalies) quickly and without fear of blame.",
    "Good practice: Automated alerts from security tools route reliably into the same triage queue with clear response expectations, including outside normal business hours.",
    "Common gap: Staff email random IT staff when something looks odd, and automated security alerts pile up in an unmonitored mailbox over weekends."
  ],
  "3.4": [
    "Good practice: Written classification criteria map observable impact (outage duration, affected users, data exposure, cross-border or malicious indicators) to severity tiers and explicit NIS2 significant-incident triggers.",
    "Good practice: On-call analysts can apply the criteria consistently under pressure so legal and management know within hours whether a 24-hour early warning to the CSIRT is required (trust services: full notification also due at 24h).",
    "Common gap: Severity is guessed subjectively in chat threads, causing hours of debate over whether an event is 'just an IT glitch' or a reportable NIS2 incident."
  ],
  "3.5": [
    "Good practice: Tested response playbooks cover containment (isolating hosts, revoking tokens, blocking traffic), eradication of root cause, clean recovery from trusted sources, and preserving forensic evidence.",
    "Good practice: Responders can execute containment repeatably across fleets (ideally via orchestration/automation) without relying on one engineer manually SSHing into dozens of hosts.",
    "Common gap: Containment depends on tribal knowledge and manual ad-hoc commands, risking re-infection during recovery or accidentally destroying forensic logs."
  ],
  "3.6": [
    "Good practice: After every significant incident (or near-miss), a structured review documents the timeline, root cause, what worked, and what failed, producing tracked action items.",
    "Good practice: Lessons feed directly back into risk assessments, detection rules, patching, runbooks, and supplier/open-source maintainer notifications where relevant.",
    "Common gap: Once service is restored, teams move on to the next fire without fixing the underlying misconfiguration or updating runbooks."
  ],
  "4.1": [
    "Good practice: Business continuity and disaster recovery plans are based on a Business Impact Analysis that sets realistic recovery time (RTO) and recovery point (RPO) targets for every critical service.",
    "Good practice: Plans specify step-by-step recovery order, dependencies (identity, DNS, network, suppliers), and named roles, and are tested and updated at least annually.",
    "Common gap: DR plans exist on paper for legacy data centres but omit modern cloud/container workloads, identity dependencies, or cyber-attack scenarios where primary systems cannot be trusted."
  ],
  "4.2": [
    "Good practice: Backups cover critical data, system configurations, and infrastructure-as-code, with off-site and offline/immutable copies isolated from production admin credentials so ransomware cannot encrypt them.",
    "Good practice: Restores are actually tested on a schedule against RTO/RPO targets (not just checking 'backup job succeeded' emails), and critical services have tested redundancy.",
    "Common gap: Nightly snapshots live on the same network or under the same admin credentials as production, and nobody has tested a full clean rebuild in over a year."
  ],
  "4.3": [
    "Good practice: A named crisis team (executive, technical, legal, communications, HR) has clear decision authority, prepared stakeholder/regulator templates, and out-of-band communication channels.",
    "Good practice: The team runs periodic cyber-crisis tabletop exercises (such as a multi-day ransomware or major supplier outage) and updates the plan based on gaps found.",
    "Common gap: Crisis response is improvised during major disruptions, with executives unsure who approves ransom/shutdown decisions or how to communicate if corporate email is compromised."
  ],
  "5.1": [
    "Good practice (commercial suppliers): Before onboarding a critical vendor, you verify their security posture, put security and fast incident-notification SLAs in the contract (aligned with your 24h/72h NIS2 clock), require sub-processor and end-of-life notice, and review critical suppliers annually. For commercial products with digital elements on the EU market, an EU Cyber Resilience Act (CRA) CE marking / Declaration of Conformity and declared support period (full application 11 December 2027) provide useful baseline due-diligence evidence—though they do not replace contractual incident SLAs, SaaS/operational checks, or your own risk review.",
    "Good practice (open-source & community software): Because non-commercial community projects are largely outside the EU CRA and carry no CE marking or SLA, you explicitly decide how each critical OSS stack (OS, container platform, libraries) is supported—either via commercial/steward-backed support with CVE SLAs and build provenance, or a documented risk assessment, SBOM tracking, active CVE monitoring, and a funded plan to patch or replace it.",
    "Common gap: Standard procurement contracts omit cyber-incident notification clauses, while engineering teams adopt community-supported Linux, DIY container clusters, and upstream libraries with no risk review, no SBOM, and no owner when a critical CVE lands."
  ],
  "5.2": [
    "Good practice: A single, maintained registry lists every direct ICT supplier and service provider, what products/services they supply, their criticality to your operations, and named 24/7 security/incident contacts.",
    "Good practice: The registry is reviewed periodically and updated when contracts start, change, or end, so during an incident you know immediately which vendors to contact.",
    "Common gap: Supplier information is scattered across finance invoices and procurement emails, with no security contact points and no map showing which critical systems depend on which vendor."
  ],
  "6.1": [
    "Good practice: Security requirements (hardening, encryption, authentication, logging, vulnerability handling) are mandatory evaluation criteria before buying commercial ICT products or adopting open-source components.",
    "Good practice: Before go-live, you verify clear end-of-life/support commitments (including an EU CRA Declaration of Conformity and stated support period where applicable for commercial digital products), run a documented security acceptance check, and—for community open-source components that carry no CE marking—verify active maintenance, SBOM availability, and build provenance.",
    "Common gap: Business units buy SaaS/COTS tools or engineers pull in community OS images and upstream packages on speed alone, discovering missing SSO, short support lifecycles, or unpatched CVEs only after production launch."
  ],
  "6.2": [
    "Good practice: In-house and customised software follows a secure development lifecycle with threat modelling, peer/security code reviews, separated dev/test/prod environments, and automated static/dynamic testing.",
    "Good practice: Third-party open-source dependencies and base container images are vetted before use, with build-time SBOMs (CycloneDX/SPDX), VEX/CSAF triage, and cryptographically signed builds/provenance (aligned with SLSA/SSDF).",
    "Common gap: Developers pull floating upstream libraries and unverified community container images into local or ad-hoc builds with no SBOM, no artifact signing, and no way to know which apps contain a newly disclosed CVE."
  ],
  "6.3": [
    "Good practice: Hardened baseline configurations (aligned with recognised benchmarks) are documented and enforced across all operating systems, network devices, cloud accounts, and container/Kubernetes clusters.",
    "Good practice: Changes to baselines are version-controlled and recorded, and automated checks (or GitOps/configuration-as-code) detect and remediate configuration drift.",
    "Common gap: Servers and DIY Kubernetes clusters are set up manually with default settings or one-off scripts, drifting apart over time with no baseline record or drift visibility."
  ],
  "6.4": [
    "Good practice: Every production change, repair, or maintenance activity follows a documented workflow with impact assessment, independent approval, pre-production testing, a tested rollback plan, and post-change verification.",
    "Good practice: Emergency changes are logged and reviewed after the fact, and repeatable automation/CI-CD pipelines replace error-prone manual production edits.",
    "Common gap: Core appliances go through a change board, while Linux hosts, scripts, and container clusters are edited live via manual SSH with no rollback test or audit trail."
  ],
  "6.5": [
    "Good practice: Risk-based security testing combines scheduled vulnerability scanning across networks, hosts, containers, and dependencies with periodic independent penetration testing of critical and external-facing systems.",
    "Good practice: Test scope, methods, and results are documented clearly, and high/critical findings are tracked to verified remediation and re-testing.",
    "Common gap: Only an annual external pen-test runs on the public website while internal infrastructure, APIs, container images, and major releases go untested."
  ],
  "6.6": [
    "Good practice: A formal patch process linked to your asset inventory prioritises CVEs by severity and exposure, sets clear deployment SLAs across OS, containers, appliances, and open-source libraries, tests patches before rollout, and logs every deployment.",
    "Good practice: Unsupported or end-of-life hardware and software are tracked and removed on a risk-based schedule (or isolated with documented compensating controls until replaced).",
    "Common gap: Office laptops get monthly updates, while community-supported Linux fleets (delayed by upstream rebuild lag), container base images, network appliances, and legacy servers sit unpatched for months."
  ],
  "6.7": [
    "Good practice: Network architecture enforces least-privilege filtering and strong encryption in transit across perimeter firewalls, east-west internal/API traffic, hybrid-cloud/edge links, and OT/remote connections.",
    "Good practice: Firewall and routing rules are documented, justified by business need, reviewed periodically to remove stale rules, and paired with active traffic monitoring.",
    "Common gap: Perimeter firewalls and public HTTPS are solid, while internal east-west traffic, hybrid-cloud links, or legacy/OT protocols run unencrypted and overly permissive firewall rules accumulate for years."
  ],
  "6.8": [
    "Good practice: Critical production systems, OT/industrial zones, administration planes, corporate IT, and guest networks are separated into distinct zones with default-deny, least-privilege inter-zone rules.",
    "Good practice: Container and cloud workloads enforce network policies to prevent lateral movement, and IT-to-OT boundaries route only through dedicated, monitored DMZ/proxy points.",
    "Common gap: Once an attacker lands on a corporate laptop or one compromised container pod, flat internal routing lets them reach databases, management interfaces, or OT systems directly."
  ],
  "6.9": [
    "Good practice: Managed, up-to-date anti-malware and runtime threat detection protect workstations, email/web gateways, Linux/Windows servers, and container runtimes with centralised alerting.",
    "Good practice: Execution controls (such as application allow-listing, integrity checks, and signed-only container image admission) block unauthorised binaries and unverified upstream images from running.",
    "Common gap: Endpoint antivirus covers corporate laptops, while Linux servers and container clusters have no runtime detection and freely pull unsigned images from public registries."
  ],
  "6.10": [
    "Good practice: A public vulnerability-reporting channel (such as security.txt) and internal advisory intake funnel both commercial vendor advisories and upstream open-source CVEs into structured severity triage (CVSS/EPSS + SBOM/VEX context).",
    "Good practice: Remediation is tracked to SLA closure, and confirmed vulnerabilities in third-party or open-source software are coordinated responsibly with suppliers, maintainers, or national CSIRTs.",
    "Common gap: Security advisories land in individual engineers' inboxes with no central intake, no public disclosure contact, and no systematic tracking of upstream open-source CVEs."
  ],
  "7.1": [
    "Good practice: A management-approved policy defines how you verify that your cybersecurity controls actually work—specifying scope, assessment methods (audits, tests, metrics, exercises), cadence, roles, and board reporting.",
    "Good practice: The policy ensures effectiveness assessments cover technical, operational, and supplier controls rather than only paperwork reviews.",
    "Common gap: Effectiveness is assumed because no breach has been noticed yet, with no written policy defining how or how often security controls must be proved effective."
  ],
  "7.2": [
    "Good practice: Concrete KPIs and repeatable technical checks measure real control performance (for example patch SLA compliance, MFA coverage, backup restore success, baseline drift, and mean time to detect/contain) and report trends to management.",
    "Good practice: Evidence comes from live system telemetry and test results rather than manual pre-audit screenshots or self-reported checklists.",
    "Common gap: Management only sees high-level 'green' status slides or training percentages, hiding unpatched server fleets, failing backups, or unmonitored clusters."
  ],
  "7.3": [
    "Good practice: Your effectiveness-assessment policy, KPIs, and testing methods are reviewed at planned intervals—and promptly after major incidents, architecture shifts, or regulatory updates—with review records kept.",
    "Good practice: Metrics that no longer reflect real risk are retired and replaced with stronger technical indicators.",
    "Common gap: The same stale checklist is reused year after year even after migrating to cloud/containers or experiencing an incident that exposed blind spots."
  ],
  "8.1": [
    "Good practice: All personnel (including contractors and leadership) receive practical cyber hygiene guidance at onboarding and regularly thereafter—covering phishing, safe remote work, password/MFA hygiene, device locking, and how to report incidents.",
    "Good practice: Awareness is reinforced through multiple channels and realistic exercises (such as phishing simulations), with participation tracked.",
    "Common gap: Awareness consists of a single generic slide deck sent once a year by email, with no verification of who read it and no practical guidance on reporting suspicious events."
  ],
  "8.2": [
    "Good practice: Management bodies (board/executives) complete and document mandatory cybersecurity risk-management training (NIS2 Article 20), enabling them to challenge and oversee security investments.",
    "Good practice: Technical teams (system admins, developers, Kubernetes/cloud operators, incident responders) receive periodic role-based training (secure coding, hardening, incident drills) with completion records kept.",
    "Common gap: Only general employee awareness exists; board members have no documented risk training, and developers or Linux/cloud admins learn security purely by trial and error."
  ],
  "9.1": [
    "Good practice: An approved cryptography policy clearly states where encryption and digital signatures are mandatory—covering data in transit (external and internal), sensitive data at rest, backups, and code/artifact signing.",
    "Good practice: Policy rules map directly to your asset classification and risk assessment so engineers know exactly what must be encrypted without guessing.",
    "Common gap: Encryption is applied opportunistically (HTTPS on public sites and laptop disk encryption) with no policy for internal service-to-service traffic, backups, or artifact signing."
  ],
  "9.2": [
    "Good practice: Written standards define approved algorithms, protocols, and minimum key lengths (disabling weak TLS/SSH ciphers), backed by formal key management covering generation, secure storage (HSM/vault), rotation, backup, and revocation.",
    "Good practice: System-wide crypto policies and automated certificate lifecycle management prevent weak ciphers and surprise certificate-expiry outages.",
    "Common gap: Servers and internal apps run inconsistent cipher suites and long-lived self-signed certificates managed in spreadsheets, with private keys copied manually across hosts."
  ],
  "9.3": [
    "Good practice: You periodically review your cryptographic policy, algorithms, and live implementations against current standards and state-of-the-art guidance, maintaining a migration roadmap for deprecated protocols and post-quantum readiness.",
    "Good practice: You keep a cryptographic inventory so you know where legacy ciphers, certificates, or keys are still in use before they break or become insecure.",
    "Common gap: Weak protocols (like old TLS versions or SHA-1/legacy SSH algorithms) are only discovered when a browser blocks a site or an external pen-tester flags them."
  ],
  "10.1": [
    "Good practice: Security responsibilities are built into the entire employment lifecycle—communicated during recruitment, written into employee and contractor agreements (including confidentiality), and reinforced throughout employment.",
    "Good practice: HR, legal, and security coordinate so contractors and temporary staff face the same baseline security obligations as permanent employees.",
    "Common gap: Standard HR contracts cover basic NDA terms for permanent staff, while contractors, agency staff, and third-party admins onboard with no documented security obligations."
  ],
  "10.2": [
    "Good practice: Proportionate background and qualification checks (aligned with local employment law) are completed before granting access, with stricter verification for privileged admins, security staff, and roles handling sensitive data.",
    "Good practice: Verification applies to both employees and contractors (directly or via contractual assurance from staffing agencies), with completion dates recorded.",
    "Common gap: Checks are done inconsistently or skipped entirely for contractors and urgent technical hires who immediately receive privileged production access."
  ],
  "10.3": [
    "Good practice: HR immediately triggers a tracked offboarding or role-change workflow that revokes or adjusts physical badges and logical access across corporate SSO, VPN, local Linux/OS accounts, SSH keys, cloud/cluster roles, and third-party tools.",
    "Good practice: Access revocation is verified against active account inventories (not just assumed complete when a ticket is closed), and post-employment confidentiality obligations are reaffirmed.",
    "Common gap: Corporate email is disabled on a leaver's last day, while their local Linux accounts, static SSH keys, cloud API tokens, or SaaS logins remain active for months."
  ],
  "10.4": [
    "Good practice: A clear, communicated disciplinary process (aligned with labour law) addresses intentional or repeated security policy breaches fairly and consistently, with security and HR involved and records kept.",
    "Good practice: Staff understand both the consequences of deliberate policy violations and that honest mistake reporting (such as clicking a phishing link) is encouraged rather than punished.",
    "Common gap: Security policy breaches are handled informally and inconsistently by line managers with no documented procedure or HR/security coordination."
  ],
  "11.1": [
    "Good practice: A management-approved access control policy enforces least privilege, need-to-know, and segregation of duties across all logical and physical systems (corporate IT, servers, cloud, containers, OT, and third parties).",
    "Good practice: The policy sets clear rules for account types, approval authority, session timeouts, and periodic access reviews, and is reviewed periodically.",
    "Common gap: Access rules exist on paper for office IT, while engineering, cloud, and legacy infrastructure grant broad default access ('everyone in ops gets admin')."
  ],
  "11.2": [
    "Good practice: Formal workflows require owner approval before provisioning access, prompt modification when roles change, immediate removal on exit, and scheduled access-rights recertifications across human and non-human/service accounts.",
    "Good practice: Access reviews produce auditable sign-off records and actually remove stale or over-privileged permissions (including on Linux hosts, clusters, and COTS apps).",
    "Common gap: Access is granted via chat messages and never reviewed when people change teams, causing steady privilege creep and orphaned service accounts."
  ],
  "11.3": [
    "Good practice: Privileged accounts (root, sudo, domain/cloud/Kubernetes admin) are separated from daily user accounts, restricted to authorised staff, vaulted with rotation or just-in-time elevation, and fully session-logged.",
    "Good practice: Static SSH keys (authorized_keys) are eliminated or centrally governed with expiration/certificates, and privileged access is reviewed regularly.",
    "Common gap: Admins share root passwords, copy permanent SSH keys across Linux fleets, or hold permanent cluster-admin / domain-admin rights from their everyday accounts with no session audit."
  ],
  "11.4": [
    "Good practice: Administration systems—including Kubernetes/cloud control planes, hypervisors, CI/CD runners, and out-of-band management (BMC/baseboard controllers)—are isolated on dedicated management networks and hardened.",
    "Good practice: Admins reach management interfaces only through audited bastion/jump hosts or dedicated, hardened administration workstations (never directly from general internet-browsing laptops).",
    "Common gap: A jump box protects core routers, while cloud consoles, Kubernetes APIs, hypervisors, and Linux servers are administered directly from everyday corporate laptops."
  ],
  "11.5": [
    "Good practice: Every human user and non-human workload (service accounts, API keys, CI/CD tokens) has a unique identity—shared generic logins are prohibited (or strictly break-glass, vaulted, and logged).",
    "Good practice: You maintain a complete inventory of active corporate, local OS, vendor, and service accounts with a named owner for every non-human identity.",
    "Common gap: Staff have unique corporate logins, but local server accounts, vendor support logins, and dozens of unowned service/API accounts accumulate with no central inventory."
  ],
  "11.6": [
    "Good practice: Strong authentication rules (password length/complexity, brute-force lockout/throttling, secure hashed storage, and secret vaulting) apply consistently across corporate portals, servers, SSH keys, and APIs.",
    "Good practice: Automated secret scanning prevents hardcoded passwords and API tokens in source code, config files, and CI/CD pipelines, and credentials rotate on a defined lifecycle.",
    "Common gap: Corporate SSO has strong password rules, while internal tools, Linux hosts, and CI/CD pipelines rely on static passwords, unrotated SSH keys, or secrets committed to repositories."
  ],
  "11.7": [
    "Good practice: Strong multi-factor authentication (ideally phishing-resistant such as FIDO2/WebAuthn or smartcards) is mandatory for all privileged accounts, remote access, and critical systems—including direct server SSH, cluster/cloud APIs, internal admin consoles, and third-party remote access.",
    "Good practice: Account recovery and MFA reset flows are tightly verified so social engineering cannot bypass MFA, and any rare technical exception is documented with compensating controls.",
    "Common gap: MFA protects corporate email and VPN, but admins can still SSH directly into Linux servers, hit Kubernetes/cloud APIs, or log into internal admin panels with a password or static key alone."
  ],
  "12.1": [
    "Good practice: A clear classification scheme (such as public, internal, confidential, restricted) defines sensitivity and criticality levels, assigns an owner to every asset, and maps each level to required protection controls.",
    "Good practice: Classification is applied consistently across information, databases, servers, applications, and repositories—and updated when an asset's sensitivity changes.",
    "Common gap: A classification table exists in a policy document, but actual systems, file shares, databases, and repositories are unlabelled and lack named owners."
  ],
  "12.2": [
    "Good practice: Practical handling rules tell staff how to store, label, share, back up, and securely wipe or destroy assets based on their classification (both digital and physical media).",
    "Good practice: Sensitive production data is not copied unprotected into developer test environments or personal cloud drives, and secure disposal/sanitisation is logged.",
    "Common gap: Customer or subscriber data is strictly guarded in production, but engineers export unmasked dumps to test servers or transfer files via ad-hoc unencrypted channels."
  ],
  "12.3": [
    "Good practice: A documented policy restricts removable media (USB drives, external disks) to authorised business cases, requiring hardware/software encryption, malware scanning before use, and technical port blocking where feasible.",
    "Good practice: Exceptions (such as field engineers maintaining remote sites or air-gapped equipment) are formally approved, logged, and use managed encrypted media.",
    "Common gap: Removable media is discouraged verbally, but USB ports remain open on laptops and servers with no encryption enforcement or tracking of field-maintenance drives."
  ],
  "12.4": [
    "Good practice: A complete, reconciled inventory covers all in-scope hardware, virtual machines, Linux/Windows hosts, Kubernetes clusters, cloud services, software, and open-source dependencies (via SBOMs/package lists) with named owners and end-of-life dates.",
    "Good practice: Automated discovery periodically reconciles the live network and clusters against the CMDB so shadow IT, decommissioned hosts, and end-of-life software are caught promptly.",
    "Common gap: Core hardware and commercial appliances are in a CMDB, while community Linux VMs, DIY Kubernetes nodes, cloud test accounts, and open-source libraries are tracked in outdated spreadsheets."
  ],
  "12.5": [
    "Good practice: Offboarding and transfer checklists ensure timely physical return of laptops, phones, keys, badges, and tokens—and verified remote wipe or deletion of organisational data on mobile/BYOD or virtual assets.",
    "Good practice: Signed return or wipe records are reconciled against the asset inventory before offboarding is marked complete.",
    "Common gap: HR collects laptops from permanent employees, while contractors, field gear, mobile phones, or cloud/virtual test machines retain company data after departure."
  ],
  "13.1": [
    "Good practice: Critical facilities and server rooms have redundant power (UPS and generators), climate/cooling control, and dual connectivity paths sized for expected outage durations.",
    "Good practice: Supporting utilities undergo scheduled preventive maintenance and load/failover testing, with test logs kept.",
    "Common gap: Primary data centres have UPS and generators, but secondary aggregation sites or local server closets have a single power feed or batteries that have never been load-tested."
  ],
  "13.2": [
    "Good practice: Physical sites are assessed for environmental risks (fire, flood, heat, humidity, physical damage) and equipped with appropriate detection/suppression (such as gas/clean-agent fire suppression and water-leak sensors).",
    "Good practice: Environmental controls are inspected and maintained on a schedule, and alarms route to 24/7 monitoring.",
    "Common gap: Core data centres have full environmental protection, while regional equipment rooms lack water-leak sensors, temperature alerts, or recent fire-suppression inspections."
  ],
  "13.3": [
    "Good practice: Physical perimeters and server/network rooms use individual badge or biometric access, logged entry/exit, CCTV where appropriate, escorted visitor sign-in, and locked cabinets for sensitive hardware.",
    "Good practice: Physical access lists are reviewed periodically and revoked immediately when someone leaves or changes roles.",
    "Common gap: Server rooms use shared door PINs or untracked physical keys, visitors are not escorted or logged, and former staff/contractors keep active building badges."
  ]
};

module.exports = { GUIDANCE };
