# Prototype Spec: Role-Based Profiles, Multi-Profile Merge & "Don't Know" State

> **Status:** Draft / Prototype Proposal (captured for future discussion — not yet committed to `SPEC.md` or `BACKLOG.md`).

## 1. Goal & Motivation

A full NIS2 self-assessment spans 53 questions across 13 ENISA chapters — from board governance and HR background checks to Kubernetes admission control, SSH key governance, and generator load tests. In real customer workshops, it is rare to have every stakeholder in the same room.

This prototype extends the survey with three tightly connected capabilities:
1. **Role-based profiles & tagging:** Let an individual team (app/DevSecOps, platform/containers, network, IAM, SOC/CSIRT, or GRC/HR/facilities) focus on the questions they own.
2. **Multi-profile storage, import/merge & export:** Store each team's answers in its own bucket so overlapping controls (like `6-6` Patch Management) do not overwrite each other, and view **per-profile** or **merged organisation-wide** results across Tabs 2 and 3 (including Red Hat recommendations and playbooks).
3. **"Don't know / Needs follow-up" answer state:** Distinguish *"we haven't reached this yet"* (Unanswered) and *"genuinely not applicable"* (N/A) from *"this applies to us, but nobody in the room knows yet / another team needs to answer."*

### Design principles
- **100% coverage:** Every one of the 53 ENISA sections belongs to at least one role profile.
- **Intentional overlap on shared controls:** Cross-cutting controls (`6-3`, `6-4`, `6-6`, `6-8`, `6-10`, `11-3`, `11-4`, `11-6`, `11-7`, `12-4`, etc.) appear in multiple profiles so each team evaluates their own estate.
- **Vendor-neutral in Tabs 1–2:** Profile labels, descriptions, and tags in `data/nis2-assessment.json` stay strictly vendor-neutral (no Red Hat or other vendor product names).
- **Non-destructive:** Switching profiles never deletes stored answers.
- **Backwards-compatible:** Additive optional schema fields only; exports retain a merged top-level `responses` object so v1.2.0 consumers continue to work.

---

## 2. Proposed Profiles

| Profile ID | Label | Exact Count | Target Audience | Primary Focus |
|---|---|---:|---|---|
| `all` | Full NIS2 Assessment (All 53) | 53 | CISO / Full Programme | Complete ENISA 13-chapter self-assessment (default). |
| `technical-controls` | Technical Controls Only | 28 | Technical Workshop / Architecture | Convenience filter covering all `technical_core` + `technical_ecosystem` questions (Chapters 2–12) for a ~30-minute technical discovery session. |
| `app-devsecops` | Application & DevSecOps Teams | 10 | App / Product / DevSecOps | SDLC, open-source dependencies, SBOM/provenance, CI/CD, app secrets, TLS/signing, and CVE/VEX triage. |
| `platform-ops` | Linux, Cloud & Container Platform Teams | 16 | Platform / SRE / Infra Ops | OS & cluster baselines, patching, runtime/image controls, backup/DR automation, crypto policies, PAM/control planes, and host/cluster inventory. |
| `network-infra` | Network & Perimeter Security Teams | 9 | Network / Firewall / OT NetOps | Perimeter & east-west filtering, IT/OT micro-segmentation, bastions/OOB admin networks, network logging, firmware patching, and circuit/appliance inventory. |
| `iam-security` | Identity & Access Management (IAM) Teams | 9 | IAM / Directory / PAM | Access lifecycle, privileged accounts/SSH keys, unique human & non-human IDs, authentication, MFA, and offboarding revocation. |
| `secops-csirt` | Security Operations (SOC / CSIRT) | 12 | SOC / Incident Response / Vuln Ops | SIEM logging, event reporting/triage, 24h/72h/1-month workflows, containment playbooks, post-incident reviews, testing, EDR/malware, and CVE intake. |
| `grc-hr-facilities` | CISO, GRC, Procurement, HR & Facilities | 32 | CISO / GRC / Legal / HR / Facilities | Policies, risk/audit governance, continuity/crisis plans, supplier contracts, awareness & board training, HR screening, asset governance, and physical security. |

> **Optional 7th team split:** Chapter 13 (`13-1`, `13-2`, `13-3`) can optionally be split into a dedicated `facilities-physical` profile if data-centre / facilities managers are interviewed separately.

---

## 3. Proposed Question Mappings (All 53 Sections Covered)

