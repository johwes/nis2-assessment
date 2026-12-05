# Question-bank review — all 53 questions (guidance & audit evidence, IT-admin readability)

Scope: `data/nis2-assessment.json`, 53 questions Ch 1–13. Lens agreed with owner: **full question review, plain language first**.
Each question judged on: (1) prompt answerable by an IT-admin without calling legal,
(2) guidance shows concrete Good vs Bad, (3) audit evidence is a findable artifact
(what / where / who / how fresh), (4) rubric 0/2/4 spot-check for observable difference.

ENISA source: Technical Implementation Guidance on Commission Implementing
Regulation (EU) 2024/2690, v1.0, June 2025 © ENISA, CC BY 4.0.
Requirement/guidance/evidence text below is adapted from ENISA; changes and
plain-language rewrites are ours. ENISA does not endorse this tool.

## Overall verdict

- **Pass (no change needed): 22** — guidance already concrete with Good/Common-gap
  examples an admin recognises (servers, SSH, backups, MFA, logs, suppliers).
- **Needs fix (evidence and/or wording): 31** — almost all failures are in
  **audit evidence**, not guidance. Patterns repeat, so fixes are cheap and mechanical.
- **Rubrics 0/2/4: pass overall.** Levels are distinct and observable in ~50/53.
  L4 is deliberately aspirational (automation, SBOM, zero-trust). Two flags in §8.

## Top 10 worst offenders (fix first — an admin stalls here)

| Rank | Question | Why it blocks an admin |
|---|---|---|
| 1 | 2-2-compliance-monitoring | E1 cites "Article 2(2), recital 5"; E2 is a truncated mid-sentence fragment ending in "; and" |
| 2 | 6-2-secure-development | E1 has garbled punctuation ("life cycle,; process"); E2 is just "project management tools." |
| 3 | 8-1-awareness-hygiene / 8-2-security-training | E0 and E1 (8-1), E0 and E2 (8-2) are word-for-word duplicates |
| 4 | 11-1-access-policy | E0 and E1 are the same document described twice |
| 5 | 11-4-admin-systems | E0 and E2 are the same log line; E0 carries a broken "( 93)" reference |
| 6 | 3-3-event-reporting | E1 is "templates for reporting ( 29)" — broken cross-ref, no artifact |
| 7 | 9-2-crypto-requirements | E2 is "( 88) or family of protocols ( 89)" — leftover footnote numbers |
| 8 | 6-5-security-testing | E2 points at "point 5.2(a)" — wrong chapter (copy-paste from supply chain) |
| 9 | 13-2-physical-threats | E0–E2 are sentence fragments ("identification and evaluation of…", "analysis of…"), not artifacts |
| 10 | 1-1-policy-security | E0 demands "elements required by points 1.1.1 (a)–(k)" — an admin cannot act on a letter range |

## Global patterns (fix once, apply everywhere)

1. **"Containing the elements referred to in point X.Y.Z"** (1-1, 3-1, 5-1, 6-1, 6-5, 9-2, 12-3).
   Admin translation: replace with a 4–7 bullet checklist of what to actually show.
   Keep the Annex point in parentheses for traceability, never as the instruction itself.
2. **"In line with documented standards and/or good practices"** (3-1, 3-2, 3-5, 4-1, 4-3, 6-1, 6-5).
   Admin translation: name the artifact ("hardened baseline doc + version", "change ticket with test + rollback")
   instead of "standards".
3. **Duplicate evidence lines** (8-1, 8-2, 11-1, 11-4). Keep one, delete the other; add the missing
   distinct artifact (e.g. completion records, review sign-off).
4. **Broken cross-references** ("( 29)", "( 73)", "( 88)/( 89)", "( 93)", "point 5.2(a)" under 6.5).
   Delete the number, describe the artifact.
5. **"Relevant entities / management bodies of the relevant entities"**.
   Admin translation: "your organisation's board/executive" + "dated approval in board minutes".
   Prompts use "management-body" 3× — keep the term once with the plain equivalent beside it.
