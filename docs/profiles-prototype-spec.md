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
| `technical-controls` | Technical Controls Only | 26 | Technical Workshop / Architecture | Convenience filter covering all 22 `technical_core` + 4 `technical_ecosystem` questions (Chapters 2–12) for a ~30-minute technical discovery session. |
| `app-devsecops` | Application & DevSecOps Teams | 10 | App / Product / DevSecOps | SDLC, open-source dependencies, SBOM/provenance, CI/CD, app secrets, TLS/signing, and CVE/VEX triage (4 chapters: Ch 5, 6, 9, 11). |
| `platform-ops` | Linux, Cloud & Container Platform Teams | 16 | Platform / SRE / Infra Ops | OS & cluster baselines, community OS stewardship, patching, runtime/image controls, backup/DR automation, crypto policies, PAM/control planes, and host/cluster inventory (8 chapters: Ch 2, 3, 4, 5, 6, 9, 11, 12). |
| `network-infra` | Network & Perimeter Security Teams | 9 | Network / Firewall / OT NetOps | Perimeter & east-west filtering, IT/OT micro-segmentation, bastions/OOB admin networks, network logging, firmware patching, and circuit/appliance inventory (5 chapters: Ch 3, 4, 6, 11, 12). |
| `iam-security` | Identity & Access Management (IAM) Teams | 9 | IAM / Directory / PAM | Access lifecycle, privileged accounts/SSH keys, unique human & non-human IDs, authentication, MFA, and offboarding revocation (3 chapters: Ch 10, 11, 12). |
| `secops-csirt` | Security Operations (SOC / CSIRT) | 11 | SOC / Incident Response / Vuln Ops | SIEM logging, event reporting/triage, 24h/72h/1-month workflows, containment playbooks, post-incident reviews, testing, EDR/malware, and CVE intake (4 chapters: Ch 2, 3, 6, 7). |
| `grc-hr-facilities` | CISO, GRC, Procurement, HR & Facilities | 32 | CISO / GRC / Legal / HR / Facilities | Policies, risk/audit governance, continuity/crisis plans, supplier contracts, awareness & board training, HR screening, asset governance, and physical security (all 13 chapters). |

> **Decision on Chapter 13:** Keep Chapter 13 (`13-1`, `13-2`, `13-3`) inside `grc-hr-facilities` for v1 so every built-in profile spans ≥ 3 chapters (making the bar-chart fallback needed only for narrow custom tag filters).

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

### 3.2 `platform-ops` (16 questions — 8 chapters)
- `2-2-compliance-monitoring` (Continuous OS/cluster baseline & drift checks)
- `3-2-monitoring-logging` (Host audit & container platform log forwarding)
- `3-5-incident-response` (Automated workload isolation & clean rebuilds)
- `4-2-backup-redundancy` (Cluster/VM backups, IaC state & restore drills)
- `5-1-supply-chain-policy` (Community OS / upstream container platform stewardship & support lifecycle)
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

### 3.5 `secops-csirt` (11 questions — 4 chapters)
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

## 5. Multi-Profile Storage, Multiple Instances, Merge Rules & Export (`exportVersion: "1.3.0"`)

### 5.1 Profile templates vs. profile instances
Real organisations often have **multiple teams sharing the same role template** — for example, a *Billing App Team* and a *Customer Portal Team* both answering `app-devsecops`, or a *Core Linux Team* and an *Edge Kubernetes Team* both answering `platform-ops`.

Separating the **profile template** (`profileId`) from the **profile instance** (`instanceId` + human-readable `name`) supports both single-team and multi-team estates cleanly with zero extra complexity in the merge engine:
- By default, selecting a profile creates/opens one default instance (e.g., `"Application & DevSecOps Teams"`).
- Users can optionally click **"+ Add team instance"** from any profile template (e.g., `"Billing App Team"` and `"Customer Portal Team"` both backed by `app-devsecops`), compare instances side-by-side, merge all instances of one role, or merge all instances across the organisation.