### 3.1 `app-devsecops` (10 questions)
- `5-1-supply-chain-policy` (FOSS dependency governance & stewardship)
- `6-1-secure-acquisition` (Vetting third-party libraries & base images)
- `6-2-secure-development` (SSDLC, code review, SBOMs & build provenance)
- `6-4-change-maintenance` (CI/CD release pipelines & rollback)
- `6-5-security-testing` (SAST/DAST & dependency scanning)
- `6-6-patch-management` (Application library & container image patching)
- `6-10-vulnerability-disclosure` (Upstream CVE/VEX triage & coordinated disclosure)
- `9-2-crypto-requirements` (Application TLS, signing keys & certificate lifecycle)
- `11-6-authentication` (Eliminating hardcoded API/CI secrets & password hygiene)
- `11-7-mfa` (App SSO/MFA & CI/CD pipeline authentication)

### 3.2 `platform-ops` (16 questions)
- `2-2-compliance-monitoring` (Continuous OS/cluster baseline & drift checks)
- `3-2-monitoring-logging` (Host audit & container platform log forwarding)
- `3-5-incident-response` (Automated workload isolation & clean rebuilds)
- `4-2-backup-redundancy` (Cluster/VM backups, IaC state & restore drills)
- `6-3-configuration-management` (Hardened OS/Kubernetes baselines & GitOps)
- `6-4-change-maintenance` (Infrastructure maintenance, testing & rollback)
- `6-6-patch-management` (OS kernel/fleet patching & node updates)
- `6-8-network-segmentation` (Container/workload network policies & east-west isolation)
- `6-9-malware-protection` (Server allow-listing, MAC & signed-image admission)
- `6-10-vulnerability-disclosure` (OS/platform CVE advisory tracking)
- `9-2-crypto-requirements` (System-wide crypto policies & cluster encryption)
- `11-3-privileged-accounts` (Root/sudo governance, SSH keys & cluster-admin control)
- `11-4-admin-systems` (Kubernetes/cloud control planes, hypervisors & BMC isolation)
- `12-3-removable-media` (Server/edge USB & media device restrictions)
- `12-4-asset-inventory` (Linux hosts, VMs, clusters, packages & end-of-life tracking)
- *(Note: `5-1-supply-chain-policy` may also be cross-tagged here for community OS / upstream platform stewardship.)*

### 3.3 `network-infra` (9 questions)
- `3-2-monitoring-logging` (Firewall, DNS & network flow log collection)
- `4-2-backup-redundancy` (Network device config backups & redundant links)
- `6-3-configuration-management` (Router/switch/firewall baseline configurations)
- `6-4-change-maintenance` (Firewall rule changes & maintenance windows)
- `6-6-patch-management` (Network appliance firmware & end-of-life management)
- `6-7-network-security` (Perimeter filtering, VPN/IPsec & traffic encryption)
- `6-8-network-segmentation` (IT/OT zones, DMZs & inter-zone ACL enforcement)
- `11-4-admin-systems` (Jump hosts, bastions & out-of-band management networks)
- `12-4-asset-inventory` (Network appliances, circuits & end-of-life inventory)

### 3.4 `iam-security` (9 questions)
- `10-3-termination-procedures` (Timely logical access revocation on exit/transfer)
- `11-1-access-policy` (Least privilege, need-to-know & segregation of duties policy)
- `11-2-access-rights` (Provisioning, role changes & periodic access recertifications)
- `11-3-privileged-accounts` (Privileged vaulting, just-in-time elevation & admin separation)
- `11-4-admin-systems` (Privileged access workstation & bastion access controls)
- `11-5-identification` (Unique human & non-human/service account inventory)
- `11-6-authentication` (SSO federation, password/lockout rules & credential storage)
- `11-7-mfa` (Phishing-resistant MFA across VPN, SSH, APIs & admin consoles)
- `12-5-asset-return` (Revoking hardware tokens, smartcards & certificates on exit)

### 3.5 `secops-csirt` (12 questions)
- `2-2-compliance-monitoring` (Continuous security posture & exception monitoring)
- `3-1-incident-policy` (24/7 escalation runbooks & CSIRT reporting workflows)
- `3-2-monitoring-logging` (Central SIEM ingestion, NTP sync, retention & correlation)
- `3-3-event-reporting` (Suspicious event intake channels & alert routing)
- `3-4-event-classification` (Incident triage & NIS2 24h/72h severity thresholds)
- `3-5-incident-response` (Containment, eradication, recovery & chain-of-custody)
- `3-6-post-incident-review` (Root-cause analysis & detection rule tuning)
- `6-5-security-testing` (Vulnerability scanning, pen-testing & purple-team drills)
- `6-9-malware-protection` (EPP/EDR telemetry, quarantine & runtime alerts)
- `6-10-vulnerability-disclosure` (Vulnerability intake, CVSS/EPSS triage & security.txt)
- `7-2-effectiveness-measurement` (Operational security KPIs & MTTR tracking)