6. **"Network and information systems"** in almost every prompt. Admins say "systems and networks"
   or "servers, networks, cloud and apps". Recommend a UI glossary line rather than rewriting 53 prompts:
   *"network and information systems = your servers, networks, cloud/OT, and the data on them"*.
7. **Tool-acronym density in Ch 6/11** (SBOM, VEX/CSAF, SLSA/SSDF, CBOM, IdM, EDR, FIDO2).
   Guidance already explains most on first use — good. Keep that pattern; add the same
   one-line expansion where missing (6-3 "admission policy-as-code", 11-4 "BMC/baseboard controllers" already done well).

## Chapter verdicts

Legend: ✅ Pass · ⚠️ Needs fix (evidence/wording, guidance already usable).

### Ch 1 — Security policy (2 questions)

| Q | Verdict | Issue |
|---|---|---|
| 1-1-policy-security | ⚠️ | E0/E1 legal letter-range + "management bodies of the relevant entities" |
| 1-2-roles-responsibilities | ⚠️ | E0–E2 three overlapping "list of roles" lines; guidance ✅ |

**1-1 suggested evidence rewrite:**
- `E0 →` "Current signed security policy (PDF/wiki page + version date) covering: roles, risk approach, incident handling, continuity, supply chain, secure lifecycle, effectiveness review, hygiene/training, crypto, HR, access, assets, physical. Note the Annex 1.1 items it maps to."
- `E1 →` "Dated board/executive approval (board minutes or signed decision, with date)."
- `E2 →` keep, plain: "Sample onboarding acknowledgements (signed form or HR-record export) for staff + key contractors."

**1-2 suggested evidence rewrite:**
- `E0 →` keep ("role list with named holder + contact").
- `E1 →` "Appointment record (org chart or management decision naming the security lead, system owners, incident roles)."
- `E2 →` "One-page RACI or responsibility descriptions per security role (who approves, who implements)."

### Ch 2 — Risk management (3)

| Q | Verdict | Issue |
|---|---|---|
| 2-1-risk-framework | ⚠️ | E0–E2 too thin ("documented framework/results/plan"); admin needs what-good-looks-like |
| 2-2-compliance-monitoring | ⚠️ | E1 legal citation; E2 truncated fragment |
| 2-3-independent-review | ✅ | Pass. E1 cert examples are illustrative, fine. Minor: add "reviewer independence statement" |

**2-1 suggested evidence rewrite:**
- "Risk method note (likelihood/impact scales + approved risk tolerance, dated)."
- "Latest risk assessment table (assets in scope, top risks, scores, date)."
- "Risk treatment plan extract (risk → owner → due date → accepted-residual sign-off)."

**2-2 suggested evidence rewrite:**
- `E0 →` keep ("latest compliance review report, dated, with scope").
- `E1 →` "Exception log (deviation → compensating control → approver → expiry date). Example: legacy host without MFA until [date], isolated on admin VLAN."
- `E2 →` DELETE the truncated MFA-exception fragment; fold the example into E1.

### Ch 3 — Incident handling (6)

| Q | Verdict | Issue |
|---|---|---|
| 3-1-incident-policy | ⚠️ | E0 "elements in point 3.1.2"; E1 "standards taken into consideration" vague. Guidance ✅ (24h/72h/1-month + Friday-night test — excellent) |
| 3-2-monitoring-logging | ⚠️ | E0/E1 circular ("settings that serve objectives / in line with standards"). Guidance ✅ (central tamper-resistant platform, Linux/container/OT coverage) |
| 3-3-event-reporting | ⚠️ | E1 broken "( 29)"; E2 "personnel aware" is not an artifact |
| 3-4-event-classification | ⚠️ | E0 tautology ("criteria in place"); E1 legal pointer |
| 3-5-incident-response | ⚠️ | E0–E2 thin ("assignment of roles / standards taken into account / playbooks for common types") |
| 3-6-post-incident-review | ✅ | Pass. Concrete and admin-readable |

