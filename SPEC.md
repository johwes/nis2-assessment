# NIS2 Maturity Survey & Red Hat Gap-Mapper: Product Specification

| | |
|---|---|
| **Status** | v1.1 ready for implementation (all open questions resolved, see §10) |
| **Sources** | `background.md`, `bakground2.md`, `background3.md`, `background4.md` (the latest design decisions in `background4.md` take precedence) |
| **Reference** | [Security Posture Maturity Model](https://johwes.github.io/security-maturity-survey/) (single-page static app: hero, assessment, radar chart, action triggers, print-to-PDF report, executive reference) |
| **Content source** | ENISA *Technical implementation guidance on cybersecurity risk-management measures*, v1.0, June 2025 (the PDF in this folder) |
| **Research** | [RESEARCH_REDHAT_MAPPING.md](RESEARCH_REDHAT_MAPPING.md) (validated Red Hat product catalogue and control mapping) |

---

## 1. Purpose & Scope

### 1.1 Problem
NIS2 compliance is hard for customers to self-assess against the technical requirements. Red Hat Solution Architects (SAs) also lack a neutral, credible way to turn a customer's gaps into an architecture conversation.

### 1.2 Product
A **100% client-side static web application** with two clearly separated parts:

1. **NIS2 Maturity Survey** is a vendor-neutral self-assessment. It uses a 0–4 maturity scale across the 13 chapters of the ENISA technical guidance for Commission Implementing Regulation (EU) 2024/2690. It produces a spider chart, a gap analysis and a portable **maturity report (JSON)**.
2. **Red Hat Gap-Mapper** (the "Red Hat tool") is a separate view. It accepts a maturity report, either carried over from the survey or uploaded as a JSON file. It maps the gaps to Red Hat products and ecosystem capabilities, and it lists the gaps that are organisational or physical and that no product can close.

### 1.3 Goals
- Make the survey credible by keeping questions free of vendor content.
- Zero data egress: no backend, telemetry, CDN or external fonts.
- Work offline and air-gapped, and host on GitHub Pages or on OpenShift as a static container.
- Let SAs maintain questions and product mappings by editing JSON, without code changes.
- Support progress tracking over time through export, re-import and a before/after overlay.

### 1.3a Scope decisions (confirmed)
- **Audience: all sectors.** The survey is usable by any organisation that has to meet NIS2 Article 21(2)(a)–(j), not only the entity types in Implementing Regulation 2024/2690.
- **Content basis.** The ENISA guidance is the only detailed, official technical catalogue, so the question bank is built from it. Legally it applies to eight entity types (DNS, TLD registries, cloud, data centres, CDN, MSP/MSSP, marketplaces/search/social, trust services). For everyone else it is **good-practice guidance, not a legal requirement**, and the UI and reports must say so (NIS-062). National law (for example Sweden's Cybersäkerhetslagen) and the national authority take precedence.
- **Red Hat relevance is partial by design.** Roughly 60% of the controls are governance, people or physical. Tab 3 must state this openly and never imply that Red Hat closes those gaps.
- **Tab 3 is the "Red Hat tool".** There is no pre-existing external tool. Its input is the exported maturity report (§3.2).

### 1.3b Branding and trademarks (decided)
- **No Red Hat branding**: no Red Hat logos, brand colours, fonts or Red Hat Design System or PatternFly theme. The UI uses a neutral theme in all tabs.
- **Product names are allowed** to identify products (nominative use), for example "Red Hat OpenShift". Use the exact official names.
- Footer and README carry this notice: *"This is an independent, community tool. It is not an official Red Hat product and is not endorsed by Red Hat or ENISA. Product names are trademarks of their respective owners."*
- Hosting: public GitHub repository and GitHub Pages.

### 1.4 Non-Goals (v1)
- User accounts, server-side storage or multi-user collaboration beyond JSON file exchange.
- Legal compliance certification. The tool gives an indicative self-assessment only.
- Pricing, sizing or quoting.
- Country-specific legal mappings (national transposition). Optional later extension.

### 1.5 Personas
| Persona | Needs |
|---|---|
| **Assessor** (CISO, security architect, compliance lead) | Neutral questionnaire, chart, evidence checklist, export and re-import, management report. |
| **Red Hat Solution Architect** | Upload a customer report and get a ranked, honest gap-to-solution view. Maintain content. Demo offline. |

---

## 2. Architecture

### 2.1 Principles
- **Zero backend.** All rendering, scoring and charting run in the browser.
- **Data-driven.** The UI is generated entirely from JSON files.
- **Strict decoupling.** The assessment bank contains **no Red Hat references**. The Red Hat overlay refers to assessment question IDs only.
- **Offline-first.** Every dependency is vendored. A CI check fails the build if an external URL is requested at runtime.
- **Portable state.** `localStorage` autosave plus open JSON export and import. A URL-hash share link is optional (P2).

### 2.2 Stack
- Vanilla HTML5, CSS3 and **classic scripts** (no ES modules, no `fetch` for data), as in the reference site (`index.html`, `style.css`, `app.js`). Classic scripts are what make double-clicking `index.html` work (§2.5). There is no bundler. A small Node build script only generates the data files. Styling is a neutral theme for Tabs 1–2. 
- **Differences from the reference site:** it loads Chart.js from a CDN (`cdn.jsdelivr.net`). This tool **must vendor it** (NFR-1). The reference scores 7 dimensions with 5 levels. This tool uses 13 chapters with 0–4 levels. The reference has a coarse "priority action triggers" list. This tool adds per-control gaps, evidence and the Red Hat view.
- Chart.js 4.x (radar), vendored in `vendor/`.
- Print stylesheet for PDF output. Blob API for JSON and Markdown downloads.
- Hosting: GitHub Pages workflow, and a `ubi9/httpd-24` Containerfile for OpenShift.

### 2.3 Repository layout
```
nis2-maturity/
├── index.html
├── css/        tokens.css  layout.css  print.css
├── js/
│   ├── app.js            # bootstrap, tab routing
│   ├── state.js          # localStorage, export/import, validation
│   ├── scoring.js        # pure functions, unit-tested
│   ├── radar.js          # chart + baseline overlay
│   ├── assessment-ui.js  # Tab 1 + Tab 2
│   ├── redhat-mapper.js  # Tab 3 (pure mapping logic + UI)
│   └── report.js         # Markdown + print report
├── data/
│   ├── nis2-assessment.json        # source of truth (edit this)
│   ├── redhat-solutions.json       # source of truth (edit this)
│   ├── samples/sample-assessment.json
│   └── generated/*.js              # generated by build:data, committed, loaded via <script>
├── schemas/    assessment.schema.json  export.schema.json  solutions.schema.json
├── vendor/     chart.umd.min.js
├── tests/
├── Containerfile
└── .github/workflows/pages.yml
```

### 2.5 Hosting and running locally (GitHub Pages and `file://`)

GitHub Pages is easy, because it is a plain static host. Running from a cloned folder is the harder case, and it costs one design constraint:

> Browsers block `fetch()` of local JSON files and block ES module imports when a page is opened from `file://` (CORS rules, in Chrome and Edge, and in Firefox with default settings). So `fetch('data/x.json')` and `<script type="module">` would work on Pages and fail when double-clicked.

**Decision:**
- Load all code with classic `<script src>` tags. Put modules behind a simple namespace (`window.NIS2 = {...}`) or IIFEs. Classic scripts load fine from `file://`.
- Keep the **JSON files as the editable source of truth** (`data/*.json`). A build step (`npm run build:data`, Node only, no dependencies) generates `data/*.js` files such as `window.NIS2_ASSESSMENT = {...}`. The page loads those with `<script>`, with no `fetch`.
- **Commit the generated `.js` files**, so a fresh `git clone` runs with no tooling at all. CI fails if the generated files are out of sync with the JSON (the same check that validates schemas).
- JSON **import and export** use the File API and Blob downloads. Both work from `file://`.
- `localStorage` works from `file://`, but each browser may scope it differently per file path. State is therefore best kept via JSON export. Say so in the README.
- A strict CSP via `<meta http-equiv="Content-Security-Policy">` works in both setups. Avoid inline scripts.
- Use relative paths everywhere, so the app works under the Pages sub-path `https://<user>.github.io/<repo>/`.
- GitHub Pages deploys with the standard Pages Actions workflow. It runs the tests, then publishes the repo root (or a `dist/` copy).

This costs little: no ES modules means a slightly less tidy module structure and no tree-shaking, which is irrelevant at this size. Tests can still run in Node by guarding the namespace (`if (typeof module !== 'undefined') module.exports = ...`).

### 2.4 UI structure
| Tab | Content |
|---|---|
| **1. Assessment** | Organisation metadata, entity classification, chapter navigation, 0–4 rubric selector per question, notes, collapsible audit evidence, progress, import/export. |
| **2. Maturity Overview** | 13-axis radar chart (current vs. target, optional baseline), chapter score table, ranked gap list, report export. |
| **3. How Red Hat Can Help** | Uses the live assessment or an uploaded export. Shows the ranked reference stack, per-gap solution cards, an ecosystem-partner panel and a governance/physical panel. |

Tab 3 **must work standalone**. A user can land on it, upload an export JSON and get results without touching Tab 1.

---

## 3. Data Contracts

All three files carry a `schemaVersion` and are validated against JSON Schemas in `schemas/`. Validation runs in CI and at runtime on import.

### 3.1 `data/nis2-assessment.json` (vendor-neutral)
```jsonc
{
  "schemaVersion": "1.3.0",
  "framework": "ENISA NIS2 Technical Implementation Guidance (Reg. EU 2024/2690)",
  "maturityLevels": [ { "level": 0, "label": "Non-Existent", "summary": "..." } /* 0..4 */ ],
  "targets": { "important": 2.5, "essential": 3.0 },       // defaults, user-overridable
  "profiles": [{ "id": "app-devsecops", "label": "...", "description": "...", "questionIds": ["..."] }],
  "domains": [{
    "id": "ch5-supply-chain", "chapter": 5, "title": "Supply Chain Security",
    "weight": 1.0,
    "questions": [{
      "id": "5.1-foss-dependencies",
      "enisaRef": "Annex 5.1.2",
      "controlCategory": "technical_core | technical_ecosystem | governance_physical",
      "prompt": "...",
      "rubric": { "0": "...", "1": "...", "2": "...", "3": "...", "4": "..." },
      "guidance": ["..."],
      "auditEvidence": ["..."],
      "tags": ["app-devsecops"]
    }]
  }]
}
```
Rules:
- Question and domain `id`s are **stable, immutable keys**. They are the join keys for exports and for the overlay.
- Questions may not contain product names (enforced by a lint test).
- `controlCategory` is neutral. It drives the responsibility split in Tab 3.
- `rubric` entries (`0`–`4`) give concrete, control-specific maturity descriptions with level 3 anchored to the ENISA requirement baseline.
- `guidance` (optional) holds 1–5 concise implementation-guidance bullets adapted from the ENISA PDF (CC BY 4.0) explaining what the control means in practice; rendered in the question's expandable drawer alongside `auditEvidence`.
- **NIS-090 (1.3.0):** optional `profiles` lists role-based team views (all vendor-neutral; see `content-src/profiles.js`). Each question carries optional `tags` (profile ids) for filtering. Every question belongs to at least one team profile (100% coverage); cross-cutting controls intentionally overlap. `profiles`/`tags` are additive and optional for backward compatibility.

### 3.2 Maturity report: `nis2-assessment-export.json` (the interchange format)
This is the interface between the survey and the Red Hat tool. It is a **public, versioned contract**.
```jsonc
{
  "exportVersion": "1.3.0",
  "assessmentSchemaVersion": "1.3.0",
  "exportedAt": "2026-12-05T13:00:00Z",
  "metadata": {
    "organization": "Example Energy Grid AB",
    "entityClassification": "essential | important",
    "targetBaseline": 3.0
  },
  "responses": {
    "5.1-foss-dependencies": { "score": 1, "notes": "..." }
  },
  "profileInstances": [
    { "instanceId": "platform-ops-core", "profileId": "platform-ops", "name": "Platform Ops", "responses": { "5.1-foss-dependencies": { "score": 1 } } }
  ],
  "mergeStrategy": "weakest-link",
  "computed": { "domainScores": { "ch5-supply-chain": 1.0 }, "overall": 1.0 }
}
```
Rules:
- `score` is an integer 0–4, or `null` or absent for unanswered.
- `computed` is informational. **Consumers must recompute from `responses`** and ignore `computed` when they differ.
- Unknown question IDs are reported as warnings and ignored.
- A major `exportVersion` mismatch is rejected with a clear message. A minor mismatch is accepted with a warning.
- **NIS-090 (1.3.0):** optional `profileInstances` holds lossless per-team answer buckets (matched strictly by `instanceId`, never by display `name`); per-instance entries use the extended `instanceResponse` shape permitting `unknown: boolean` (Don't know / Needs follow-up). Optional `mergeStrategy` is `weakest-link` (default, per-question `min`) or `mean` (rounded). Top-level `responses` is always the merged view (weakest-link `min` by default, per-instance notes concatenated with a truncation cap) and **never carries `unknown`** for 1.2.0 compatibility; unresolved `unknown` items are omitted from top-level `responses` and listed for follow-up. Merge rules: numerics merge (`min`/`mean`); `N/A` only when every answering instance marked `N/A`; `unknown` resolves when any numeric answer exists, otherwise the question stays flagged in the merged **Needs Follow-Up** panel. Export modes: full bundle (all instances + merged) or single-instance handoff. Share links encode only the merged view + active profile ID (large multi-instance payloads exceed the ~2000-char warning).

### 3.3 `data/redhat-solutions.json` (overlay)
```jsonc
{
  "catalogVersion": "1.2.0",
  "compatibleAssessmentSchema": "1.x",
  "solutions": {
    "rh-lightwell": {
      "name": "...", "layer": "Software Supply Chain",
      "tagline": "...", "capabilities": ["..."],
      "evidenceGenerated": ["..."], "ecosystemIntegrations": ["..."],
      "lifecycle": "ga | preview | emerging",
      "status": "proposed | verified",
      "docsUrl": "https://…"                     // optional; link only, never fetched at runtime
    }
  },
  "questionMappings": [{
    "questionId": "5.1-foss-dependencies",
    "coverage": "redhat_core | redhat_plus_ecosystem | ecosystem_only | out_of_scope",
    "solutionIds": ["rh-lightwell", "rh-tssc"],
    "howItHelps": "Question-specific explanation",
    "confidence": "high | medium | low",
    "status": "proposed | verified"
  }]
}
```
Rules:
- Every `questionId` must exist in the assessment bank. CI fails on orphans. A report lists unmapped questions.
- `out_of_scope` entries have empty `solutionIds` and carry an explanatory `howItHelps`, for example "Governance responsibility."

---

## 4. Functional Requirements

### 4.1 Assessment
- **FR-A1** Render all domains and questions from JSON, with a 0–4 selector that shows the rubric text for each level.
- **FR-A2** Per-question free-text notes and a collapsible audit-evidence checklist.
- **FR-A3** Entity classification (Important or Essential) selects the default target. The user can override it.
- **FR-A4** Autosave to `localStorage` on every change. "New / Clear" asks for confirmation.
- **FR-A5** Progress indicators per chapter and overall. Unanswered questions are excluded from averages and flagged as such.
- **FR-A6** Questions can be marked "Not applicable" with a justification. These are excluded from scoring.

### 4.2 Scoring and visualisation
- **FR-S1** Domain score is the mean of its answered, applicable questions. Overall score is the weighted mean of domain scores.
- **FR-S2** Gap = target − score, floored at 0 for ranking. Gaps are sorted descending.
- **FR-S3** Radar chart with 13 axes plotting current, target and (optionally) baseline.
- **FR-S4** Chart and table update live. A text and table alternative is provided for accessibility.

### 4.3 Import / export
- **FR-I1** Export JSON per §3.2, with the filename `nis2-assessment-<org>-<date>.json`.
- **FR-I2** Import validates against the schema. It is non-destructive: on error, the current state is untouched and a readable error is shown.
- **FR-I3** Import a second file as a **baseline** and overlay it on the radar chart. Show the per-domain delta.
- **FR-I4** (P2) Compact read-only share link via URL hash.

### 4.4 Red Hat Gap-Mapper (Tab 3)
- **FR-R1** Input is the current session or an uploaded export. Tab 3 shows the source and the assessment date.
- **FR-R2** A gap is any applicable question with score < target. Only gaps are mapped.
- **FR-R3** Ranked **Reference Stack**: products sorted by the number of gaps closed, then by the sum of gap severity. Each product shows its capabilities and the evidence it generates.
- **FR-R4** Per-gap view: question, score vs. target, the mapped solution cards and `howItHelps`.
- **FR-R5** Separate panels for `ecosystem_only` gaps ("needs partner or third-party tooling") and `out_of_scope` gaps ("governance / physical: no product claim"). These are always displayed, never hidden.
- **FR-R6** Show a mapping-coverage summary, for example "X of Y gaps addressable by Red Hat."
- **FR-R7** Export a **Gap-to-Solution Playbook** (Markdown, and printable PDF) containing the weak domains, the mapped capabilities, the shared-responsibility boundaries and the customer-confirmation notes.
- **FR-R8** Gaps and products are never shown in Tabs 1–2. The vendor-neutral surfaces stay vendor-neutral.

### 4.5 Reporting
- **FR-P1** Print stylesheet produces a clean multi-page executive report: chart, score table, ranked gaps, and optionally the Red Hat roadmap and the evidence checklist.
- **FR-P2** Markdown export mirrors the printed report.

### 4.6 Content and demo
- **FR-C1** A "Load Sample Assessment" button loads a realistic mid-maturity scenario, with a confirmation if data would be overwritten.
- **FR-C2** An SA can change any text, mapping or target by editing JSON only.

---

## 5. Non-Functional Requirements

| ID | Requirement |
|---|---|
| NFR-1 Privacy | No network calls at runtime other than same-origin static assets. No analytics, CDNs or web fonts. Verified by an automated test and a strict CSP (`default-src 'self'`). |
| NFR-2 Offline and local | **Must work three ways with the same files:** (1) GitHub Pages, (2) `git clone` then open `index.html` directly from disk (`file://`), (3) any static server such as `python3 -m http.server`. No install step and no network are needed to run it. See §2.5. |
| NFR-3 Accessibility | WCAG 2.2 AA: keyboard operable, radio groups labelled, contrast, chart has a table alternative. |
| NFR-4 Browsers | Current and previous major versions of Firefox, Chrome, Edge and Safari. |
| NFR-5 Performance | First render < 1 s on a mid-range laptop. Rescore < 100 ms. Bundle (excluding data) < 500 KB. |
| NFR-6 Security | Render all user text (notes, org name, imported JSON) with `textContent` only, never `innerHTML`. Reject files > 2 MB. Keep dependencies pinned. SRI is unneeded because dependencies are vendored. |
| NFR-7 Maintainability | `scoring.js` and the mapper logic are pure and unit-tested. Schemas are enforced in CI. |
| NFR-8 i18n | English first. Keep all strings in JSON or a strings module so that translation (for example Swedish or German) is possible later. |
| NFR-9 Licensing | **Code: Apache-2.0** (`LICENSE`, plus a `NOTICE` file). **ENISA-derived content: CC BY 4.0** (`data/LICENSE-CONTENT.md`). Third-party notices (Chart.js, MIT) are included. The authored rubrics and Red Hat mappings (`redhat-solutions.json`) follow the Apache-2.0 code licence (OQ-10 resolved). **No Red Hat branding** (no logos, no Red Hat Design System, no Red Hat colours or fonts). Product names are used only to identify products (§1.3b). |

---

## 6. Scoring Definitions

```
applicable(q)      = response exists AND not N/A
domainScore(d)     = mean(score(q) for applicable answered q in d)        # null if none
overall            = Σ(weight_d · domainScore_d) / Σ(weight_d)  over non-null domains
gap(q)             = max(0, target − score(q))
productRank(p)     = ( count(gaps mapped to p), Σ gap(q) for those gaps )  # sort desc, lexicographic
```
Targets default to Important = 2.5 and Essential = 3.0. **Confirmed by the owner.**

---

## 7. Content Requirements

- **C-1** Questions are derived from the ENISA guide's **sections** (about 52 sections in 13 chapters, 154 numbered requirements). Default: **one question per section** (about 52), grouped by chapter. A "Quick" mode of about 25 questions, one to three per chapter, is a P2 option (OQ-7). Each question cites its Annex section (for example `6.6.1`) and each Annex requirement (a)–(j) is covered by at least one question.
- **C-1a** `auditEvidence` and guidance reuse the ENISA text, **with visible attribution** (decision confirmed): each question shows "Source: ENISA Technical Implementation Guidance v1.0 (June 2025), section X.Y" with a link, and the reports and `README` carry the same notice.
- **C-1c** **Maturity rubrics (0–4) are our own authored content.** The ENISA text defines requirements and evidence, not maturity levels. Rubric writing is the biggest content effort and needs SME review.
- **C-1b** The guide says it is advisory and that evidence lists are indicative. The UI must not present them as a legal checklist.
- **C-2** Every question has a 5-level rubric whose levels are distinct and observable. It also has 2–5 audit-evidence items and a `controlCategory`.
- **C-3** Each solution entry has a verified product name, a capability list and an evidence list, all reviewed by Red Hat product owners.
- **C-4** A content-review checklist is run before each release: wording is neutral, ENISA references are correct, and product claims are current.

## 7a. Structured content sources (research result)

A machine-readable version of the ENISA guidance already exists, so we should not scrape the PDF first.

| Source | What it gives us | Assessment |
|---|---|---|
| **CISO Assistant community library** `annex-nis2-regulation--2024-2690-with-technical-implementation-guidance-by-enisa.yaml` (github.com/intuitem/ciso-assistant-community, `backend/library/libraries/`) | I downloaded and parsed it. It is the **same ENISA v1.0 (June 2025) content**: 439 requirement nodes (351 assessable, down to sub-points such as `1.1.1.a`), hierarchical `ref_id`s, official requirement text, **159 nodes with ENISA guidance (`annotation`) and 159 with examples of evidence (`typical_evidence`)**, and translations (de, fr, es, cs, it). | **Best bootstrap.** Caveats: the evidence count differs from the 198 blocks I counted in the PDF (it is structured differently), sub-point names are informal summaries by intuitem, and the licence needs confirming (OQ-8). |
| Same repo: `mapping-annex-technical-and-methodological-requirements-nis2-and-iso27001-2022.yaml` and `...-and-nist-csf-2.0.yaml` | ENISA-to-ISO 27001:2022 and NIST CSF 2.0 crosswalks | Optional `standardRefs` (NIS-008, P2). |
| ENISA publication page (enisa.europa.eu/publications/nis2-technical-implementation-guidance) | The authoritative PDF, and possibly a mapping workbook. | The source of record. Cite it. Check whether a machine-readable download exists. |
| EUR-Lex (CELEX 32024R2690) | The official regulation text | Cross-check for requirement wording. |
| Other GitHub projects found via search (for example an EU GRC data model) | Unverified leads. | Do not depend on them. |

**Approach (revised after the licence check, §7b):** parse the **ENISA PDF** (CC BY 4.0) with a one-off script (NIS-006) into our intermediate JSON. Use the CISO Assistant file only as a **local cross-check** of structure, section IDs and counts. It is not copied into the repo. The output `nis2-assessment.json` is our own file. Questions and rubrics are authored by us. Requirement text, guidance and evidence are carried over from ENISA with attribution.

## 7b. Licence findings

| Material | Terms | Consequence |
|---|---|---|
| **ENISA Technical Implementation Guidance v1.0** (the PDF in this folder) | Copyright notice in the document: "© European Union Agency for Cybersecurity (ENISA), 2025. Unless otherwise noted, the reuse of this document is authorised under the **Creative Commons Attribution 4.0 International (CC BY 4.0)** licence… provided appropriate credit is given and any changes are indicated." Its legal notice adds: "All references to it or its use as a whole or in part must mention ENISA as its source." Third-party sources quoted in it keep their own rights. | **Reuse is allowed, including commercial and adapted use.** Obligations: credit ENISA, link the licence, state that the text was changed or adapted, and do not imply ENISA endorsement. |
| **Regulation (EU) 2024/2690 Annex text** | EU legislation. EUR-Lex and the Commission's reuse policy (Decision 2011/833/EU) allow reuse. | Free to reuse. Cite the CELEX number. The authentic version is the Official Journal. |
| **CISO Assistant repository** | `LICENSE.md` says that everything outside `enterprise/` is **AGPLv3** (the `enterprise/` directory is a commercial licence). The library YAML names "European Commission + ENISA" as copyright holder but sits in an AGPLv3 repository, and the sub-point names are intuitem's own summaries. I found no separate licence for the library files. | **Unclear, so do not copy it.** Copying could pull AGPL obligations into this repository. The underlying text is CC BY from ENISA anyway, so we lose nothing by parsing the PDF. |
| ENISA-to-ISO/NIST crosswalks from CISO Assistant | Same AGPL uncertainty. | Do not import. Reference ISO and NIST identifiers ourselves, or use ENISA's own mapping if published (NIS-008, P2). |
| NIST CSF 2.0 and ISO identifiers | NIST content is public. ISO standards are copyrighted, but citing control identifiers is fine. Do not copy ISO text. | Identifiers only. |

**Required attribution (put in the README, footer, evidence drawer and every report):**
> Requirement, guidance and evidence text is adapted from *ENISA, Technical Implementation Guidance on Commission Implementing Regulation (EU) 2024/2690, version 1.0, June 2025* © European Union Agency for Cybersecurity (ENISA), 2025, licensed under CC BY 4.0 (https://creativecommons.org/licenses/by/4.0/). Text has been shortened and reformatted. ENISA does not endorse this tool.

The repository's code licence is **Apache-2.0** (decided). It is separate from the content licence. Put the ENISA-derived data under a `data/LICENSE-CONTENT.md` that states CC BY 4.0, so the code licence does not misdescribe the content. Apache-2.0 is compatible with bundling MIT-licensed Chart.js. Keep Chart.js's licence text in `vendor/`. Apache-2.0 does not grant any right to use Red Hat trademarks, so keep Red Hat names and logos out of the licence grant (§1.3b).

> [!NOTE]
> This is a good-faith reading of the licence texts, not legal advice. Have the repository owner confirm before publishing.

> [!WARNING]
> **Regulatory scope.** The ENISA guidance is legally tied to eight entity types. The tool serves all sectors, so the UI states clearly that for other entities this is a voluntary good-practice benchmark (NIS-062).

> [!WARNING]
> **Product names (research result).** Web research (see [RESEARCH_REDHAT_MAPPING.md](RESEARCH_REDHAT_MAPPING.md) §1) confirmed Lightwell (Red Hat and IBM), Trusted Profile Analyzer, Trusted Artifact Signer, the Compliance Operator, RHACS, EDA, Keycloak and IdM. It also found problems in the background files: "RHTAP" has been renamed and repackaged (Trusted Application Pipeline, Advanced Developer Suite), "Lightspeed" is an AI assistant and not a compliance product (the compliance service is **Insights**), `.rhlw` is unverified, and **no dedicated NIS2 profile** in the Compliance Operator was confirmed. A Red Hat product owner must still sign off every claim before release.

---

## 8. Quality, Testing and Release

- **Unit tests**: scoring, gap ranking, mapper aggregation, import validation and migration.
- **Schema/data tests**: JSON Schema validation, no orphan mappings, stable IDs, neutrality lint (the bank has no product names), every question has a rubric and evidence.
- **Privacy test**: a headless browser run asserts that no external requests are made.
- **E2E (Playwright)**: complete the sample assessment, export, import, view Tab 3, export the playbook.
- **Accessibility**: automated axe checks plus a manual keyboard pass.
- **Release**: semantic versioning. Data files and schemas are versioned and listed in a CHANGELOG. The exported JSON carries both versions so that old reports remain readable (migration notes per release).

---

## 9. Acceptance Criteria (Release 1.0)

1. A user can complete the full survey, see the radar chart and gap list, and export a valid JSON report with no network access.
2. Re-importing that JSON restores the state exactly. Importing a second file shows a baseline overlay.
3. Uploading the same JSON into Tab 3 on a fresh page yields a ranked reference stack, and the ecosystem and out-of-scope panels are populated.
4. A Markdown playbook and a printable PDF report can be generated.
5. Changing a question or a mapping in the JSON, with no code change, is reflected in the UI. Schema CI passes.
6. The runtime network test, the accessibility checks and the E2E suite are green. Product claims are signed off by Red Hat owners.
7. The app deploys from both the GitHub Pages workflow and the OpenShift container image.

---

## 10. Open Questions

| # | Question | Impact |
|---|---|---|
| ~~OQ-1~~ | **Resolved.** Reference is the GitHub Pages site. See header and §2.2. | |
| ~~OQ-2~~ | **Resolved.** No existing tool. Tab 3 is the Red Hat tool. | |
| ~~OQ-3~~ | **Resolved:** all sectors (§1.3a). Targets confirmed: Essential 3.0, Important 2.5. | |
| ~~OQ-7~~ | **Resolved.** Full bank first, Quick mode later. | |
| ~~OQ-8~~ | **Resolved (§7b).** The ENISA PDF is under **CC BY 4.0**, so reuse with attribution is allowed. The CISO Assistant file is **not** used as a copied source. The content is parsed from the PDF. | |
| ~~OQ-10~~ | **Resolved.** Red Hat mapping data (`redhat-solutions.json`) uses Apache-2.0, same as the code. | |
| ~~OQ-9~~ | **Resolved (assumed yes).** Mappings show a "proposed / verified" badge until the owner signs off. | |
| ~~OQ-4~~ | **Resolved:** yes, it runs from `file://` (§2.5). | |
| ~~OQ-5~~ | **Resolved.** No Red Hat branding. Product names may be used. Hosting is GitHub Pages (public repository). | |
| ~~OQ-6~~ | **Resolved.** The user owns the Red Hat claims. Sign-off (NIS-083) is theirs. Cadence still to be set (NIS-047). | |