### 3.6 `grc-hr-facilities` (32 questions)
- **Ch 1:** `1-1-policy-security`, `1-2-roles-responsibilities`
- **Ch 2:** `2-1-risk-framework`, `2-2-compliance-monitoring`, `2-3-independent-review`
- **Ch 3:** `3-1-incident-policy`, `3-3-event-reporting`, `3-4-event-classification`, `3-6-post-incident-review`
- **Ch 4:** `4-1-continuity-recovery-plan`, `4-3-crisis-management`
- **Ch 5:** `5-1-supply-chain-policy`, `5-2-supplier-registry`
- **Ch 6:** `6-1-secure-acquisition`
- **Ch 7:** `7-1-effectiveness-policy`, `7-2-effectiveness-measurement`, `7-3-effectiveness-review`
- **Ch 8:** `8-1-awareness-hygiene`, `8-2-security-training`
- **Ch 9:** `9-1-cryptography-policy`, `9-3-crypto-review`
- **Ch 10:** `10-1-hr-security`, `10-2-background-verification`, `10-3-termination-procedures`, `10-4-disciplinary-process`
- **Ch 11:** `11-1-access-policy`
- **Ch 12:** `12-1-asset-classification`, `12-2-asset-handling`, `12-5-asset-return`
- **Ch 13:** `13-1-supporting-utilities`, `13-2-physical-threats`, `13-3-perimeter-access`

---

## 4. "Don't Know / Needs Follow-Up" Answer State

In live workshops, respondents frequently hit a question that *does* apply to the organisation, but nobody in the room knows the answer (or another team owns it). Today they must either leave it blank (indistinguishable from "not reached yet") or misuse `N/A`.

### Proposed response states
| State | Meaning | Included in numeric average? | Shown in progress? | Shown in Tab 2 & reports? |
|---|---|---:|---|---|
| **Unanswered** | Not yet reviewed | No | No | Counted as unanswered |
| **Score `0–4`** | Assessed maturity level | Yes | Yes | Scored on radar, table, gaps, Tab 3 |
| **`N/A`** (with justification) | Control genuinely does not apply to scope | No | Yes (reviewed) | Listed in N/A section |
| **`Don't know / Needs follow-up`** (`unknown: true`) | Applicable, but needs verification or hand-off to another team | No | Yes (reviewed, counted separately as follow-up) | Surfaced in a dedicated **"Open / Needs Follow-Up"** panel in Tab 2, reports & playbooks |

### Why this helps
- Avoids distorting maturity scores by forcing a guess (`0` or `2`).
- Preserves workshop momentum while capturing concrete follow-up actions in `notes` (e.g., *"Check with IAM team whether SSH keys are rotated"*).
- Keeps *"we don't know"* visible to leadership as a real audit/visibility risk rather than silently hiding it.

---

## 5. Multi-Profile Storage, Merge Rules & Export (`exportVersion: "1.3.0"`)

### 5.1 Storage model
Instead of a single flat `responses` map that forces teams to overwrite each other on shared controls (`6-6`, `6-3`, `12-4`, etc.), state stores per-profile buckets:

```jsonc
{
  "exportVersion": "1.3.0",
  "assessmentSchemaVersion": "1.2.0",
  "exportedAt": "2026-12-05T12:00:00.000Z",
  "metadata": {
    "organization": "Acme Telco",
    "entityClassification": "essential",
    "targetBaseline": 3
  },
  // Always populated with the computed MERGED responses so v1.2.0 consumers
  // and standalone Tab 3 uploads continue to work without breaking.
  "responses": {
    "6-6-patch-management": {
      "score": 1,
      "notes": "[Platform Ops] Rocky Linux rebuild lag. [Network] Vendor appliances patched quarterly."
    }
  },
  // Optional v1.3.0 multi-profile payload: lossless per-team answers.
  "profileResponses": {
    "platform-ops": {
      "label": "Linux, Cloud & Container Platform Teams",
      "updatedAt": "2026-12-05T10:00:00.000Z",
      "responses": {
        "6-6-patch-management": { "score": 1, "notes": "Rocky Linux rebuild lag." }
      }
    },
    "network-infra": {
      "label": "Network & Perimeter Security Teams",
      "updatedAt": "2026-12-05T11:30:00.000Z",
      "responses": {
        "6-6-patch-management": { "score": 3, "notes": "Vendor appliances patched quarterly." }
      }
    }
  },
  "mergeStrategy": "weakest-link" // "weakest-link" (default, min) | "mean"
}
```