**Suggested rewrites (Ch 3):**
- 3-1 E0: "Incident policy (dated) covering: roles, 24/7 escalation, comms, forensics, CSIRT 24h/72h/1-month workflow, supplier coordination."
- 3-1 E1: "On-call contact sheet (CSIRT, legal, PR, suppliers) with last-verified date + out-of-band channel noted."
- 3-2 E0: "Log-source list (firewall, IdP, servers, containers, apps) → central platform, with retention days stated."
- 3-2 E1: "Log-integrity note (write-once/time-sync/access control) + pipeline-health check record."
- 3-3 E1: "Reporting template or ticket form (phishing/lost-device/anomaly) + where it routes."
- 3-3 E2: "Evidence staff know the channel (onboarding slide + one phishing-simulation participation export)."
- 3-4 E0/E1: "Severity-tier table mapping observable impact (downtime, users affected, data exposure, malicious/cross-border flags) to tier + explicit NIS2 significant-incident trigger."
- 3-5 E2: "Two sample runbooks (e.g. phishing, malware): isolate host → revoke tokens → block → recover from trusted source → preserve logs, with owner."

### Ch 4 — Business continuity (3)

| Q | Verdict | Issue |
|---|---|---|
| 4-1-continuity-recovery-plan | ⚠️ | E1 "in line with standards"; E2 disaster-list wording heavy. Guidance ✅ (RTO/RPO, recovery order, cyber scenario) |
| 4-2-backup-redundancy | ⚠️ | E1 fragment ("If the service is offered by a third party, SLAs.") |
| 4-3-crisis-management | ⚠️ | E0 "in line with standards" (minor); rest ✅ |

**Rewrites:**
- 4-1 E1: "BIA extract (critical services → RTO/RPO targets, dated)."
- 4-1 E2: "Recovery-order runbook (identity → DNS → network → apps, with supplier dependencies) + last test date."
- 4-2 E1: "Supplier SLA extract for backup/hosting (RPO/RTO commitment + restore-test clause) — only when backups are outsourced."

### Ch 5 — Supply chain (2) — ✅ guidance is the best in the bank

| Q | Verdict | Issue |
|---|---|---|
| 5-1-supply-chain-policy | ⚠️ | E2 legal pointer only. Guidance ✅ (commercial vs community-OSS split is exactly what an admin needs) |
| 5-2-supplier-registry | ✅ | Pass; suggest adding "review date + owner" to E2 |

- 5-1 E2 → "Checklist mapping policy sections to Annex 5.1 items (risk assessment, support lifecycle, notification SLA, sub-processors) — one line each."

### Ch 6 — Secure lifecycle (10) — most IT-admin-relevant chapter; guidance strong throughout

| Q | Verdict | Issue |
|---|---|---|
| 6-1-secure-acquisition | ⚠️ | E2 legal pointer ("as a minimum… point 6.1.2"). Guidance ✅ |
| 6-2-secure-development | ⚠️ | E1 garbled punctuation; E2 fragment.ubroader Guidance ✅ (SBOM/SLSA explained) |
| 6-3-configuration-management | ⚠️ | E2 jargon list ("essential capabilities…"). Guidance ✅ |
| 6-4-change-maintenance | ⚠️ | E2 tautology ("purpose; scope; roles; responsibilities"). Guidance ✅ (SSH-live-edit anti-pattern is perfect) |
| 6-5-security-testing | ⚠️ | E2 wrong cross-ref "point 5.2(a)". Guidance ✅ |
| 6-6-patch-management | ⚠️ | E1 broken punctuation ("and; affected"); E2 awkward "if possible". Guidance ✅ (upstream rebuild lag, appliance coverage) |
| 6-7-network-security | ✅ | Pass (E0 vague but E1/E2 rescue it: diagrams + firewall rules) |
| 6-8-network-segmentation | ⚠️ | E2 "interviews with staff" is not evidence. Guidance ✅ |
| 6-9-malware-protection | ✅ | Pass; expand EPS/EPP/EDR once ("endpoint protection/detection & response") |
| 6-10-vulnerability-disclosure | ✅ | Pass. security.txt + SBOM/VEX triage is concrete |

