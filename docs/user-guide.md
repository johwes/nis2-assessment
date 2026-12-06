# User guide

How to complete the NIS2 maturity survey, read the results, and use the
Red Hat Gap-Mapper. For editing questions and mappings instead, see
[`content-maintenance.md`](content-maintenance.md); for the JSON contracts,
see [`schema-reference.md`](schema-reference.md).

## What this tool is

A 100% client-side static web app with two clearly separated parts
(SPEC §1.2):

1. **NIS2 Maturity Survey** (Tabs 1–2) — a vendor-neutral self-assessment
   across the 13 chapters of the ENISA Technical Implementation Guidance
   for Commission Implementing Regulation (EU) 2024/2690. It produces a
   spider (radar) chart, a gap analysis, and a portable maturity report
   (JSON).
2. **Red Hat Gap-Mapper** (Tab 3) — a separate view that consumes a
   maturity report (live session or uploaded JSON) and maps gaps to Red
   Hat products and ecosystem capabilities. Governance/physical gaps that
   no product can close are listed openly.

There is no backend, no account, and no network traffic at runtime. The
same files run from `file://` (double-click `index.html`), from any
static server (`python3 -m http.server 8000`), and from GitHub Pages —
see `README.md` “Run locally”.

## Quick start (10 minutes)

1. Open the app. **Tab 1 — Assessment** shows the organisation form first.
2. Enter your organisation name, pick **Important** or **Essential**
   classification (this sets your default target, § Targets below), and
   answer the first chapter's questions on the 0–4 scale.
3. Switch to **Tab 2 — Maturity Overview** at any time to see the radar
   chart, the chapter score table, and the ranked gap list.
4. Back in Tab 1, use **Export JSON** to save your report
   (`nis2-assessment-<org>-<date>.json`). Keep this file — it is the
   portable source of truth.
5. Optionally: load the built-in demo with **Load Sample Assessment**
   (asks for confirmation before overwriting), or open Tab 3 to map your
   gaps to products and export the playbook.

## Tab 1 — Assessment

### Organisation, classification, target

- **Organisation name** is used for export filenames and report headers.
  An empty name is valid; exports fall back to “Unnamed organisation”.
- **Entity classification** (Important / Essential) selects the default
  target maturity: **Important → 2.5**, **Essential → 3.0** (confirmed
  owner decision, SPEC §6). You can override the target value by hand;
  Tab 2 and Tab 3 always use the current target.
- Changing the classification updates the default target; it never
  deletes your answers.

### Team profiles, filters, and multi-team instances

- **Role / Team profile selector** (top of Tab 1): filter the 53 questions to a single team's scope (e.g. *Platform Ops*, *App / DevSecOps*, *Network*, *IAM*, *SecOps*, *GRC / HR*) or stay in **All questions**.
- **Filter by tags**: tick one or more workshop tag checkboxes to combine multiple scopes on the fly.
- **Multi-team instances (`+ Add team instance`)**: create separate scorecards for different teams (for example *Linux & Container Platform Team* and *OSS/BSS Billing App Team*). Each team can answer its own questions and export its own JSON; use **Import JSON** to merge team files into the **Merged (All Teams)** view.
- **Don't know / Needs follow-up**: tick this on any question where another team must provide input. Unresolved items are listed in Tab 2 under **Open / Needs Follow-Up** and excluded from averages until answered.

### Answering questions

- The bank holds **53 questions in 13 chapters** (one per ENISA section),
  grouped by chapter for navigation.
- Each question offers a **0–4 maturity selector** showing the rubric text
  for every level, from 0 (Non-Existent) to 4 (optimised/measured). Pick
  the level whose description best matches observable practice, not
  aspiration.
- **Help me score this (Reality Check)**: expand the collapsed `<details>`
  helper directly under any prompt to tick 3 observable baseline checks +
  1 optimised check and get a deterministic suggested score (with an
  optional **Copy discussion prompt** button that stays 100% offline and
  excludes your org name, notes, and current score).
- **Notes** (per question): free-text context for assessors and auditors.
  Rendered with `textContent` only — never interpreted as HTML.
- **Guidance & audit evidence** (`<details>` drawer per question):
  plain-English good practice and common gaps, the ENISA-derived evidence
  checklist (2–5 items), the source line
  (“Source: ENISA Technical Implementation Guidance v1.0 (June 2025),
  section X.Y, CC BY 4.0”), and related **ISO/IEC 27001:2022** and
  **NIST CSF 2.0** identifiers (informative, identifiers only).
- **Not applicable**: tick **N/A** and write a short justification for any
  question outside your scope. N/A answers are excluded from all scores
  and listed separately in Tab 2 and in every report.

### Progress, autosave, starting over

- **Progress bars** show per-chapter and overall completion. Unanswered
  questions are excluded from averages and flagged as unanswered.
- Answers **autosave to `localStorage`** on every change (FR-A4).
  - From `file://`, each browser may scope storage per file path, and
    private/incognito windows may block or discard it. Moving or renaming
    the folder can hide a saved state.
  - For anything you want to keep, use **Export JSON**.
- **New / Clear** wipes the session (answers, baseline, share state) and
  always asks for confirmation first. **Load Sample Assessment** likewise
  asks before overwriting your answers.

## Tab 2 — Maturity Overview

- **Radar chart**: 13 axes (one per chapter) plotting **current** score
  vs. **target** (and an optional **baseline** polygon when a baseline
  file is imported, § Baselines). Updates live as you answer.
- **Score table**: per-domain score (mean of answered, applicable
  questions) and the **overall score** (weighted mean of domain scores,
  SPEC §6). Domains with no answered questions show as “no data”, never
  as zero.
- **Ranked gap list**: gap = max(0, target − score), sorted largest gap
  first. Each entry links back to its Tab 1 question.