### 5.2 Merge rules for overlapping questions
When multiple profiles answer the same question ID:
1. **Numeric scores — Weakest-link (`min`, default):** Aligns with our *"score against your weakest in-scope environment"* rule (e.g., Platform Ops `1` + Network `3` → Merged `1`).
   - **Divergence indicator:** When profiles disagree (`min !== max`), Tab 2 and reports display the spread (e.g., `1 (range 1–3 across 2 teams: Platform Ops 1, Network 3)`).
   - **Optional toggle:** Users may switch the merged view to **Mean (`avg`)** to compare average vs. weakest-link maturity.
2. **Notes concatenation:** Merged notes preserve every team's context prefixed by profile label (`[Platform Ops] … / [Network] …`).
3. **`N/A` merge rule:** If Team A marks `N/A` and Team B gives a numeric score `2`, the merged result is **`2`** (applicable). A question is `N/A` in the merged view *only* when every answering profile marked it `N/A`.
4. **`Don't know` merge rule:** If Team A marks `unknown: true` and Team B gives a numeric score `2`, Team B's answer resolves it (`2`). If *all* answering profiles mark `unknown: true`, the question remains flagged in the merged **"Needs Follow-Up"** panel.

### 5.3 Import & Export workflows
- **Export modes:**
  - **Export Full Bundle (All Profiles + Merged):** Saves all `profileResponses` plus computed merged `responses` (`exportVersion: "1.3.0"`).
  - **Export Active Profile Only:** Lets a single team hand off just their slice to a CISO or SA.
- **Import modes:**
  - **Replace session** (current behaviour): Loads a full v1.2.0 or v1.3.0 file.
  - **Merge profile into current session:** Imports another team's exported file into its matching `profileResponses[profileId]` bucket without wiping other teams' work.
- **Share links note:** Multi-profile notes will routinely exceed the ~2,000-character URL-hash warning, so JSON export/import remains the primary multi-team handoff mechanism.

---

## 6. Proposed UI Across Tabs 1, 2, and 3

1. **Tab 1 (`#profile-controls`):**
   - Select **Active Profile** (`Full / Merged`, `Technical Controls`, or any of the 6 team profiles), plus optional multi-tag checkboxes for ad-hoc workshop combinations.
   - Progress bar reflects the active profile (`12 / 16 scored · 2 need follow-up · 1 N/A`).
   - Each question card adds a **"Don't know / Needs follow-up"** toggle alongside `0–4` and `N/A`.
2. **Tab 2 (Maturity Overview):**
   - View switcher: **Merged Organisation View** (default when multiple profiles have answers) or **Single Profile View** (e.g., *Platform Ops only*).
   - Shows divergence badges on overlapping questions where teams scored differently, plus an **"Open / Needs Follow-Up"** list alongside the ranked gap list.
3. **Tab 3 (How Red Hat Can Help):**
   - Respects the same **Single Profile vs. Merged** view switcher — displaying a clear scope banner (*"Viewing: Platform Ops (16 questions)"* vs. *"Viewing: Merged Organisation (4 teams, weakest-link)"*).
   - Lets an SA generate a **team-specific Gap-to-Solution Playbook** (e.g., App/DevSecOps → Lightwell, TSSC, Quay, Keycloak) **or** a **merged CISO Playbook** across all teams from the exact same assessment file.

---

## 7. Open Decisions Before Implementation

1. **`facilities-physical` split:** Keep Chapter 13 inside `grc-hr-facilities` (6 team profiles + `technical-controls`), or split Chapter 13 into a 7th `facilities-physical` profile?
2. **Custom saved profiles:** Are the built-in profiles + multi-tag checkboxes sufficient, or should users also be able to save custom named profiles in `localStorage`?
3. **Editing in Merged view:** When viewing **Merged** in Tab 1, should editing a question write to a `"general"`/`"all"` bucket, or prompt the user to pick which profile they are answering as?
4. **Separate "Out of scope for my team" vs. "Don't know":** Is one **"Don't know / Needs follow-up"** toggle (with a note like *"Owned by IAM team"*) clean enough, or do workshops need a distinct *"Not my team"* button?
5. **URL-hash share links:** Should share links encode only the active/merged view (to stay compact), or include the active profile ID in the hash?