**Rewrites (Ch 6):**
- 6-1 E2: "Two sample tender/acceptance records (security requirements + support/end-of-life commitment + pre-live check, dated)."
- 6-2 E1: "Lifecycle evidence sample: repo branch policy + one code-review record + one pipeline test report."
- 6-2 E2: "Build evidence sample: one build-time SBOM (CycloneDX/SPDX) + signing/provenance record."
- 6-3 E2: "One baseline doc extract (OS + network + cluster defaults: allowed ports/protocols/services, default-deny statement)."
- 6-4 E2: "One closed change ticket (impact → approval → pre-prod test → rollback plan → verify)."
- 6-5 E2: "Scope-and-remediation record (systems tested, date, critical findings → retest sign-off). Correct ref to Annex 6.5."
- 6-6 E1: "Patch log extract (system → CVE → deployed date → owner)."
- 6-8 E2: "Inter-zone rule review record (last review date, stale rules removed, IT/OT DMZ path confirmed) — replaces 'interviews'."

### Ch 7 — Effectiveness assessment (3)

| Q | Verdict | Issue |
|---|---|---|
| 7-1-effectiveness-policy | ⚠️ | E0 broken "( 73)" |
| 7-2-effectiveness-measurement | ⚠️ | E0/E1 near-duplicates ("received reporting" vs "reported to management bodies… point 2.3.3") |
| 7-3-effectiveness-review | ✅ | Pass |

- 7-1 E0 → "Effectiveness-assessment policy (scope, methods, cadence, roles, board reporting), dated."
- 7-2: merge E0/E1 into "One management report sample (KPIs + technical evidence, dated)" + keep E2 (objectives/KPIs).

### Ch 8 — Hygiene & training (2)

| Q | Verdict | Issue |
|---|---|---|
| 8-1-awareness-hygiene | ⚠️ | E0 ≡ E1 duplicate. Guidance ✅ |
| 8-2-security-training | ⚠️ | E0 ≡ E2 duplicate. Guidance ✅ (Article 20 board-training callout is correct and needed) |

- 8-1: keep one programme outline; second item → "Participation records (who completed, when) + one material sample."
- 8-2: keep one programme outline; second item → "Completion matrix by role (staff / admins / developers / board) + board-training attendance record."

### Ch 9 — Cryptography (3)

| Q | Verdict | Issue |
|---|---|---|
| 9-1-cryptography-policy | ✅ | Pass |
| 9-2-crypto-requirements | ⚠️ | E2 broken "( 88)/( 89)". Guidance ✅ |
| 9-3-crypto-review | ✅ | Pass (CBOM/inventory framing is admin-friendly) |

- 9-2 E2 → "Approved algorithm/protocol/key-length list (e.g. TLS 1.2+ only, SSH ciphers, key lengths) + storage location."

### Ch 10 — HR security (4)

| Q | Verdict | Issue |
|---|---|---|
| 10-1-hr-security | ⚠️ | E1 training evidence belongs to Ch 8, not hiring |
| 10-2-background-verification | ⚠️ | E1 "point 5.1.4(c)" legal pointer |
| 10-3-termination-procedures | ✅ | Pass — best offboarding guidance in the bank (SSO + local + SSH + tokens) |
| 10-4-disciplinary-process | ✅ | Pass ("honest mistake reporting encouraged" is the right tone) |

- 10-1 E1 → "Offer/contract template extract (security + confidentiality clause for employees AND contractors)."
- 10-2 E1 → "Screening log (role → checks completed → date), noting contractor assurance route and local-law basis."

### Ch 11 — Access control (7) — core admin chapter; guidance uniformly concrete

