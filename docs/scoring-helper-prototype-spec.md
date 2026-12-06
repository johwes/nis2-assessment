# Prototype Spec: Collapsed "Help Me Score This" Reality Check & Offline AI Prompt

> **Status:** Draft / Prototype Proposal (captured for external review — not yet committed to `SPEC.md` or `BACKLOG.md`).

## 1. Goal, Background & Motivation

### Why we need this (the "translation gap")
NIS2 and ENISA's Technical Implementation Guidance (Reg. EU 2024/2690) are intentionally **outcome-based**. A CISO or compliance officer generally understands the legal obligations, but the people who actually answer technical profiles — OS managers, platform leads, network engineers, and app teams — have to translate legal outcomes into daily IT-Ops reality.

Even with our concrete `0–4` rubrics and plain-English *"What good looks like"* guidance, paragraph-length rubrics leave room for **defensive self-assessment optimism**:
- **Worked example (OS Manager running community-supported Linux):** Imagine an IT manager who chose community-supported Linux with their team and now has to score `5-1` (Supply Chain Security). Reading a paragraph rubric, it is easy to rationalise: *"Procurement handles our vendor contracts, we run `dnf update` monthly, and community Linux packages are GPG-signed — so we're probably a 2 or 3."*
- What cuts through that rationalisation in five seconds is 3–4 blunt, observable **yes/no IT-Ops litmus tests**: *Can you show a management-signed risk assessment accepting the lack of a vendor SLA? If a critical zero-day drops Friday evening and community rebuilds lag by 72 hours, do you have a funded way to mitigate inside your SLA? Do you have a tested exit plan if upstream stalls?* An engineer who answers "no" to those immediately sees why they sit at Level 1–2 rather than Level 3–4 — and **learns what NIS2 actually requires of their team** in the process.
- **Why deterministic checks instead of embedded AI?** An embedded LLM would violate our zero-network/offline constraint and produce probabilistic, inconsistent answers across teams. Deterministic yes/no checks are 100% offline, reproducible, and auditable — while an optional offline *"Copy AI discussion prompt"* button still supports weird edge cases (e.g., legacy telecom appliances) without adding network calls or UI bloat.

### What this prototype adds
This prototype adds a **zero-bloat, educational calibration helper** to each question:
1. **Deterministic "Reality Check" (4 blunt yes/no IT-Ops checks):** Translates the legal outcome into 3 concrete Level-3 baseline checks + 1 Level-4 optimised check and computes a deterministic, non-binding score suggestion.
2. **Offline "Copy AI discussion prompt" button:** For unusual edge cases (legacy telecom gear, hybrid OT/cloud exceptions), copies a structured, vendor-neutral prompt to the clipboard so the respondent can talk through their environment with an approved AI assistant — with **zero network calls** and **zero confidential form data included**.

### Design principles
- **Zero visual bloat:** Collapsed by default inside a single `<details>` disclosure; experienced respondents who already know their score see no extra checkboxes on the main form.
- **Deterministic & auditable:** Two teams answering the same Reality Check items always get the exact same score guidance, offline and reproducibly.
- **Zero export/scoring impact:** Purely an ephemeral UI helper. `schemas/export.schema.json`, `js/scoring.js`, `js/redhat-mapper.js`, and `localStorage` payloads remain completely untouched.
- **Vendor-neutral & privacy-safe:** No vendor/product names in `selfCheck` text or copied AI prompts; copied prompts **never** include the user's `organization` name or `notes`.
- **Non-binding:** Ticking checks displays a live hint only; it never overwrites the user's `0–4` selection unless they explicitly click *"Apply suggested score"*.

---

## 2. Part 1 — Deterministic "Reality Check"

### 2.1 Schema & data model (`schemas/assessment.schema.json` → `1.4.0`)
Add an optional `"selfCheck"` object to `$defs.question` in `schemas/assessment.schema.json` (bumping `assessmentSchemaVersion` from `1.3.0` → `1.4.0`, still `1.x`-compatible with `data/redhat-solutions.json` and all `1.2.0`/`1.3.0` exports):

```jsonc
"selfCheck": {
  "type": "object",
  "required": ["baseline", "optimised"],
  "additionalProperties": false,
  "properties": {
    "baseline": {
      "type": "array",
      "minItems": 3,
      "maxItems": 3,
      "items": { "type": "string", "minLength": 20 }
    },
    "optimised": {
      "type": "array",
      "minItems": 1,
      "maxItems": 1,
      "items": { "type": "string", "minLength": 20 }
    }
  }
}
```

Authoring lives in `content-src/self-checks.js`, wired into `content-src/author-assessment.js`, checked by the neutrality lint (`config/neutrality-terms.json`), and compiled into `data/generated/nis2-assessment.js`.

### 2.2 Deterministic suggestion rules
Let `b` = number of `baseline` checks ticked (`0..3`) and `o` = number of `optimised` checks ticked (`0..1`):