### 5.2 Storage & export model
Instead of a single flat `responses` map that forces teams to overwrite each other on shared controls (`6-6`, `6-3`, `12-4`, etc.), state stores per-instance buckets:

```jsonc
{
  "exportVersion": "1.3.0",
  "assessmentSchemaVersion": "1.3.0",
  "exportedAt": "2026-12-05T12:00:00.000Z",
  "metadata": {
    "organization": "Acme Telco",
    "entityClassification": "essential",
    "targetBaseline": 3
  },
  // Always populated with the computed MERGED responses so v1.2.0 consumers
  // and standalone Tab 3 uploads continue to work without breaking.
  // Long per-instance notes are capped on merge with "… (truncated)".
  "responses": {
    "6-6-patch-management": {
      "score": 1,
      "notes": "[Platform Ops] community Linux rebuild lag… (truncated) [Billing App Team] Unpatched Java deps. [Network] Vendor appliances patched quarterly."
    }
  },
  // Optional v1.3.0 multi-profile payload: lossless per-instance answers.
  // Multiple instances may share the same profileId (e.g. two app-devsecops teams).
  "profileInstances": [
    {
      "instanceId": "platform-ops-core",
      "profileId": "platform-ops",
      "name": "Platform Ops",
      "updatedAt": "2026-12-05T10:00:00.000Z",
      "responses": {
        "6-6-patch-management": { "score": 1, "notes": "community Linux rebuild lag." }
      }
    },
    {
      "instanceId": "app-devsecops-billing",
      "profileId": "app-devsecops",
      "name": "Billing App Team",
      "updatedAt": "2026-12-05T10:45:00.000Z",
      "responses": {
        "6-6-patch-management": { "score": 1, "notes": "Unpatched Java deps." }
      }
    },
    {
      "instanceId": "app-devsecops-portal",
      "profileId": "app-devsecops",
      "name": "Customer Portal Team",
      "updatedAt": "2026-12-05T11:15:00.000Z",
      "responses": {
        "6-2-secure-development": { "score": 3, "notes": "Signed CI builds with SBOMs." }
      }
    },
    {
      "instanceId": "network-infra-default",
      "profileId": "network-infra",
      "name": "Network",
      "updatedAt": "2026-12-05T11:30:00.000Z",
      "responses": {
        "6-6-patch-management": { "score": 3, "notes": "Vendor appliances patched quarterly." }
      }
    }
  ],
  "mergeStrategy": "weakest-link" // "weakest-link" (default, min) | "mean"
}
```

### 5.3 Backwards-compatibility & schema guardrails (critical)
1. **Assessment schema (`schemas/assessment.schema.json` → `1.3.0`):** Adding optional `profiles` and per-question `tags` to `data/nis2-assessment.json` bumps `assessmentSchemaVersion` from `1.2.0` to `1.3.0` (minor bump within `1.x`, preserving `redhat-solutions.json` `compatibleAssessmentSchema: "1.x"` and `1.2.0` export compatibility).
2. **Export schema (`schemas/export.schema.json` → `1.3.0`):** Because `export.schema.json` sets `additionalProperties: false`, implementing `exportVersion: "1.3.0"` **must** add `profileInstances` and `mergeStrategy` as optional top-level properties in `schemas/export.schema.json` (keeping them absent = valid `1.2.0`) alongside a small `SPEC.md` §3.2 amendment.
3. **Never emit `unknown: true` in top-level `responses` (two `$defs`):** In `js/state.js`, `IMPORT_RESPONSE_FIELDS` is strictly `["score", "notes", "na", "naJustification"]`; any entry carrying `unknown` in top-level `responses` would fail a `1.2.0` runtime import. Therefore, `schemas/export.schema.json` should keep two separate `$defs`: the existing strict `response` `$def` (no `unknown`) for top-level `responses`, and an extended `instanceResponse` `$def` (permitting `unknown: boolean`) for `profileInstances[].responses`. Unresolved `unknown` items are omitted from top-level `responses` (carrying any handoff note only) and stored exclusively inside `profileInstances[].responses`, which `1.2.0` apps safely ignore.