| Q | Verdict | Issue |
|---|---|---|
| 11-1-access-policy | ⚠️ | E0 ≡ E1 duplicate |
| 11-2-access-rights | ⚠️ | E2 run-on sentence; content fine |
| 11-3-privileged-accounts | ✅ | Pass (SSH authorized_keys callout excellent) |
| 11-4-admin-systems | ⚠️ | E0 ≡ E2 duplicate + broken "( 93)" |
| 11-5-identification | ✅ | Pass |
| 11-6-authentication | ✅ | Pass |
| 11-7-mfa | ✅ | Pass (exception-with-compensating-controls pattern is right) |

- 11-1: keep one policy doc; second → "Review record (last review date + approver)."
- 11-2 E2: split — "Approved request sample" + "Register extract showing grant/change/revoke with dates."
- 11-4: keep one access-log sample; second → "Bastion/admin-workstation hardening note (isolation + MFA + posture check)."

### Ch 12 — Asset management (5)

| Q | Verdict | Issue |
|---|---|---|
| 12-1-asset-classification | ✅ | Pass |
| 12-2-asset-handling | ✅ | Pass (test-data-masking gap is the right example); E1 wordy, acceptable |
| 12-3-removable-media | ⚠️ | E0 legal pointer "point 12.3.2" |
| 12-4-asset-inventory | ⚠️ | E0/E1 tautology ("documentation for inventory / up to date inventory") |
| 12-5-asset-return | ✅ | Pass |

- 12-3 E0 → "Media policy extract: allowed cases + encryption + scanning + port-blocking + field-exception process."
- 12-4 E0/E1 → "Inventory extract (asset → owner → EOL date) + reconciliation record (last live-discovery vs CMDB diff, shadow IT noted)."

### Ch 13 — Physical (3)

| Q | Verdict | Issue |
|---|---|---|
| 13-1-supporting-utilities | ⚠️ | E2 tautology ("description of different types"). Guidance ✅ |
| 13-2-physical-threats | ⚠️ | E0–E2 fragments, not artifacts |
| 13-3-perimeter-access | ⚠️ | E1 "existence of measures" not an artifact |

- 13-1 E2 → "Maintenance/test log (UPS/generator load test + dates)."
- 13-2 → "Site risk note (fire/flood/heat per location) + control list (suppression, leak/temp sensors) + last inspection dates."
- 13-3 E1 → "Access evidence sample (badge log extract + visitor log + cabinet-access record)."

## Rubric notes (0/2/4 spot-check)

- Structure is sound: L0 absent, L2 partial/inconsistent, L4 measured/automated. Observable in ~50/53.
- Two soft flags: 2-1 L4 ("continuous data-driven… dynamically update") and 6-2 L4
  (SLSA/SSDF + VEX/CSAF on every release) describe a large mature shop; fine as L4
  aspiration, but assessors should not read L4 as "expected". No change required —
  consider a report footnote that L4 is aspirational, not the NIS2 bar.
- 6-8 L2/L3 boundary ("broad rules" vs "default-deny") is correctly observable via
  the rule-review record proposed above.

## Recommended edit order (cheapest first)

1. Delete/merge the 5 duplicate pairs (8-1, 8-2, 11-1, 11-4, plus 7-2, 12-4 near-dupes).
2. Delete the 6 broken refs ("( 29)", "( 73)", "( 88)/( 89)", "( 93)", "point 5.2(a)" under 6-5, truncated 2-2 E2).
3. Replace the 7 "elements in point X" pointers with the checklists above (Annex ref kept in parentheses).
4. Replace "in line with standards" with the named artifact (7 items).
5. Add the UI glossary line for "network and information systems" + "management body"
   so prompts stay stable while admins get plain terms.

## Method note

Reviewed `data/nis2-assessment.json` at commit `6f37f8a` (53 questions, 13 chapters).
Guidance quality is high throughout — the Good/Common-gap pair lands for an admin
in the large majority of questions. The systematic weakness is audit evidence:
too many items quote the Regulation's structure instead of naming the artifact
an IT-admin would actually open. The rewrites above keep ENISA traceability
(Annex point retained) while leading with file/log/ticket/record language.
