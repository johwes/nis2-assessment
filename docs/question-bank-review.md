# Question-bank review — all 53 questions (guidance & audit evidence, IT-admin readability)

Scope: `data/nis2-assessment.json`, 53 questions Ch 1–13. Lens agreed with owner: **full question review, plain language first**.
Each question judged on: (1) prompt answerable by an IT-admin without calling legal,
(2) guidance shows concrete Good vs Bad, (3) audit evidence is a findable artifact
(what / where / who / how fresh), (4) rubric 0/2/4 spot-check for observable difference.

ENISA source: Technical Implementation Guidance on Commission Implementing
Regulation (EU) 2024/2690, v1.0, June 2025 © ENISA, CC BY 4.0.
Requirement/guidance/evidence text below is adapted from ENISA; changes and
plain-language rewrites are ours. ENISA does not endorse this tool.

## Re-review (2026-12-05): all prior findings closed

Re-reviewed at commit `d7f9485` against the previous pass (`6f37f8a`, reported in this
file as 22 pass / 31 needs-fix). Change since last review is narrow and exactly on
target: **288 changed lines, all inside `auditEvidence`**, plus a one-line UI glossary
in `index.html` and a new `content-src/evidence.js` generator with matching test rules.
Prompts, rubrics and guidance are unchanged (they were already passing).

- **New verdict: 53/53 pass.** Every one of the 31 evidence findings below is fixed:
  no duplicates, no broken `( 29)`-style refs, no "elements referred to in point X"
  pointers, no "in line with standards" fillers, no truncated fragments.
- Automated check on the current bank: 2–5 evidence items per question, no duplicate
  lines per question, no `/\(\s*\d+\s*\)/` footnote leftovers, no garbled `,;` punctuation,
  no opaque legal pointers, every question has Good-practice + Common-gap guidance.
- `npm test` + `npm run lint` rules now enforce this: evidence must be ≥25 chars,
  start uppercase, and the test fails on footnote numbers, garbled punctuation, and
  "elements referred to in point" phrasing.

### Prior top-10 — verified fixed

| Rank | Question | Before | Now |
|---|---|---|---|
| 1 | 2-2-compliance-monitoring | E1 legal cite Art 2(2)/recital 5; E2 truncated mid-sentence | ✅ Compliance review report + exception log with approver/expiry + technical compliance output. No legal cites, no fragment |
| 2 | 6-2-secure-development | E1 garbled punctuation; E2 "project management tools." | ✅ SSDLC rules + code-review/CI sample + SBOM + signing/provenance sample |
| 3 | 8-1 / 8-2 | E0≡E1 / E0≡E2 duplicates | ✅ Programme outline + participation/completion records; 8-2 adds verifiable Art-20 board-training attendance |
| 4 | 11-1-access-policy | E0≡E1 duplicate | ✅ Approved policy + review record with date/approver |
| 5 | 11-4-admin-systems | E0≡E2 duplicate + "( 93)" | ✅ Hardening/isolation summary + admin access-log sample from bastions only |
| 6 | 3-3-event-reporting | E1 "( 29)" broken ref | ✅ Procedure + reporting template + onboarding/sim participation export |
| 7 | 9-2-crypto-requirements | E2 "( 88)/( 89)" footnotes | ✅ Approved algorithm list + key/certificate lifecycle + inventory/renewal log |
| 8 | 6-5-security-testing | E2 wrong "point 5.2(a)" | ✅ Correct Annex 6.5: schedule + scan/pentest reports + remediation/retest tracker |
| 9 | 13-2-physical-threats | E0–E2 fragments | ✅ Site risk assessment + control list with inspection dates |
| 10 | 1-1-policy-security | "points 1.1.1 (a)–(k)" letter range | ✅ Signed policy covering named areas (Annex 1.1) + dated approval + acknowledgement sample |

### External reference check (websearch 2026-12-05)

- **ENISA guidance v1.0 (June 2025)** confirmed real: "Technical implementation guidance on
  Commission Implementing Regulation (EU) 2024/2690", published 26 Jun 2025, 13 requirement
  areas, 8 in-scope entity types, ENISA + NIS Cooperation Group + Commission, open consultation.
  Our bank's 13 chapters and 8-entity applicability text match.