### 5.4 Merge rules for overlapping questions
When multiple profile instances answer the same question ID:
1. **Numeric scores — Weakest-link (`min`, default):** Aligns with our *"score against your weakest in-scope environment"* rule (e.g., Platform Ops `1` + Billing App `1` + Network `3` → Merged `1`).
   - **Divergence indicator:** When instances disagree (`min !== max`), Tab 2 and reports display the spread (e.g., `1 (range 1–3 across 3 teams: Platform Ops 1, Billing App Team 1, Network 3)`).
   - **Optional toggle & auditability:** Users may switch the merged view to **Mean (`avg`)** to compare average vs. weakest-link maturity. Rendered HTML, printed/PDF reports, Markdown reports, and playbooks **must** print the active `mergeStrategy` (`weakest-link` or `mean`), not just store it in JSON.
2. **Notes concatenation & size cap:** Merged notes preserve every team's context prefixed by instance name (`[Platform Ops] … / [Billing App Team] … / [Network] …`) and cap each per-instance contribution on merge (with a `… (truncated)` marker) so multi-team estates cannot bloat exports toward the 2 MB import limit.
3. **`N/A` merge rule:** If Instance A marks `N/A` and Instance B gives a numeric score `2`, the merged result is **`2`** (applicable). A question is `N/A` in the merged view *only* when every answering instance marked it `N/A`.
4. **`Don't know` merge rule:** If Instance A marks `unknown: true` and Instance B gives a numeric score `2`, Instance B's answer resolves it (`2`). If *all* answering instances mark `unknown: true`, the question remains flagged in the merged **"Needs Follow-Up"** panel (and omitted from top-level `responses` for `1.2.0` compatibility).

### 5.5 Import & Export workflows
- **Export modes:**
  - **Export Full Bundle (All Instances + Merged):** Saves all `profileInstances` plus computed merged `responses` (`exportVersion: "1.3.0"`).
  - **Export Active Instance Only:** Lets a single team (e.g. *Billing App Team*) hand off just their slice (`profileInstances` containing that one instance + top-level `responses` without `unknown` keys for `1.2.0` safety).
- **Import modes:**
  - **Replace session** (current behaviour): Loads a full v1.2.0 or v1.3.0 file.
  - **Import / add team instance into current session:** Matches strictly by exact **`instanceId`** (never by display `name`, so renaming a team never forks duplicates); updates the matching instance or appends a new entry without wiping other teams' work.
- **Share links note:** Multi-instance payloads will routinely exceed `SHARE_WARN_CHARS = 2000` in `js/state.js`, so URL-hash share links encode only the merged view + active profile ID; JSON export/import remains the primary multi-team handoff mechanism.

---

## 6. Chart & Spider/Radar Visualisation for Partial Profiles

Today `js/radar.js` renders a fixed **13-axis** radar chart with `spanGaps: false`. If a profile only covers 3–8 chapters (for example `iam-security` touches 3 chapters; `app-devsecops` and `secops-csirt` touch 4; `network-infra` touches 5; `platform-ops` touches 8), a 13-axis chart with `spanGaps: false` produces isolated dots and broken segments instead of a polygon — while `spanGaps: true` would draw misleading lines across unscoped chapters.

### Proposed chart rules
1. **Merged / Full view → Full 13-axis radar** (unchanged).
2. **Single-profile view with ≥ 3 chapters in scope** (all 6 built-in team profiles have 3–13 chapters: `iam-security` = 3, `app-devsecops` = 4, `secops-csirt` = 4, `network-infra` = 5, `platform-ops` = 8, `grc-hr-facilities` = 13):
   - **Dynamic in-scope axes:** Plot only the chapters belonging to the active profile so Chart.js renders a clean, closed polygon with zero dead axes.
   - **Clear scope subtitle:** Display e.g. *"Showing 4 of 13 ENISA chapters — Billing App Team (Application & DevSecOps)"* so nobody confuses a 4-axis team radar with a full 13-chapter score.