| Checked (`b` baseline, `o` optimised) | Displayed guidance | Suggested integer (for optional *Apply*) |
|---|---|---:|
| `b = 0` (any `o`) | *"0 of 3 baseline checks met — typically **Level 0** (absent) or **Level 1** (informal/ad hoc). Pick 0 or 1 directly."* | *(none — Apply button disabled so user picks 0 vs 1)* |
| `b = 1` (any `o`) | *"1 of 3 baseline checks met — typically **Level 1 (Initial)**."* | `1` |
| `b = 2` (any `o`) | *"2 of 3 baseline checks met — typically **Level 2 (Developing)**."* | `2` |
| `b = 3, o = 0` | *"All 3 baseline checks met — typically **Level 3 (Defined / ENISA baseline)**."* | `3` |
| `b = 3, o = 1` | *"All baseline + optimised checks met — typically **Level 4 (Optimised)**."* | `4` |

- **Guardrail when `o = 1` and `b < 3`:** Append *"Note: Level 4 requires meeting all 3 baseline checks first."* so ticking an advanced practice cannot mask missing fundamentals.
- **No automatic overwrite:** The helper never mutates the live radio selection on checkbox click. A one-click **"Apply Level N"** button is enabled only when `b >= 1` and the question is editable (not read-only, not Merged view, not N/A); at `b = 0`, the Apply button stays disabled so the helper never nudges a generous `1` when `0` is warranted.

### 2.3 Worked examples (exact tone & IT-Ops granularity)

**`5-1-supply-chain-policy` (Supply Chain Security)**
- *Baseline (Level 3):*
  1. Do your critical commercial supplier contracts include security requirements and fast incident-notification SLAs aligned with your 24h/72h NIS2 clock?
  2. For every critical open-source or community-supported stack (OS, container platform, libraries), can you show either a commercial support/stewardship contract or a management-signed risk assessment accepting the lack of a vendor SLA?
  3. Do you actively monitor upstream security advisories and end-of-life dates for both commercial suppliers and critical open-source components?
- *Optimised (Level 4):*
  4. Do you continuously verify build-time SBOMs and cryptographic provenance across critical dependencies, backed by a tested exit/migration plan if a supplier or upstream community stalls?

**`4-2-backup-redundancy` (Backup & Redundancy)**
- *Baseline (Level 3):*
  1. Are backups of critical data, configurations, and infrastructure-as-code stored off-site AND isolated/immutable so compromised production admin credentials cannot encrypt or delete them (both must hold — otherwise No)?
  2. Have you actually restored a critical system from backup in the last 6–12 months and recorded the verified recovery time against your RTO/RPO?
  3. Do critical services have documented redundancy (and supplier restore-test SLAs where hosted externally)?
- *Optimised (Level 4):*
  4. Do automated, immutable, geo-redundant backups undergo scheduled automated restore verification covering infrastructure-as-code and container workloads?

**`6-6-patch-management` (Security Patch Management)**
- *Baseline (Level 3):*
  1. Can you list every host, container image, or appliance affected by a newly disclosed critical CVE within hours (not days of manual spreadsheets) using your asset/software inventory?
  2. Do you enforce risk-based patch SLAs (with pre-rollout testing and deployment logs) across OS fleets, containers, appliances, and open-source libraries—not just office laptops?
  3. Are end-of-life/unsupported OS versions and software tracked and removed on a risk-based schedule (or isolated with documented compensating controls)?
- *Optimised (Level 4):*
  4. Does automated, risk-prioritised patching (including rolling/live updates and backported library fixes) meet strict CVE SLAs with real-time compliance telemetry and verified rollback?

**`11-3-privileged-accounts` (Privileged Account Control)**
- *Baseline (Level 3):*
  1. Are privileged accounts (root, sudo, domain/cloud/Kubernetes admin) strictly separated from daily user accounts and restricted to authorised staff?
  2. Are shared root passwords and unmanaged static SSH authorized_keys files eliminated (or vaulted with rotation and periodic review)?
  3. Can you audit who executed privileged commands (e.g., sudo or cluster-admin actions) on a production system last week?
- *Optimised (Level 4):*
  4. Do all privileged sessions use just-in-time elevation, short-lived SSH certificates/ephemeral vaulted credentials, session recording, and automated discovery/quarantine of unauthorised SSH keys?

---

## 3. Part 2 — Offline "Copy Discussion Prompt" Button

Inside the same collapsed `<details class="nis2-score-helper">` drawer, below the Reality Check, include a secondary button labelled unmistakably offline: **"Copy discussion prompt (offline, nothing is sent)"**.

### 3.1 What it copies
A clean, self-contained plain-text prompt built purely from the static question bank + the user's ephemeral Reality Check ticks:
- The question's `enisaRef` and `prompt`.
- The `0–4` rubric definitions.
- Which Reality Check items the user ticked as Yes vs. No/Unsure (if any).
- **Explicitly excludes the user's current `0–4` selection** — including the score invites an external AI to merely ratify the user's optimism rather than calibrate objectively.
- Clear instructions for the AI: *"Ask me 2–3 short, practical questions about my environment (without assuming specific vendors), then tell me which maturity level (0–4) best fits and what concrete gap separates me from Level 3."*

