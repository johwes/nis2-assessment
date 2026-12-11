"use strict";

// NIS-017: Plain-English "Good practice", "Common gap", and "Why auditors care"
// guidance for all 53 ENISA sections (Reg. EU 2024/2690 Annex). Grounded in
// each section's ENISA requirements and real NIS2 supervisory audit failure
// modes so respondents can connect legal controls to operational reality.
//
// Vendor-neutral: must contain zero terms from config/neutrality-terms.json.

const GUIDANCE = {
  "1.1": [
    "Good practice: The board or executive management actively reviews and approves a written information security policy (with dated approval in board minutes), sets clear risk tolerance, and links the policy to supporting technical standards.",
    "Good practice: All employees and relevant external parties (contractors, key suppliers) acknowledge the policy at onboarding and after major updates, and the policy is reviewed at least once a year.",
    "Common gap: An IT manager writes a policy PDF that sits untouched on an intranet wiki with no board sign-off, no staff acknowledgement records, and no annual review.",
    "Why auditors care: Under NIS2 Article 20, the management body is personally accountable for approving and overseeing risk-management measures—an unapproved or rubber-stamped policy fails supervisory inspection immediately."
  ],
  "1.2": [
    "Good practice: Named individuals own security governance, risk management, incident response, and each critical system, with a clear reporting line to senior management and enough budget/authority to act.",
    "Good practice: Conflicting duties are separated (for example, the person who writes or deploys production changes cannot also self-approve them or delete their own audit logs).",
    "Common gap: Security is treated as an informal side-duty of overworked IT admins, with unclear ownership across network, Linux/cloud, and application teams and no segregation of duties.",
    "Why auditors care: Without clear accountability and segregation of duties, a single compromised or insider admin account can make unreviewed production changes and erase the audit trail."
  ],
  "2.1": [
    "Good practice: You use a repeatable risk methodology with defined likelihood/impact scales and management-approved risk tolerance, covering all critical IT, OT, cloud, and supplier assets.",
    "Good practice: Identified risks flow into a tracked risk treatment plan with named owners, target dates, and documented management sign-off for any accepted residual risk, updated at least annually and on major changes.",
    "Common gap: A one-off risk spreadsheet is built for an audit, never updated when new systems or threats appear, and high risks sit open for years with no owner or deadline.",
    "Why auditors care: Every technical measure under NIS2 Article 21 must be 'appropriate and proportionate' to your actual risks—a gap below target is not automatically an audit failure if management explicitly accepts or defers the residual risk with documented compensating controls, a named owner, sign-off, and a review trigger. What fails audits is silent, undocumented risk."
  ],
  "2.2": [
    "Good practice: Scheduled technical and procedural checks verify that systems actually follow your security policies and legal obligations, rather than assuming compliance once a policy is published.",
    "Good practice: Any temporary policy exception (such as a delayed patch on a legacy system) is formally logged with compensating controls, management approval, and an expiry date.",
    "Common gap: Compliance is checked only in a frantic scramble before an external audit, leaving configuration drift and undocumented exceptions invisible all year.",
    "Why auditors care: Supervisory authorities treat undocumented exceptions and silent configuration drift as proof that a written policy exists on paper only, not in operation."
  ],
  "2.3": [
    "Good practice: Qualified reviewers who are independent of the team operating the controls (internal audit or external specialists) periodically review both your security measures and your incident handling.",
    "Good practice: Review reports go straight to senior management, and every finding is tracked to verified closure with clear deadlines.",
    "Common gap: Teams only self-assess their own work, or external audit reports are filed away without tracking whether findings were actually fixed.",
    "Why auditors care: Teams operating a platform inevitably miss their own blind spots—independent review with tracked remediation proves management is validating reality rather than grading its own homework."
  ],
  "3.1": [
    "Good practice: A written, tested incident handling policy defines who declares an incident, 24/7 or on-call escalation paths, internal/external comms, forensic preservation, and NIS2 notification timelines (24h early warning, 72h notification, 1-month final report; trust services: notification also at 24h).",
    "Good practice: Key contacts (national CSIRT, legal, PR, critical suppliers, and open-source/upstream escalation channels) are kept current and reachable even if primary email or chat is down.",
    "Common gap: Teams rely on an IT outage playbook that only works during office hours, with no tested path to hit the 24-hour early-warning clock on a Friday night.",
    "Why auditors care: NIS2 Article 23's 24-hour early-warning clock starts the moment you become aware of a significant incident—if escalation fails on a weekend or when email is down, you miss a statutory deadline."
  ],
  "3.2": [
    "Good practice: Security logs from networks, firewalls, identity directories, Linux/Windows servers, containers, and critical apps stream to a central, time-synchronised, tamper-resistant log platform with defined retention.",
    "Good practice: Correlation rules and alerts are actively monitored (not just stored), with clear triage ownership and coverage of upstream/open-source component alerts.",
    "Common gap: Only corporate firewalls or office IT feed the SIEM while Linux servers, container clusters, or OT/edge systems log only to local disks that attackers can wipe.",
    "Why auditors care: Without centralised, tamper-resistant logs and authenticated NTP time sync across hosts and clusters, SIEM correlation breaks and you cannot reconstruct a credible forensic timeline within the 72-hour reporting window."
  ],
  "3.3": [
    "Good practice: Every employee, contractor, and supplier knows a simple, single channel to report suspicious activity (phishing, lost devices, anomalies) quickly and without fear of blame.",
    "Good practice: Automated alerts from security tools route reliably into the same triage queue with clear response expectations, including outside normal business hours.",
    "Common gap: Staff email random IT staff when something looks odd, and automated security alerts pile up in an unmonitored mailbox over weekends.",
    "Why auditors care: Delayed internal reporting silently burns hours of dwell time before containment starts and delays when your organisation recognises a reportable NIS2 incident."
  ],
  "3.4": [
    "Good practice: Written classification criteria map observable impact (outage duration, affected users, data exposure, cross-border or malicious indicators) to severity tiers and explicit NIS2 significant-incident triggers.",
    "Good practice: On-call analysts can apply the criteria consistently under pressure so legal and management know within hours whether a 24-hour early warning to the CSIRT is required (trust services: full notification also due at 24h), and whether parallel clocks—such as GDPR Article 33 (72 hours if personal data is exposed) or DORA for financial entities—also trigger from the same detection timestamp.",
    "Common gap: Severity is guessed subjectively in chat threads, causing hours of debate over whether an event is 'just an IT glitch' or a reportable NIS2 incident.",
    "Why auditors care: Ambiguous significance thresholds are a top supervisory finding—without pre-defined criteria, teams either under-report breaches or miss the 24-hour early-warning deadline while debating severity."
  ],
  "3.5": [
    "Good practice: Tested response playbooks cover containment (isolating hosts, revoking tokens, blocking traffic), eradication of root cause, clean recovery from trusted sources, and preserving forensic evidence.",
    "Good practice: Responders can execute containment repeatably across fleets (ideally via orchestration/automation) without relying on one engineer manually SSHing into dozens of hosts.",
    "Common gap: Containment depends on tribal knowledge and manual ad-hoc commands, risking re-infection during recovery or accidentally destroying forensic logs.",
    "Why auditors care: Slow manual containment lets ransomware or credential theft spread across fleets, while improvised recovery often destroys the forensic evidence needed for the 1-month final report."
  ],
  "3.6": [
    "Good practice: After every significant incident (or near-miss), a structured review documents the timeline, root cause, what worked, and what failed, producing tracked action items.",
    "Good practice: Lessons feed directly back into risk assessments, detection rules, patching, runbooks, and supplier/open-source maintainer notifications where relevant.",
    "Common gap: Once service is restored, teams move on to the next fire without fixing the underlying misconfiguration or updating runbooks.",
    "Why auditors care: Suffering a repeat breach from the same unfixed root cause is viewed by regulators as negligence—post-incident reviews also supply the mandatory root-cause analysis for the NIS2 1-month final report."
  ],
  "4.1": [
    "Good practice: Business continuity and disaster recovery plans are based on a Business Impact Analysis that sets realistic recovery time (RTO) and recovery point (RPO) targets for every critical service.",
    "Good practice: Plans specify step-by-step recovery order, dependencies (identity, DNS, network, suppliers), and named roles, and are tested and updated at least annually.",
    "Common gap: DR plans exist on paper for legacy data centres but omit modern cloud/container workloads, identity dependencies, or cyber-attack scenarios where primary systems cannot be trusted.",
    "Why auditors care: During a destructive cyber-attack, circular dependencies (such as needing an encrypted identity directory or DNS server to start recovery) turn a 4-hour paper RTO into a multi-week outage."
  ],
  "4.2": [
    "Good practice: Backups cover critical data, system configurations, and infrastructure-as-code, with off-site and offline/immutable copies isolated from production admin credentials so ransomware cannot encrypt them.",
    "Good practice: Restores are actually tested on a schedule against RTO/RPO targets (not just checking 'backup job succeeded' emails), and critical services have tested redundancy.",
    "Common gap: Nightly snapshots live on the same network or under the same admin credentials as production, and nobody has tested a full clean rebuild in over a year.",
    "Why auditors care: Ransomware operators target online backups first, and untested backups routinely fail on restore due to corruption or missing keys—auditors specifically demand dated restore-test logs, not backup-job emails."
  ],
  "4.3": [
    "Good practice: A named crisis team (executive, technical, legal, communications, HR) has clear decision authority, prepared stakeholder/regulator templates, and out-of-band communication channels.",
    "Good practice: The team runs periodic cyber-crisis tabletop exercises (such as a multi-day ransomware or major supplier outage) and updates the plan based on gaps found.",
    "Common gap: Crisis response is improvised during major disruptions, with executives unsure who approves ransom/shutdown decisions or how to communicate if corporate email is compromised.",
    "Why auditors care: When a major outage hits essential services, unclear executive authority or compromised primary comms channels paralyses shutdown, customer-notification, and regulator-reporting decisions."
  ],
  "5.1": [
    "Good practice (commercial suppliers): Before onboarding a critical vendor, you verify their security posture, map each critical system's direct supplier, known sub-contractors (4th parties), shared multi-tenant platforms (including AI tools processing organisational or customer data), and legal jurisdictions, put security and fast incident-notification SLAs in the contract (aligned with your 24h/72h NIS2 clock), require sub-processor and end-of-life notice, and review critical suppliers annually. If your organisation also delivers digital products or services to others, document your supplier-side security and transparency obligations. For commercial products with digital elements on the EU market, an EU Cyber Resilience Act (CRA) CE marking / Declaration of Conformity and declared support period (full application 11 December 2027) provide useful baseline due-diligence evidence—though they do not replace contractual incident SLAs, SaaS/operational checks, or your own risk review.",
    "Good practice (open-source & community software): Because non-commercial community projects are largely outside the EU CRA and carry no CE marking or SLA, you explicitly decide how each critical OSS stack (OS, container platform, libraries) is supported—either via commercial/steward-backed support with CVE SLAs and build provenance, or a documented risk assessment, SBOM tracking, active CVE monitoring, and a funded plan to patch or replace it.",
    "Common gap: Standard procurement contracts omit cyber-incident notification clauses, while engineering teams adopt community-supported Linux, DIY container clusters, and upstream libraries with no risk review, no SBOM, and no owner when a critical CVE lands.",
    "Why auditors care: A breach at a key supplier or in an unmaintained open-source dependency can take down your essential service—without contractual notification clauses or an OSS support plan, you inherit fourth-party risk blindly."
  ],
  "5.2": [
    "Good practice: A single, maintained registry lists every direct ICT supplier and service provider, what products/services they supply, their criticality to your operations, and named 24/7 security/incident contacts.",
    "Good practice: The registry is reviewed periodically and updated when contracts start, change, or end, so during an incident you know immediately which vendors to contact.",
    "Common gap: Supplier information is scattered across finance invoices and procurement emails, with no security contact points and no map showing which critical systems depend on which vendor.",
    "Why auditors care: When a major vendor or cloud provider discloses a breach, an incomplete supplier directory means you cannot tell within hours which of your critical services are exposed or who to escalate to."
  ],
  "6.1": [
    "Good practice: Security requirements (hardening, encryption, authentication, logging, vulnerability handling) are mandatory evaluation criteria before buying commercial ICT products or adopting open-source components.",
    "Good practice: Before go-live, you verify clear end-of-life/support commitments (including an EU CRA Declaration of Conformity and stated support period where applicable for commercial digital products), run a documented security acceptance check, and—for community open-source components that carry no CE marking—verify active maintenance, SBOM availability, and build provenance.",
    "Common gap: Business units buy SaaS/COTS tools or engineers pull in community OS images and upstream packages on speed alone, discovering missing SSO, short support lifecycles, or unpatched CVEs only after production launch.",
    "Why auditors care: Buying or adopting insecure software locks your organisation into years of compensating controls, missing MFA/logging, or sudden end-of-life exposure that is far harder to fix after go-live."
  ],
  "6.2": [
    "Good practice: In-house and customised software follows a secure development lifecycle with threat modelling, peer/security code reviews (holding AI-generated code and configuration to the same review and testing bar as human-written code), separated dev/test/prod environments, and automated static/dynamic testing.",
    "Good practice: Third-party open-source dependencies and base container images are vetted before use, with build-time SBOMs (CycloneDX/SPDX), VEX/CSAF triage, and cryptographically signed builds/provenance (aligned with SLSA/SSDF). Note: NIS2 is outcome-based and does not mandate SLSA or VEX by name—if a team relies on lighter controls (such as an internal proxy, version pinning, and TLS), record the residual origin/integrity gap as an owned, time-bound Annex 2.1 risk acceptance.",
    "Common gap: Developers pull floating upstream libraries and unverified community container images into local or ad-hoc builds with no SBOM, no artifact signing, and no way to know which apps contain a newly disclosed CVE.",
    "Why auditors care: Compromised build pipelines and poisoned transitive libraries bypass perimeter security completely—without SBOMs and build provenance, you cannot prove what code is running in production or whether it was tampered with."
  ],
  "6.3": [
    "Good practice: Hardened baseline configurations (aligned with recognised benchmarks) are documented and enforced across all operating systems, network devices, cloud accounts, and container/Kubernetes clusters.",
    "Good practice: Changes to baselines are version-controlled and recorded, and automated checks (or GitOps/configuration-as-code) detect and remediate configuration drift.",
    "Common gap: Servers and DIY Kubernetes clusters are set up manually with default settings or one-off scripts, drifting apart over time with no baseline record or drift visibility.",
    "Why auditors care: Default credentials, open management ports, and silent configuration drift are among the easiest initial-access paths for attackers—baselines without drift detection erode within weeks."
  ],
  "6.4": [
    "Good practice: Every production change, repair, or maintenance activity follows a documented workflow—either formal change tickets or enforced pull-request reviews (e.g. branch protection with peer approval), automated CI/CD gates, and declarative GitOps history—with impact assessment, independent approval, pre-production testing, a tested rollback or safe roll-forward/fallback plan, and post-change verification.",
    "Good practice: Emergency hotfixes are logged and reviewed retrospectively, and repeatable automation/CI-CD pipelines replace error-prone manual production edits.",
    "Common gap: Traditional IT infrastructure goes through formal change tickets, while Linux hosts, IaC repositories, and container clusters are edited live via manual SSH or unreviewed pushes with no automated tests, recovery path, or audit trail.",
    "Why auditors care: Untested manual production edits cause avoidable essential-service outages and make it impossible for incident responders to tell an authorised maintenance change apart from an attacker's tampering."
  ],
  "6.5": [
    "Good practice: Risk-based security testing combines scheduled vulnerability scanning across networks, hosts, containers, and dependencies with periodic independent penetration testing of critical and external-facing systems.",
    "Good practice: Test scope, methods, and results are documented clearly, and high/critical findings are tracked to verified remediation and re-testing.",
    "Common gap: Only an annual external pen-test runs on the public website while internal infrastructure, APIs, container images, and major releases go untested.",
    "Why auditors care: Automated scanners miss chained business-logic and privilege-escalation flaws, while unverified findings mean known exploitable holes stay open until an attacker finds them first."
  ],
  "6.6": [
    "Good practice: A formal patch process linked to your asset inventory prioritises CVEs by severity and exposure, sets clear deployment SLAs across OS, containers, appliances, and open-source libraries, tests patches before rollout, and logs every deployment.",
    "Good practice: Unsupported or end-of-life hardware and software are tracked and removed on a risk-based schedule (or isolated with documented compensating controls until replaced). Where patches or upstream dependencies lack cryptographic signature/provenance verification (Annex 6.6.1(c)), either adopt verified sources or formally document the residual integrity risk, compensating controls, owner, and review trigger in your Annex 2.1 treatment plan.",
    "Common gap: Office laptops get monthly updates, while community-supported Linux fleets (delayed by upstream rebuild lag), container base images, network appliances, and legacy servers sit unpatched for months.",
    "Why auditors care: Known, unpatched vulnerabilities in internet-facing appliances, OS fleets, and application libraries remain a leading cause of ransomware breaches—and regulators treat end-of-life systems without isolation as an indefensible risk."
  ],
  "6.7": [
    "Good practice: Network architecture enforces least-privilege filtering and strong encryption in transit across perimeter firewalls, east-west internal/API traffic, hybrid-cloud/edge links, and OT/remote connections.",
    "Good practice: Firewall and routing rules are documented, justified by business need, reviewed periodically to remove stale rules, and paired with active traffic monitoring.",
    "Common gap: Perimeter firewalls and public HTTPS are solid, while internal east-west traffic, hybrid-cloud links, or legacy/OT protocols run unencrypted and overly permissive firewall rules accumulate for years.",
    "Why auditors care: Unencrypted internal traffic and stale 'any-any' firewall rules let an attacker who breaches a single host sniff credentials and pivot freely across networks."
  ],
  "6.8": [
    "Good practice: Critical production systems, OT/industrial zones, administration planes, corporate IT, and guest networks are separated into distinct zones with default-deny, least-privilege inter-zone rules.",
    "Good practice: Container and cloud workloads enforce network policies to prevent lateral movement, and IT-to-OT boundaries route only through dedicated, monitored DMZ/proxy points.",
    "Common gap: Once an attacker lands on a corporate laptop or one compromised container pod, flat internal routing lets them reach databases, management interfaces, or OT systems directly.",
    "Why auditors care: Without zone isolation and workload network policies, a single phished laptop or compromised container escalates rapidly into a full-estate ransomware or OT safety incident."
  ],
  "6.9": [
    "Good practice: Managed, up-to-date anti-malware and runtime threat detection protect workstations, email/web gateways, Linux/Windows servers, and container runtimes with centralised alerting.",
    "Good practice: Execution controls (such as application allow-listing, integrity checks, and signed-only container image admission) block unauthorised binaries and unverified upstream images from running.",
    "Common gap: Endpoint antivirus covers corporate laptops, while Linux servers and container clusters have no runtime detection and freely pull unsigned images from public registries.",
    "Why auditors care: Attackers increasingly deploy Linux ransomware, cryptominers, and poisoned container images specifically because servers and clusters often lack runtime detection and signed-artifact enforcement."
  ],
  "6.10": [
    "Good practice: A public vulnerability-reporting channel (such as security.txt) and internal advisory intake funnel commercial vendor advisories (CSAF/VEX), national CSIRT alerts (e.g. national CERT), and upstream open-source CVEs into structured severity triage (CVSS/EPSS + SBOM/VEX context).",
    "Good practice: Remediation is tracked to SLA closure, and confirmed vulnerabilities in third-party or open-source software are coordinated responsibly with suppliers, maintainers, or national CSIRTs.",
    "Common gap: Security advisories land in individual engineers' inboxes with no central intake, no public disclosure contact, and no systematic tracking of upstream open-source CVEs.",
    "Why auditors care: Without a clear disclosure channel and structured CVE triage, external researchers cannot warn you about exposed flaws and critical upstream advisories get lost in inboxes until exploited."
  ],
  "7.1": [
    "Good practice: A management-approved policy defines how you verify that your cybersecurity controls actually work—specifying scope, assessment methods (audits, tests, metrics, exercises), cadence, roles, and board reporting.",
    "Good practice: The policy ensures effectiveness assessments cover technical, operational, and supplier controls rather than only paperwork reviews.",
    "Common gap: Effectiveness is assumed because no breach has been noticed yet, with no written policy defining how or how often security controls must be proved effective.",
    "Why auditors care: NIS2 Article 21(2)(f) explicitly mandates policies and procedures to assess control effectiveness—having controls deployed without a method to prove they work fails supervisory scrutiny."
  ],
  "7.2": [
    "Good practice: Concrete KPIs and repeatable technical checks measure real control performance (for example patch SLA compliance, MFA coverage, backup restore success, baseline drift, and mean time to detect/contain) and report trends to management.",
    "Good practice: Evidence comes from live system telemetry and test results rather than manual pre-audit screenshots or self-reported checklists.",
    "Common gap: Management only sees high-level 'green' status slides or training percentages, hiding unpatched server fleets, failing backups, or unmonitored clusters.",
    "Why auditors care: Vanity metrics give executives false confidence while critical technical controls silently degrade—measurable operational KPIs prove to regulators that leadership actually sees real security posture."
  ],
  "7.3": [
    "Good practice: Your effectiveness-assessment policy, KPIs, and testing methods are reviewed at planned intervals—and promptly after major incidents, architecture shifts, or regulatory updates—with review records kept.",
    "Good practice: Metrics that no longer reflect real risk are retired and replaced with stronger technical indicators.",
    "Common gap: The same stale checklist is reused year after year even after migrating to cloud/containers or experiencing an incident that exposed blind spots.",
    "Why auditors care: Assessment methods that never adapt after cloud migrations or real incidents keep measuring yesterday's architecture while new attack surfaces go unverified."
  ],
  "8.1": [
    "Good practice: All personnel (including contractors and leadership) receive practical cyber hygiene guidance at onboarding and regularly thereafter—covering phishing, safe remote work, password/MFA hygiene, device locking, risks of pasting sensitive data into public or unsanctioned AI tools (Shadow AI), and how to report incidents.",
    "Good practice: Awareness is reinforced through multiple channels and realistic exercises (such as phishing simulations), with participation tracked.",
    "Common gap: Awareness consists of a single generic slide deck sent once a year by email, with no verification of who read it and no practical guidance on reporting suspicious events.",
    "Why auditors care: Phishing, credential reuse, and mishandled devices remain the primary initial-access vectors—untracked slide decks provide no evidence that staff can recognise or report an attack."
  ],
  "8.2": [
    "Good practice: Management bodies (board/executives) complete and document mandatory cybersecurity risk-management training (NIS2 Article 20), enabling them to challenge and oversee security investments.",
    "Good practice: Technical teams (system admins, developers, Kubernetes/cloud operators, incident responders) receive periodic role-based training (secure coding, hardening, incident drills) with completion records kept.",
    "Common gap: Only general employee awareness exists; board members have no documented risk training, and developers or Linux/cloud admins learn security purely by trial and error.",
    "Why auditors care: NIS2 Article 20(2) makes management-body cybersecurity training a direct legal obligation—missing board training records is one of the easiest compliance failures for a supervisor to cite."
  ],
  "9.1": [
    "Good practice: An approved cryptography policy clearly states where encryption and digital signatures are mandatory—covering data in transit (external and internal), sensitive data at rest, backups, and code/artifact signing.",
    "Good practice: Policy rules map directly to your asset classification and risk assessment so engineers know exactly what must be encrypted without guessing.",
    "Common gap: Encryption is applied opportunistically (HTTPS on public sites and laptop disk encryption) with no policy for internal service-to-service traffic, backups, or artifact signing.",
    "Why auditors care: Without a risk-based cryptography policy, sensitive data in backups, internal APIs, or inter-site links ends up stored or transmitted in cleartext where it can be stolen silently."
  ],
  "9.2": [
    "Good practice: Written standards define approved algorithms, protocols, and minimum key lengths (disabling weak TLS/SSH ciphers), backed by formal key management covering generation, secure storage (HSM/vault), rotation, backup, and revocation.",
    "Good practice: System-wide crypto policies and automated certificate lifecycle management prevent weak ciphers and surprise certificate-expiry outages.",
    "Common gap: Servers and internal apps run inconsistent cipher suites and long-lived self-signed certificates managed in spreadsheets, with private keys copied manually across hosts.",
    "Why auditors care: Weak ciphers allow downgrade attacks, leaked private keys invalidate encryption completely, and unmanaged certificate expiries routinely trigger avoidable outages of essential services."
  ],
  "9.3": [
    "Good practice: You periodically review your cryptographic policy, algorithms, and live implementations against current standards and state-of-the-art guidance, maintaining a migration roadmap for deprecated protocols and post-quantum readiness.",
    "Good practice: You keep a cryptographic inventory so you know where legacy ciphers, certificates, or keys are still in use before they break or become insecure.",
    "Common gap: Weak protocols (like old TLS versions or SHA-1/legacy SSH algorithms) are only discovered when a browser blocks a site or an external pen-tester flags them.",
    "Why auditors care: Cryptographic algorithms age out over time—without periodic state-of-the-art reviews and migration planning, deprecated ciphers linger in production and long-lived sensitive data faces 'harvest now, decrypt later' exposure."
  ],
  "10.1": [
    "Good practice: Security responsibilities are built into the entire employment lifecycle—communicated during recruitment, written into employee and contractor agreements (including confidentiality), and reinforced throughout employment.",
    "Good practice: HR, legal, and security coordinate so contractors and temporary staff face the same baseline security obligations as permanent employees.",
    "Common gap: Standard HR contracts cover basic NDA terms for permanent staff, while contractors, agency staff, and third-party admins onboard with no documented security obligations.",
    "Why auditors care: Without written security duties in employment and contractor agreements, staff and third-party admins are not legally bound to your rules and accountability breaks down during insider incidents."
  ],
  "10.2": [
    "Good practice: Proportionate background and qualification checks (aligned with local employment law) are completed before granting access, with stricter verification for privileged admins, security staff, and roles handling sensitive data.",
    "Good practice: Verification applies to both employees and contractors (directly or via contractual assurance from staffing agencies), with completion dates recorded.",
    "Common gap: Checks are done inconsistently or skipped entirely for contractors and urgent technical hires who immediately receive privileged production access.",
    "Why auditors care: Granting root, cloud-admin, or sensitive-data access to unvetted hires or contractors exposes critical systems to insider fraud and social-engineered infiltration before trust is established."
  ],
  "10.3": [
    "Good practice: HR immediately triggers a tracked offboarding or role-change workflow that revokes or adjusts physical badges and logical access across corporate SSO, VPN, local Linux/OS accounts, SSH keys, cloud/cluster roles, and third-party tools.",
    "Good practice: Access revocation is verified against active account inventories (not just assumed complete when a ticket is closed), and post-employment confidentiality obligations are reaffirmed.",
    "Common gap: Corporate email is disabled on a leaver's last day, while their local Linux accounts, static SSH keys, cloud API tokens, or SaaS logins remain active for months.",
    "Why auditors care: Orphaned accounts and lingering SSH keys belonging to former employees or contractors are a classic audit finding and a direct path for unauthorised post-departure access or sabotage."
  ],
  "10.4": [
    "Good practice: A clear, communicated disciplinary process (aligned with labour law) addresses intentional or repeated security policy breaches fairly and consistently, with security and HR involved and records kept.",
    "Good practice: Staff understand both the consequences of deliberate policy violations and that honest mistake reporting (such as clicking a phishing link) is encouraged rather than punished.",
    "Common gap: Security policy breaches are handled informally and inconsistently by line managers with no documented procedure or HR/security coordination.",
    "Why auditors care: A security policy with no consistent enforcement mechanism is toothless, while punitive handling of honest mistakes drives staff to hide phishing clicks and delays incident detection."
  ],
  "11.1": [
    "Good practice: A management-approved access control policy enforces least privilege, need-to-know, and segregation of duties across all logical and physical systems (corporate IT, servers, cloud, containers, OT, and third parties).",
    "Good practice: The policy sets clear rules for account types, approval authority, session timeouts, and periodic access reviews, and is reviewed periodically.",
    "Common gap: Access rules exist on paper for office IT, while engineering, cloud, and legacy infrastructure grant broad default access ('everyone in ops gets admin').",
    "Why auditors care: Overly broad default permissions turn any single compromised user account into an immediate blast-radius event across production infrastructure and sensitive data."
  ],
  "11.2": [
    "Good practice: Formal workflows require owner approval before provisioning access, prompt modification when roles change, immediate removal on exit, and scheduled access-rights recertifications across human and non-human/service accounts.",
    "Good practice: Access reviews produce auditable sign-off records and actually remove stale or over-privileged permissions (including on Linux hosts, clusters, and COTS apps).",
    "Common gap: Access is granted via chat messages and never reviewed when people change teams, causing steady privilege creep and orphaned service accounts.",
    "Why auditors care: Unreviewed privilege creep and forgotten service accounts silently expand the attack surface—auditors routinely sample recent movers and leavers to verify that stale permissions were actually removed."
  ],
  "11.3": [
    "Good practice: Privileged accounts (root, sudo, domain/cloud/Kubernetes admin) are separated from daily user accounts, restricted to authorised staff, vaulted with rotation or just-in-time elevation, and fully session-logged.",
    "Good practice: Static SSH keys (authorized_keys) are eliminated or centrally governed with expiration/certificates, and privileged access is reviewed regularly.",
    "Common gap: Admins share root passwords, copy permanent SSH keys across Linux fleets, or hold permanent cluster-admin / domain-admin rights from their everyday accounts with no session audit.",
    "Why auditors care: Shared root credentials and unmanaged SSH keys destroy individual accountability and let attackers who compromise one admin laptop take over the entire fleet with zero attribution."
  ],
  "11.4": [
    "Good practice: Administration systems—including Kubernetes/cloud control planes, hypervisors, CI/CD runners, and out-of-band management (BMC/baseboard controllers)—are isolated on dedicated management networks and hardened.",
    "Good practice: Admins reach management interfaces only through audited bastion/jump hosts, identity-aware access proxies (ZTNA), or dedicated, hardened administration workstations (never directly from general internet-browsing laptops).",
    "Common gap: A jump box protects core routers, while cloud consoles, Kubernetes APIs, hypervisors, and Linux servers are administered directly from everyday corporate laptops.",
    "Why auditors care: Exposed hypervisor, BMC, or Kubernetes control-plane interfaces let attackers bypass guest OS controls completely and wipe entire clusters or virtual estates from a single compromised laptop."
  ],
  "11.5": [
    "Good practice: Every human user and non-human workload (service accounts, API keys, CI/CD tokens) has a unique identity—shared generic logins are prohibited (or strictly break-glass, vaulted, and logged).",
    "Good practice: You maintain a complete inventory of active corporate, local OS, vendor, and service accounts with a named owner for every non-human identity.",
    "Common gap: Staff have unique corporate logins, but local server accounts, vendor support logins, and dozens of unowned service/API accounts accumulate with no central inventory.",
    "Why auditors care: Shared logins and unowned service accounts make forensic attribution impossible—during an incident you cannot prove who ran a command or safely revoke a compromised token without knowing what breaks."
  ],
  "11.6": [
    "Good practice: Strong authentication rules (password/passphrase length and breached-password screening or passwordless/FIDO2 auth, brute-force lockout/throttling, secure hashed storage, and secret vaulting) apply consistently across corporate portals, servers, SSH keys, and APIs.",
    "Good practice: Automated secret scanning prevents hardcoded passwords and API tokens in source code, config files, and CI/CD pipelines, and credentials rotate on a defined lifecycle.",
    "Common gap: Corporate SSO has strong password rules, while internal tools, Linux hosts, and CI/CD pipelines rely on static passwords, unrotated SSH keys, or secrets committed to repositories.",
    "Why auditors care: Hardcoded secrets in repositories and weak local server passwords bypass your corporate identity provider entirely and are routinely harvested automatically by attackers."
  ],
  "11.7": [
    "Good practice: Strong multi-factor authentication (ideally phishing-resistant such as FIDO2/WebAuthn or smartcards) is mandatory for all privileged accounts, remote access, and critical systems—including direct server SSH, cluster/cloud APIs, internal admin consoles, and third-party remote access.",
    "Good practice: Account recovery and MFA reset flows are tightly verified so social engineering cannot bypass MFA, and any rare technical exception is documented with compensating controls.",
    "Common gap: MFA protects corporate email and VPN, but admins can still SSH directly into Linux servers, hit Kubernetes/cloud APIs, or log into internal admin panels with a password or static key alone.",
    "Why auditors care: Single-factor admin paths and weak helpdesk MFA-reset flows are the fastest route to full domain or cluster takeover—inconsistent MFA enforcement is one of the most frequent NIS2 audit findings."
  ],
  "12.1": [
    "Good practice: A clear classification scheme (such as public, internal, confidential, restricted) defines sensitivity and criticality levels, assigns an owner to every asset, and maps each level to required protection controls.",
    "Good practice: Classification is applied consistently across information, databases, servers, applications, and repositories—and updated when an asset's sensitivity changes.",
    "Common gap: A classification table exists in a policy document, but actual systems, file shares, databases, and repositories are unlabelled and lack named owners.",
    "Why auditors care: Without knowing which systems and datasets are business-critical or restricted, teams either under-protect crown-jewel assets or waste scarce security effort treating every test box equally."
  ],
  "12.2": [
    "Good practice: Practical handling rules tell staff how to store, label, share, back up, and securely wipe or destroy assets based on their classification (both digital and physical media).",
    "Good practice: Sensitive production data is not copied unprotected into developer test environments or personal cloud drives, and secure disposal/sanitisation is logged.",
    "Common gap: Customer or subscriber data is strictly guarded in production, but engineers export unmasked dumps to test servers or transfer files via ad-hoc unencrypted channels.",
    "Why auditors care: Unmasked production dumps in loosely secured dev/test environments and unlogged disk disposal cause silent data breaches outside your primary production monitoring."
  ],
  "12.3": [
    "Good practice: A documented policy restricts removable media (USB drives, external disks) to authorised business cases, requiring hardware/software encryption, malware scanning before use, and technical port blocking where feasible.",
    "Good practice: Exceptions (such as field engineers maintaining remote sites or air-gapped equipment) are formally approved, logged, and use managed encrypted media.",
    "Common gap: Removable media is discouraged verbally, but USB ports remain open on laptops and servers with no encryption enforcement or tracking of field-maintenance drives.",
    "Why auditors care: Uncontrolled USB drives bridge air-gapped or segmented OT/edge environments directly to malware and allow rapid, unlogged exfiltration of sensitive data."
  ],
  "12.4": [
    "Good practice: A complete, reconciled inventory covers all in-scope hardware, virtual machines, Linux/Windows hosts, Kubernetes clusters, cloud services, software, and open-source dependencies (via SBOMs/package lists) with named owners and end-of-life dates.",
    "Good practice: Automated discovery periodically reconciles the live network and clusters against the CMDB so shadow IT, decommissioned hosts, and end-of-life software are caught promptly.",
    "Common gap: Core hardware and commercial appliances are in a CMDB, while community Linux VMs, DIY Kubernetes nodes, cloud test accounts, and open-source libraries are tracked in outdated spreadsheets.",
    "Why auditors care: You cannot patch, monitor, or recover assets you do not know exist—when a critical zero-day CVE drops, an incomplete inventory leaves unpatched shadow systems exposed."
  ],
  "12.5": [
    "Good practice: Offboarding and transfer checklists ensure timely physical return of laptops, phones, keys, badges, and tokens—and verified remote wipe or deletion of organisational data on mobile/BYOD or virtual assets.",
    "Good practice: Signed return or wipe records are reconciled against the asset inventory before offboarding is marked complete.",
    "Common gap: HR collects laptops from permanent employees, while contractors, field gear, mobile phones, or cloud/virtual test machines retain company data after departure.",
    "Why auditors care: Unreturned laptops, tokens, and unwiped mobile or contractor devices leave cached credentials, VPN configs, and confidential data outside your physical and logical control."
  ],
  "13.1": [
    "Good practice: Critical facilities and server rooms have redundant power (UPS and generators), climate/cooling control, and dual connectivity paths sized for expected outage durations.",
    "Good practice: Supporting utilities undergo scheduled preventive maintenance and load/failover testing, with test logs kept.",
    "Common gap: Primary data centres have UPS and generators, but secondary aggregation sites or local server closets have a single power feed or batteries that have never been load-tested.",
    "Why auditors care: A single untested UPS battery failure or cooling outage at a key site can take down essential services just as completely as a cyber-attack—and often corrupts storage during hard shutdowns."
  ],
  "13.2": [
    "Good practice: Physical sites are assessed for environmental risks (fire, flood, heat, humidity, physical damage) and equipped with appropriate detection/suppression (such as gas/clean-agent fire suppression and water-leak sensors).",
    "Good practice: Environmental controls are inspected and maintained on a schedule, and alarms route to 24/7 monitoring.",
    "Common gap: Core data centres have full environmental protection, while regional equipment rooms lack water-leak sensors, temperature alerts, or recent fire-suppression inspections.",
    "Why auditors care: Unmonitored water leaks, overheating racks, or expired fire-suppression systems destroy critical infrastructure hardware before operations teams even know an environmental incident has started."
  ],
  "13.3": [
    "Good practice: Physical perimeters and server/network rooms use individual badge or biometric access, logged entry/exit, CCTV where appropriate, escorted visitor sign-in, and locked cabinets for sensitive hardware.",
    "Good practice: Physical access lists are reviewed periodically and revoked immediately when someone leaves or changes roles.",
    "Common gap: Server rooms use shared door PINs or untracked physical keys, visitors are not escorted or logged, and former staff/contractors keep active building badges.",
    "Why auditors care: Unlogged physical access to server racks or network closets lets an intruder bypass logical security controls via direct console access, hardware implants, or stolen drives."
  ]
};

module.exports = { GUIDANCE };