3. **Edge case (< 3 chapters in scope):** If a narrow custom filter covers only 1–2 chapters, a spider polygon is geometrically impossible:
   - Automatically fall back to a **horizontal bar chart** (`type: "bar"`, `indexAxis: "y"`, `0–4` scale with target marker, using the same vendored Chart.js) plotting either the 1–2 chapters or individual questions in that filter.
4. **Partial-chapter transparency:** When a profile covers only part of a chapter (e.g., `platform-ops` covers 2 of 7 questions in Chapter 11), display coverage in the accessible data table and tooltip (e.g., `2/2 in profile · 2/7 in full bank`) so viewers understand the exact scope of that axis score.

---

## 7. Proposed UI Across Tabs 1, 2, and 3

1. **Tab 1 (`#profile-controls`):**
   - Select **Active Profile / Team Instance** (`Full / Merged`, `Technical Controls`, or any team instance), plus **"+ Add team instance"** and optional multi-tag checkboxes for ad-hoc workshop combinations.
   - **Merged view is read-only for scores in Tab 1:** Attempting to edit while viewing Merged prompts *"Answer as…"* with the instance picker, preventing unattributable answers in a phantom `"general"` bucket that would corrupt divergence indicators.
   - Progress bar reflects the active profile (`12 / 16 scored · 2 need follow-up · 1 N/A`); in Merged view, the denominator is the **union-in-scope** across loaded instances (or all 53 in Full view).
   - Each question card adds a **"Don't know / Needs follow-up"** toggle alongside `0–4` and `N/A`, encouraging an `Owner: <team> — <question>` note convention for actionable routing.
2. **Tab 2 (Maturity Overview):**
   - View switcher: **Merged Organisation View** (default when multiple instances have answers) or **Single Instance / Profile View** (e.g., *Billing App Team only*).
   - Shows active `mergeStrategy` (`weakest-link` or `mean`), divergence badges on overlapping questions where teams scored differently, and an **"Open / Needs Follow-Up"** list alongside the ranked gap list.
3. **Tab 3 (How Red Hat Can Help):**
   - Respects the same **Single Instance vs. Merged** view switcher — displaying a **mandatory scope banner in both screen and print/PDF** (*"Viewing: Platform Ops (16 questions)"* vs. *"Viewing: Merged Organisation (4 teams, weakest-link)"*).
   - Lets an SA generate a **team-specific Gap-to-Solution Playbook** (e.g., *Billing App Team* → Lightwell, TSSC, Quay, Keycloak) **or** a **merged CISO Playbook** across all teams from the exact same assessment file.

---

## 8. Locked Decisions & Suggested Implementation Split

### Decisions settled for v1
1. **`facilities-physical` split:** Keep Chapter 13 inside `grc-hr-facilities` (all 6 built-in profiles span ≥ 3 chapters; bar-chart fallback serves custom filters only).
2. **Custom saved profiles:** Defer (`localStorage` saved custom profiles out of v1 scope; built-ins + multi-tag cover workshops).
3. **Editing in Merged view:** Read-only for scores; editing prompts *"Answer as…"* with the instance picker.
4. **"Not my team" vs. "Don't know":** Single **"Don't know / Needs follow-up"** toggle with `Owner: <team> — <question>` note convention; graduate to two states only if workshops demand it.
5. **URL-hash share links:** Encode merged view + active profile ID only; JSON export/import stays the multi-instance handoff path.

### Suggested backlog split (when ready to schedule)
- **Task A (M):** `SPEC.md` §3.2 amendment, `schemas/assessment.schema.json` + `schemas/export.schema.json` (`1.3.0`) optional keys, `content-src/profiles.js`, Tab 1 profile/instance selector + `Don't know` state, and multi-instance storage/merge/export/import with unit tests.
- **Task B (M):** Tab 2/3 per-instance vs. Merged view switcher, dynamic-axis radar + `< 3`-chapter horizontal bar fallback, divergence badges, "Needs Follow-Up" panel, and mandatory screen/print scope + `mergeStrategy` banners in reports and playbooks.