### 3.2 Privacy, offline & CSP guardrails
- **Zero confidential leakage:** The copied prompt **never** includes `metadata.organization`, `responses[].notes`, `naJustification`, current `0–4` score, or any other user-entered text.
- **Explicit reminder:** Display a short static note right next to the button: *"Copies a generic, vendor-neutral prompt (no organisation name, score, or notes included). Do not paste confidential details into unapproved AI tools."*
- **Offline / `file://` safe:** Uses `navigator.clipboard.writeText` with a readonly `<textarea>` fallback (matching `js/state.js`'s share-link copy pattern), zero network calls, zero `innerHTML`.

---

## 4. UI Placement, Interactions, Accessibility & Test Guardrails

1. **DOM placement & existing tests (Option A locked):**
   - Place `<details class="nis2-score-helper">` **right under the prompt / above the `0–4` radios** for best discoverability at scoring time.
   - Update `tests/assessment-ui.test.js` line 460 from `findAll(article, n => n.tagName === "DETAILS")[0]` to query `.nis2-evidence` by class while keeping identical assertion strength.
2. **Interactions with `N/A`, `Don't know`, read-only & multi-instance views:**
   - **`N/A` (FR-A6):** When a question is marked `N/A`, collapse the helper and disable the *Apply* button with a one-line note (*"Marked Not Applicable — uncheck N/A to score"*).
   - **`Don't know` (NIS-090):** Applying a suggested score clears `unknown: true` and sets the score, matching radio-click behaviour.
   - **Read-only modes (NIS-034 share link & NIS-090 Merged view):** Disable/hide *"Apply Level N"* so it can never bypass the Merged-view read-only guard; the educational checkboxes and *"Copy discussion prompt"* remain usable for learning.
   - **Multi-instance ephemerality:** Reality Check ticks are purely ephemeral UI state — they never persist in `localStorage`, `profileInstances`, or Merged views, and reset cleanly when switching team instances.
3. **Neutrality & WCAG 2.2 AA (`scripts/lint.js`, `scripts/a11y-audit.js`):**
   - Add `selfCheck` strings to the neutrality lint corpus (`config/neutrality-terms.json`) and test coverage.
   - Reality Check checkboxes use `1.5rem` (24px, WCAG 2.5.8) inside clickable `<label>` rows; summary toggle and buttons carry `:focus-visible` outlines (WCAG 2.4.7) and `min-height: 2.25rem`.
   - Live suggestion paragraph uses `aria-live="polite"`.
4. **Print (`css/print.css`):**
   - Hide `.nis2-score-helper` in `@media print` so executive reports and printed worksheets stay clean.

---

## 5. Locked Decisions & Suggested Backlog Split

### Decisions settled for v1
1. **Phased rollout backed by full 53-question research catalog:** All **53 × 4 = 212** proposed litmus checks (grounded in ENISA v1.0, UK NCSC CAF v4.0 IGPs, and CISA CPG 2.0) are drafted up front in [docs/scoring-helper-checks-catalog.md](scoring-helper-checks-catalog.md) for single-pass SME review. Implementation still ships cleanly in two steps: **`NIS-092a`** (framework + UI + 4 pilot questions: `5-1`, `4-2`, `6-6`, `11-3`) followed by **`NIS-092b`** (loading the remaining reviewed checks — technical 22 first, or all 49 once spot-checked).
2. **Placement:** Option A — collapsed `<details class="nis2-score-helper">` directly under the prompt, above the `0–4` radios (with `.nis2-evidence` class selector fix in `tests/assessment-ui.test.js`).
3. **Apply button:** Included when `b >= 1` and editable; disabled at `b = 0`, in `N/A`, and in read-only/Merged views.
4. **Copy prompt:** Ship together with the Reality Check, labelled **"Copy discussion prompt (offline, nothing is sent)"**, excluding current score, organisation name, and notes.

### Suggested backlog split (when ready to schedule)
- **`NIS-092a` (P1, M):** Add optional `selfCheck` (`baseline[3]` + `optimised[1]`) to `schemas/assessment.schema.json` (`1.4.0`), author `content-src/self-checks.js` for the 4 pilot questions (`5-1`, `4-2`, `6-6`, `11-3`), render the collapsed *"Help me score this"* Reality Check + *"Copy discussion prompt (offline, nothing is sent)"* button in `js/assessment-ui.js`, hide in print, add `selfCheck` to neutrality lint, update `tests/assessment-ui.test.js` `.nis2-evidence` selector, and unit-test all 5 suggestion rows + the `o=1, b<3` guardrail + `N/A`/read-only guards.
- **`NIS-092b` (P1, M):** Convert the remaining 49 reviewed questions from [docs/scoring-helper-checks-catalog.md](scoring-helper-checks-catalog.md) into `content-src/self-checks.js` (so all 53 questions carry `selfCheck`), rebuild `data/nis2-assessment.json` & `data/generated/nis2-assessment.js`, and add a mechanical count/shape/neutrality check verifying all 53 questions × 4 checks = 212 checks pass schema, neutrality, and sync tests.