- **Chart alternative**: the same data is always available as a captioned
  data table (screen-reader friendly) plus a live-region status summary,
  so the canvas is never the only way to read results.
- **Reports**: print the executive report via the browser (`Ctrl/Cmd+P`;
  navigation is hidden, page breaks are sensible, chart prints in colour
  and greyscale) or download the **Markdown report**, which mirrors the
  printed content: chart summary, score table, ranked gaps, N/A list,
  evidence checklist, applicability statement and attribution.

## Export, import, baselines, share links

### Export (FR-I1)

- **Export JSON** downloads the maturity report per the interchange
  contract (`exportVersion`, `assessmentSchemaVersion`, `exportedAt`,
  `metadata`, `responses`, informational `computed`).
- Filename: `nis2-assessment-<org>-<date>.json`.
- Consumers **recompute scores from `responses`** and ignore `computed`
  when they differ.

### Import (FR-I2)

- **Import** reads a previously exported JSON file. It validates against
  the schema first and is **non-destructive**: on any error the current
  state is left untouched and a readable message names the problem.
- Limits and rules: files over **2 MB** are rejected; a **major**
  `exportVersion` mismatch is rejected; a **minor** mismatch imports with
  a warning (migration notes are shown with the warning — see
  [`export-versioning.md`](export-versioning.md)); **unknown question
  IDs** are reported as warnings and ignored (forward compatibility).

### Baselines (FR-I3)

- **Import baseline** loads a second report and overlays its polygon on
  the radar chart, with a **per-domain delta** (current − baseline) in the
  score table. Importing a new baseline replaces the old one; clearing the
  session clears the baseline too.

### Share links (FR-I4, P2)

- **Copy share link** encodes the current answers in the URL hash for a
  compact **read-only** view. Large states trigger a size warning. Anyone
  opening the link sees the results without editing your session.

## Tab 3 — How Red Hat Can Help

Tab 3 is the “Red Hat tool” (SPEC §1.3a/§4.4). It **never leaks into
Tabs 1–2**: the survey stays vendor-neutral.

- **Input**: uses the live session by default (“Use current session”), or
  works **standalone** — open Tab 3 on a fresh page and upload an export
  JSON. The panel always shows the report source and assessment date.
- **Ranked Reference Stack**: products ordered by (gaps closed, then total
  gap severity). Each card lists capabilities and the evidence it
  generates.
- **Per-gap cards**: question, score vs. target, mapped solution cards
  with the question-specific `howItHelps`.
- **Ecosystem panel** (`ecosystem_only`): gaps needing partner or
  third-party tooling. **Out-of-scope panel** (`out_of_scope`):
  governance/physical items no product can close. Both are always shown
  when applicable — the tool states openly that roughly 60% of controls
  are governance, people or physical (SPEC §1.3a).
- **Badges**: every entry carries a **proposed / verified** badge and a
  **lifecycle** label (GA / preview / emerging). A filter can show only
  verified entries. All catalogue data is currently **proposed** pending
  owner sign-off (NIS-083) — treat it as a starting point for an architect
  conversation, not a commitment.
- **Coverage summary**: “X of Y gaps addressable by Red Hat”.
- **Playbook export**: the **Gap-to-Solution Playbook** (Markdown, plus
  browser-print PDF) with weak domains, mapped capabilities,
  shared-responsibility boundaries and customer-confirmation notes.

## Accessibility

WCAG 2.2 AA target (see [`accessibility-audit.md`](accessibility-audit.md)):

- Full keyboard operation: skip link, arrow-key tab navigation
  (Home/End jump to first/last tab), labelled 0–4 radio groups,
  `<details>` evidence drawers, reachable chart and Tab 3 controls.
- Every chart has a captioned table alternative plus a live-region
  summary; progress bars carry accessible names.
- If you hit a barrier, file it with browser, keyboard/screen-reader
  used, and the question or panel involved.

## Legal notices (read before relying on results)

These appear in the app footer and in every exported report, and are
repeated here so offline readers see them too:

- **Attribution**: requirement, guidance and evidence text is adapted from
  ENISA, *Technical Implementation Guidance on Commission Implementing
  Regulation (EU) 2024/2690, version 1.0, June 2025* © European Union
  Agency for Cybersecurity (ENISA), 2025, licensed under CC BY 4.0
  (https://creativecommons.org/licenses/by/4.0/). Text has been shortened
  and reformatted. ENISA does not endorse this tool.
- **Applicability**: the ENISA guidance is legally tied to eight entity
  types (DNS, TLD registries, cloud, data centres, CDN, MSP/MSSP,
  marketplaces/search/social, trust services). For everyone else it is
  voluntary good practice, not a legal requirement.
- **Disclaimer**: indicative self-assessment only. National law and the
  competent authority take precedence.
- **Independence**: this is an independent, community tool. It is not an
  official Red Hat product and is not endorsed by Red Hat or ENISA.
  Product names are trademarks of their respective owners.

## Troubleshooting

| Symptom | What to do |
|---|---|
| Answers vanished after moving the folder / private window | `localStorage` is per-path and may be blocked in private mode. Re-import your last Export JSON. |
| Import rejected | Read the message: fix the named field, check the 2 MB cap, or export a fresh report from a compatible survey version (major mismatches cannot be auto-migrated). |
| Baseline numbers look stale | Baselines are snapshots — re-export and re-import the baseline after answering more questions. |
| Share link warns about size | Trim notes/N/A justifications or share the JSON file instead. |
| Chart looks empty | Answer at least one question per chapter; unanswered chapters show as “no data” by design. |
| Tab 3 shows a version warning | The uploaded report's schema is newer/older than the catalogue's `compatibleAssessmentSchema`. Update the app data files or re-export from the matching survey. |