- **Implementing Regulation (EU) 2024/2690 of 17 Oct 2024** confirmed: technical/methodological
  requirements for Art 21(2) of Directive (EU) 2022/2555, Annex + Art 2. Bank's "Reg. EU 2024/2690"
  framing is correct.
- **24h / 72h / 1-month chain (Art 23(4))** confirmed: early warning ≤24h, incident notification
  ≤72h, intermediate on request, final report ≤1 month after notification, progress report if still
  ongoing — all running from "becoming aware". Trust-service derogation: notification at 24h (not
  72h) where trust services are affected. Bank shorthand "24h/72h/1-month" is accurate for the
  general case; residual nit below suggests one trust-service footnote.
- **Art 20 management-body training** confirmed: bodies approve Art-21 measures, oversee
  implementation, can be held liable; members "required to follow training". Bank 8-2 citing
  Art 20 for board training is correct.
- **Art 34 fines (disclaimer banner)** confirmed: essential ≥€10M or 2%, important ≥€7M or 1.4%,
  "maximum of at least … whichever is higher", for Art 21/23 infringements; entity fines plus
  Art 32 supervision/ban powers; national law sets final amounts. Banner wording ("up to …,
  whichever is higher, alongside management-body liability (Art 20)") is accurate and does not
  overclaim personal fines.

### Residual polish (non-blocking, 3 small nits)

1. **Trust-service 24h nuance:** 3-1/3-4 guidance says "24h/72h/1-month" without the trust-service
   24h-notification exception. One parenthetical — "(trust services: notification also at 24h)" —
   would close it.
2. **10-4 E1 wording:** "Sanitised review … (where applicable)" is correct but "sanitised"
   may puzzle an admin; "redacted" is the plainer term.
3. **"management-body" in prompts (1-1, 8-2):** retained legal term is fine — the new UI glossary
   line ("management body = your board or executive leadership") covers it. No prompt edits needed.

## Overall verdict (updated)

- **Pass: 53/53.** Guidance was already concrete with Good/Common-gap examples an admin
  recognises (servers, SSH, backups, MFA, logs, suppliers). Evidence now matches it: every item
  names an artifact an admin would actually open (policy + date, log extract, ticket sample,
  register, review sign-off).
- **Rubrics 0/2/4: pass, unchanged.** Distinct and observable; L4 stays aspirational by design.
  The new UI glossary line already states this ("Level 3 reflects the ENISA baseline;
  Level 4 is aspirational"), which is exactly what the first review recommended.

## Chapter verdicts (updated — all pass)

Legend: ✅ Pass.

### Ch 1 — Security policy (2 questions)

| Q | Verdict | What changed |
|---|---|---|
| 1-1-policy-security | ✅ | Was ⚠️ (letter-range E0). Now: signed policy checklist (Annex 1.1) + dated approval + acknowledgement sample |
| 1-2-roles-responsibilities | ✅ | Was ⚠️ (3× overlapping role lists). Now: named-holder register + appointment records + RACI/segregation matrix |

### Ch 2 — Risk management (3)

| Q | Verdict | What changed |
|---|---|---|
| 2-1-risk-framework | ✅ | Was ⚠️ (thin). Now: methodology + dated register + treatment plan with owners/dates |
| 2-2-compliance-monitoring | ✅ | Was ⚠️ (legal cite + fragment). Now: dated review + exception log with compensating control/expiry + technical output |
| 2-3-independent-review | ✅ | Was already passing; now stronger: independence statement + report + remediation tracker |

### Ch 3 — Incident handling (6)

| Q | Verdict | What changed |
|---|---|---|
| 3-1-incident-policy | ✅ | Was ⚠️ (point 3.1.2 pointer). Now: policy with 24/7 + 24h/72h/1-month workflows + contact sheet + exercise summary |
| 3-2-monitoring-logging | ✅ | Was ⚠️ (circular). Now: source→platform inventory with retention + integrity/time-sync note + rule/triage samples |
| 3-3-event-reporting | ✅ | Was ⚠️ (broken ref). Now: procedure + template + onboarding/sim evidence |
| 3-4-event-classification | ✅ | Was ⚠️ (tautology). Now: severity-tier table with NIS2 triggers + triage-ticket sample |
| 3-5-incident-response | ✅ | Was ⚠️ (thin). Now: roster + two runbooks + log/drill record with chain-of-custody |
| 3-6-post-incident-review | ✅ | Still passing; wording now consistent with the new artifact style |

Guidance ✅ throughout (24h/72h/1-month + Friday-night test, Linux/container/OT coverage, blame-free reviews).

### Ch 4 — Business continuity (3)

| Q | Verdict | What changed |
|---|---|---|
| 4-1-continuity-recovery-plan | ✅ | Was ⚠️. Now: BIA extract with RTO/RPO + recovery order + dated test report |
| 4-2-backup-redundancy | ✅ | Was ⚠️ (SLA fragment). Now: architecture + restore-test logs + conditional supplier SLA extract |
| 4-3-crisis-management | ✅ | Was ⚠️ minor. Now: plan with decision authority + out-of-band test + exercise report |

### Ch 5 — Supply chain (2)

| Q | Verdict | What changed |
|---|---|---|
| 5-1-supply-chain-policy | ✅ | Was ⚠️ (E2 pointer). Now: dated policy (commercial + OSS) + supplier assessment sample + OSS governance record |
| 5-2-supplier-registry | ✅ | Was passing; now: registry with 24/7 contacts + review record with owner/date |

### Ch 6 — Secure lifecycle (10)

| Q | Verdict | What changed |
|---|---|---|
| 6-1-secure-acquisition | ✅ | Was ⚠️. Now: acquisition procedure + two tender/intake samples with support/EOL + acceptance sign-off |
| 6-2-secure-development | ✅ | Was ⚠️ (garbled). Now: SSDLC rules + review/CI sample + SBOM + signing sample |
| 6-3-configuration-management | ✅ | Was ⚠️ (jargon list). Now: baseline docs + config-as-code/drift output + review log |
| 6-4-change-maintenance | ✅ | Was ⚠️ (tautology). Now: procedure + closed standard/emergency ticket samples |
| 6-5-security-testing | ✅ | Was ⚠️ (wrong ref). Now: correct Annex 6.5 with schedule + reports + remediation tracker |
| 6-6-patch-management | ✅ | Was ⚠️ (punctuation). Now: procedure with SLAs + patch log extract + inventory linkage |
| 6-7-network-security | ✅ | Still passing; now: architecture diagram + rule-base + encryption summary |
| 6-8-network-segmentation | ✅ | Was ⚠️ ("interviews"). Now: diagram/matrix + workload policy + inter-zone review record |
| 6-9-malware-protection | ✅ | Still passing; acronyms now expanded (EPP/EDR) with coverage + execution-control + alert samples |
| 6-10-vulnerability-disclosure | ✅ | Still passing; now: security.txt channel + SBOM/VEX triage tracker + coordination record |

### Ch 7 — Effectiveness assessment (3)

| Q | Verdict | What changed |
|---|---|---|
| 7-1-effectiveness-policy | ✅ | Was ⚠️ ("( 73)"). Now: approved policy with scope/methods/cadence + annual plan |
| 7-2-effectiveness-measurement | ✅ | Was ⚠️ (duplicates). Now: KPI register + dated management report sample |
| 7-3-effectiveness-review | ✅ | Still passing; now: review record + change-trigger evidence |

### Ch 8 — Hygiene & training (2)

| Q | Verdict | What changed |
|---|---|---|
| 8-1-awareness-hygiene | ✅ | Was ⚠️ (duplicate). Now: programme outline + participation records + material/sim sample |
| 8-2-security-training | ✅ | Was ⚠️ (duplicate). Now: role-based curriculum + completion matrix + Art-20 board-training records |

### Ch 9 — Cryptography (3)

| Q | Verdict | What changed |
|---|---|---|
| 9-1-cryptography-policy | ✅ | Still passing; now: approved policy with Annex 9.1 scope + classification mapping |
| 9-2-crypto-requirements | ✅ | Was ⚠️ (footnote numbers). Now: approved algorithm list + key lifecycle + inventory/renewal log |
| 9-3-crypto-review | ✅ | Still passing; now: CBOM extract + dated review with deprecation plan |

### Ch 10 — HR security (4)

| Q | Verdict | What changed |
|---|---|---|
| 10-1-hr-security | ✅ | Was ⚠️ (misplaced training item). Now: lifecycle procedure + agreement-template extract |
| 10-2-background-verification | ✅ | Was ⚠️ (point 5.1.4(c)). Now: risk-tiered policy (Annex 10.2) + completion log |
| 10-3-termination-procedures | ✅ | Still passing; now: checklist (badges/SSO/local/SSH/cloud/tools) + offboarding-ticket sample |
| 10-4-disciplinary-process | ✅ | Still passing; now: HR procedure + sanitised/redacted governance record |

### Ch 11 — Access control (7)

| Q | Verdict | What changed |
|---|---|---|
| 11-1-access-policy | ✅ | Was ⚠️ (duplicate). Now: approved policy + review record |
| 11-2-access-rights | ✅ | Was ⚠️ (run-on). Now: procedure + ticket/register samples + recertification sign-off |
| 11-3-privileged-accounts | ✅ | Still passing; now: register + vault/SSH-governance summary + session-audit sample |
| 11-4-admin-systems | ✅ | Was ⚠️ (duplicate + ref). Now: hardening/isolation summary + bastion-only access logs |
| 11-5-identification | ✅ | Still passing; now: full account inventory with owners + break-glass rule |
| 11-6-authentication | ✅ | Still passing; now: config summary + secret-scan/vault report |
| 11-7-mfa | ✅ | Still passing; now: MFA coverage report + recovery procedure + exception log |

### Ch 12 — Asset management (5)

| Q | Verdict | What changed |
|---|---|---|
| 12-1-asset-classification | ✅ | Still passing; now: scheme + classified-asset sample with owners |
| 12-2-asset-handling | ✅ | Still passing; now: tier-mapped handling rules + sanitisation certificates |
| 12-3-removable-media | ✅ | Was ⚠️ (point 12.3.2). Now: policy extract + device-control/exception register |
| 12-4-asset-inventory | ✅ | Was ⚠️ (tautology). Now: CMDB extract with owner/classification/EOL + reconciliation record |
| 12-5-asset-return | ✅ | Still passing; now: return/wipe procedure + signed forms/MDM logs |

### Ch 13 — Physical (3)

| Q | Verdict | What changed |
|---|---|---|
| 13-1-supporting-utilities | ✅ | Was ⚠️. Now: utilities architecture + maintenance/load-test logs |
| 13-2-physical-threats | ✅ | Was ⚠️ (fragments). Now: site risk assessment + control list with inspection dates |
| 13-3-perimeter-access | ✅ | Was ⚠️. Now: access-control summary + badge/visitor/review samples |

## Rubric notes (0/2/4 spot-check, unchanged)

- Structure is sound: L0 absent, L2 partial/inconsistent, L4 measured/automated. Observable in ~50/53.
- L4 stays aspirational by design (automation/SBOM/zero-trust). The new UI glossary line already
  states this ("Level 3 reflects the ENISA baseline; Level 4 is aspirational"), closing the first
  review's footnote suggestion.

## Method note (updated)

- First pass reviewed `data/nis2-assessment.json` at `6f37f8a`: 22 pass / 31 needs-fix, all
  evidence-side. Suggested rewrites were recorded per chapter above (kept for traceability).
- Owner incorporated via NIS-017 series (`e156bdc` guidance/rubric work predating the report,
  then `d7f9485` evidence rewrite + glossary). Re-review at `d7f9485`: full 53-question
  evidence diff (288 lines, evidence only), automated duplicate/ref/pointer/punctuation checks
  clean, per-question before→after verification, plus web validation of ENISA v1.0 (Jun 2025),
  Implementing Regulation (EU) 2024/2690, Art 23 timelines, Art 20 training, Art 34 fines.
- Result: 53/53 pass with 3 non-blocking polish nits listed above.
