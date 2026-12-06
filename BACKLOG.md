# Backlog: NIS2 Maturity Survey & Red Hat Gap-Mapper

Companion to [SPEC.md](SPEC.md). Size: S ≤ 1 day, M ≈ 2–3 days, L ≈ 4–5 days. Priority: P0 = MVP, P1 = release 1.0, P2 = later.

## How this file is used by the Ralph loop
- A task is a table row starting with `[ ]` (open) or `[x]` (done). The loop picks the **first open, unblocked row in milestone order** (M0, M1, M2, M3), P0 before P1 before P2 inside an epic, and respects the dependency diagram below.
- Rows marked **(HUMAN)** need a person (decisions, sign-off). The agent must skip them and never tick them.
- A row is ticked only when its acceptance criteria are met and tests pass. If a task is blocked, the agent adds a line under "Blocked / notes" at the bottom instead of ticking it.

## Milestones
| Milestone | Outcome | Epics |
|---|---|---|
| **M0 Foundations** | Repo, schemas, CI, decisions closed | E0 |
| **M1 Survey MVP** | Neutral survey, chart, export, runs offline | E1, E2, E3 |
| **M2 Red Hat Tool** | Tab 3 consumes a report, playbook export | E4, E5 |
| **M3 Release 1.0** | Reports, demo, hosting, accessibility, content sign-off | E6, E7, E8 |
| **M4 Role Profiles** | Team-scoped profiles, multi-instance merge/export, "Don't know" state | E9 |

```mermaid
flowchart LR
  E0 --> E1 --> E2 --> E3
  E1 --> E4
  E3 --> E4 --> E5
  E3 --> E6
  E5 --> E8
  E6 --> E7 --> E8
  E3 --> E9
  E5 --> E9
  E6 --> E9
```

---

## E0: Foundations & Decisions (M0)
| ID | Task | Pri | Size | Acceptance criteria |
|---|---|---|---|---|
| [x] NIS-001 | **(HUMAN)** Close remaining open questions | P0 | S | Done: OQ-5 resolved (no Red Hat branding, product names allowed, GitHub Pages). OQ-10 resolved (Apache-2.0). |
| [x] NIS-002 | Repo scaffold per SPEC §2.3, `package.json`, `build:data` generator, licence and README | P0 | S | Layout matches SPEC §2.3. `package.json` defines `build:data` (generating `data/generated/*.js` from `data/*.json` per SPEC §2.5). Apache-2.0 `LICENSE`, `NOTICE` and `README.md` are present. |
| [x] NIS-003 | Author JSON Schemas (assessment, export, solutions) | P0 | M | Schemas in `schemas/` match SPEC §3 (including `lifecycle`, `status`, `confidence` in `solutions.schema.json`). Valid and invalid fixtures are tested via `node --test`. |
| [x] NIS-004 | CI pipeline and npm scripts: `lint`, `test`, schema validation, `data/generated` sync check | P0 | S | `npm test`, `npm run lint` and `npm run build:data` work locally and in CI on every PR. Failures block merge. |
| [x] NIS-005 | Vendor Chart.js 4.x | P0 | S | Pinned `vendor/chart.umd.min.js` with Chart.js's MIT licence text in `vendor/`. No runtime CDN reference. |
| [x] NIS-006 | Parse the ENISA PDF (CC BY 4.0) into structured content | P0 | M | A script in `content-src/` converts `pdftotext` output into our intermediate JSON (sections, requirements, guidance, evidence, ref IDs). Counts match the PDF (about 52 sections, 154 numbered requirements, 198 evidence blocks). If a local CISO Assistant YAML is present, use it only as an uncommitted cross-check (never copy it into the repo). `content-src/PROVENANCE.md` records the source, version and licence. |
| [x] NIS-009 | Licence and attribution package | P0 | S | `data/LICENSE-CONTENT.md` (CC BY 4.0, ENISA) and the attribution text from SPEC §7b in `README.md` and a shared strings module for UI footer, evidence drawer and reports. `vendor/` keeps Chart.js's MIT licence text. (Owner legal review happens in NIS-083.) |
| [x] NIS-001b | Add the independence and trademark notice (SPEC §1.3b) and branding lint check | P0 | S | The notice text appears in `README.md` and the shared strings module (rendered in footer and reports when built). A lint check in `npm run lint` fails if Red Hat logos or brand assets exist in the repo. |
| [x] NIS-007 | Review the reference site (`index.html`, `style.css`, `app.js`) for reusable patterns | P1 | S | A short note lists what to reuse (layout, print report, radar styling) and what to change (CDN, 7 dimensions, results logic). Skip cleanly if offline. |
| [x] NIS-008 | Add ISO 27001:2022 and NIST CSF 2.0 identifiers per question (own mapping or ENISA's, not copied from CISO Assistant) | P2 | M | `standardRefs` shown in the evidence drawer. Sources are recorded. No ISO text is reproduced. |

## E1: Neutral Assessment Content & Renderer (M1)
| ID | Task | Pri | Size | Acceptance criteria |
|---|---|---|---|---|
| [x] NIS-010 | Author `nis2-assessment.json`: 13 chapters, about 52 questions (one per ENISA section) from the NIS-006 output | P0 | L | Meets SPEC C-1, C-1a and C-2. Each question cites its Annex section, has a 5-level rubric, evidence taken from the ENISA examples, and `controlCategory`. `npm run build:data`, schema validation and neutrality lint pass. (SME sign-off happens in NIS-083.) |
| [x] NIS-011 | Neutrality lint test | P0 | S | CI fails if the bank contains a configurable list of vendor and product terms. |
| [x] NIS-012 | App shell: tabs, CSS tokens, responsive layout | P0 | M | 3 tabs, keyboard navigable. Tab 3 is a placeholder. |
| [x] NIS-013 | Question renderer: 0–4 selector, rubric text, notes, evidence drawer | P0 | M | FR-A1 and FR-A2. Built with `textContent` only. |
| [x] NIS-014 | Metadata form and entity classification, targets | P0 | S | FR-A3. Changing the classification updates the default target. |
| [x] NIS-015 | N/A with justification | P1 | S | FR-A6. N/A answers are excluded from scores and shown in the report. |
| [x] NIS-016 | Progress indicators | P1 | S | FR-A5. Per-chapter and overall completion is shown. |
| [x] NIS-017 | Concrete control-specific 0–4 rubrics, ENISA guidance in drawer, and clean `auditEvidence` | P1 | M | All 53 questions carry control-specific 0–4 rubrics (no generic template; level 3 anchored to ENISA), 1–5 concise ENISA-derived `guidance` bullets rendered in the expandable drawer via `textContent`, and no clipped `auditEvidence` fragments. Schema, neutrality lint and tests pass. |

## E2: Scoring & Visualisation (M1)
| ID | Task | Pri | Size | Acceptance criteria |
|---|---|---|---|---|
| [x] NIS-020 | `scoring.js` pure functions | P0 | M | SPEC §6. Unit tests cover empty, partial, N/A and weighted cases. |
| [x] NIS-021 | 13-axis radar chart: current and target | P0 | M | FR-S3. Updates live. |
| [x] NIS-022 | Overview tab: score table and ranked gap list | P0 | S | FR-S2. Sorted by gap. Links back to the question. |
| [x] NIS-023 | Accessible chart alternative | P1 | S | The data table is available to screen readers. axe passes. |

## E3: State, Export & Import (M1)
| ID | Task | Pri | Size | Acceptance criteria |
|---|---|---|---|---|
| [x] NIS-030 | `localStorage` autosave and "New / Clear" | P0 | S | FR-A4. State survives reload. Clear asks for confirmation. |
| [x] NIS-031 | Export JSON per contract §3.2 | P0 | S | FR-I1. Validates against the export schema. Filename pattern is respected. |
| [x] NIS-032 | Import with validation | P0 | M | FR-I2. Non-destructive on error. Handles unknown IDs and version mismatch per spec. 2 MB limit. |
| [x] NIS-033 | Baseline import and radar overlay with deltas | P1 | M | FR-I3. A previous polygon and a per-domain delta are shown. |
| [x] NIS-034 | URL-hash share link | P2 | M | FR-I4. Read-only. A size warning is shown for large states. |
| [x] NIS-035 | Export versioning and migration notes | P1 | S | An older minor version imports with a warning. A major mismatch is rejected. |

## E4: Red Hat Solutions Overlay (M2)
| ID | Task | Pri | Size | Acceptance criteria |
|---|---|---|---|---|
| [x] NIS-040 | Author `redhat-solutions.json` catalogue from [RESEARCH_REDHAT_MAPPING.md](RESEARCH_REDHAT_MAPPING.md) §2 | P0 | L | 14 entries (Lightwell, Trusted Libraries, Hardened Images, Trusted Software Supply Chain, Quay, RHEL, Insights, Satellite, OpenShift, RHACS, AAP/EDA, IdM, Keycloak, Confidential Containers), each with capabilities, evidence, integrations, `lifecycle` and `status: "proposed"`. `docsUrl` may be omitted until human review. Schema validation and `build:data` pass. (Owner verification happens in NIS-083.) |
| [x] NIS-041 | Author `questionMappings` for every question from the research §3 map | P0 | M | Every question maps to `redhat_core`, `redhat_plus_ecosystem`, `ecosystem_only` or `out_of_scope`, with `confidence` and `status` (`proposed` or `verified`). CI checks for orphans and gaps. About 60% should be `out_of_scope` or `ecosystem_only`. |
| [x] NIS-046 | Visible "proposed / verified" badge and lifecycle (GA / preview) labels in Tab 3 | P1 | S | Unverified mappings are labelled. A filter can hide them. |
| [x] NIS-047 | Claims registry and quarterly re-validation process | P1 | S | Each product claim has a date and a source URL. A checklist for re-checking names (for example RHTAP renaming) is documented. |
| [x] NIS-042 | `redhat-mapper.js` core logic (pure) | P0 | M | Gap detection (FR-R2) and product ranking (FR-R3). Unit tests include ties and N/A. |
| [x] NIS-043 | Tab 3 UI: input source, ranked stack, per-gap cards | P0 | L | FR-R1, R3 and R4. Works standalone through upload. Never leaks into Tabs 1-2. |
| [x] NIS-044 | Ecosystem and out-of-scope panels, coverage summary | P0 | M | FR-R5 and R6. Always visible when applicable gaps exist. |
| [x] NIS-045 | Catalogue and assessment compatibility check | P1 | S | A warning is shown for a version mismatch and for unmapped questions. |

## E5: Playbook Export (M2)
| ID | Task | Pri | Size | Acceptance criteria |
|---|---|---|---|---|
| [x] NIS-050 | Gap-to-Solution Playbook (Markdown) | P0 | M | FR-R7. Includes weak domains, mapped capabilities, shared-responsibility boundaries and a customer-confirmation note. |
| [x] NIS-051 | Playbook print stylesheet | P1 | S | Clean PDF through browser print. |

## E6: Executive Reporting (M3)
| ID | Task | Pri | Size | Acceptance criteria |
|---|---|---|---|---|
| [x] NIS-060 | Print stylesheet: chart, table, gaps, evidence | P1 | M | FR-P1. Navigation is hidden. Page breaks are sensible. The chart prints in colour and in greyscale. |
| [x] NIS-061 | Markdown report export | P1 | S | FR-P2. Content mirrors the printed report. |
| [x] NIS-062 | Applicability statement and disclaimer | P0 | S | States that the ENISA guide is legally tied to eight entity types and is voluntary good practice for other sectors, that national law and authority take precedence, and that the result is an indicative self-assessment. Appears in the app and in every report. |

## E7: Demo, Offline & Hosting (M3)
| ID | Task | Pri | Size | Acceptance criteria |
|---|---|---|---|---|
| [x] NIS-070 | Sample assessment and "Load Sample" button | P1 | S | FR-C1. Realistic mid-maturity data. Confirmation before overwrite. |
| [x] NIS-071 | Strict CSP and the no-external-requests test | P0 | M | NFR-1. Playwright asserts zero cross-origin requests. |
| [x] NIS-072 | Verify `file://` local-run support per SPEC §2.5 and wire `npm run gate` | P0 | M | After a fresh `git clone`, double-clicking `index.html` works in Chromium/Firefox/WebKit with no server and no network. Playwright runs E2E against both `file://` and a static server. `npm run gate` (`lint && test && build:data && git diff --exit-code data/generated && test:e2e`) passes. |
| [x] NIS-075 | README: "Run locally" and "Deploy your own" instructions | P1 | S | Covers `file://`, `python3 -m http.server`, the localStorage caveat and the Pages fork steps. |
| [x] NIS-073 | GitHub Pages workflow | P0 | S | Tests run first, then it deploys on merge to main. Relative paths work under `/<repo>/`. |
| [x] NIS-074 | Containerfile (`ubi9/httpd-24`) and OpenShift deploy notes | P1 | M | The image runs as non-root and serves the app. Notes include a Route or Deployment example. |

## E8: Quality & Release (M3)
| ID | Task | Pri | Size | Acceptance criteria |
|---|---|---|---|---|
| [x] NIS-080 | E2E suite (Playwright) | P0 | M | Sample, export, import, Tab 3 and playbook flows are green. |
| [x] NIS-081 | Accessibility audit (axe and manual keyboard pass) | P1 | M | WCAG 2.2 AA with no critical issues. |
| [x] NIS-082 | Security review of import and rendering | P1 | S | No `innerHTML` with user data. Fuzz tests on malformed JSON pass. |
| [x] NIS-083 | **(HUMAN)** Content review and sign-off | P0 | M | An SME signs off the question bank. A Red Hat owner signs off the product claims (SPEC C-4). *(Signed off by owner 2026-12-06.)* |
| [x] NIS-084 | Docs: user guide, SA content-maintenance guide, schema reference, CHANGELOG | P1 | M | An SA can add a question and a mapping from the docs alone. |
| [x] NIS-085 | Release 1.0 tag | P0 | S | All SPEC §9 criteria are met. *(Tagged `v1.0.0` 2026-12-06.)* |

## E9: Role-Based Profiles & Multi-Team Merge (M4)
| ID | Task | Pri | Size | Acceptance criteria |
|---|---|---|---|---|
| [x] NIS-090 | Role profiles data model, Tab 1 filter/instances, "Don't know" state & v1.3.0 multi-instance export/import | P1 | M | Follows [docs/profiles-prototype-spec.md](docs/profiles-prototype-spec.md) §§1–5, 7–8. Amend `SPEC.md` §3.1/§3.2; add optional `profiles` + per-question `tags` to `schemas/assessment.schema.json` (`1.3.0`) and `content-src/profiles.js` (100% coverage of all 53 questions across 6 team profiles + `technical-controls`, vendor-neutral); add optional `profileInstances` + `mergeStrategy` and two `$defs` (`response` without `unknown`, `instanceResponse` with `unknown`) to `schemas/export.schema.json` (`1.3.0`); rebuild `data/generated/*`; add Tab 1 `#profile-controls` (profile/instance selector, "+ Add team instance", multi-tag checkboxes, read-only Merged guard with "Answer as…" prompt) + "Don't know / Needs follow-up" toggle; implement weakest-link `min` (default) + `mean` merge with per-instance note truncation cap, N/A/unknown merge rules, strict `instanceId`-matched import merge, and full-bundle / single-instance export (never emitting `unknown` in top-level `responses`). Unit, schema, neutrality, and sync tests pass. |
| [x] NIS-091 | Per-instance & Merged views across Tab 2, Tab 3, dynamic-axis radar / bar fallback & reports | P1 | M | Depends on NIS-090; follows [docs/profiles-prototype-spec.md](docs/profiles-prototype-spec.md) §§6–8. Tab 2 and Tab 3 add a Merged vs. Single Instance view switcher + `mergeStrategy` toggle (`weakest-link` / `mean`); radar plots 13 axes for Merged/Full, dynamic in-scope axes for single-profile views with ≥3 chapters, and falls back to a horizontal bar chart (`0–4` + target) when <3 chapters are in scope, with partial-chapter coverage (`X/Y in profile · X/Z overall`) in tooltips and accessible data table; Tab 2 shows divergence indicators on overlapping questions and an "Open / Needs Follow-Up" panel for unresolved `unknown` items; Tab 3 scopes ranked stack, gap cards, and playbook to the active view; mandatory scope + `mergeStrategy` banners appear on screen, in print/PDF, and in Markdown reports/playbooks; URL-hash share links encode merged view + active profile ID only. Unit, a11y, lint, and E2E tests pass. |
| [x] NIS-092a | Collapsed "Help me score this" Reality Check + offline AI prompt (framework, UI & 4 pilot questions) | P1 | M | Follows [docs/scoring-helper-prototype-spec.md](docs/scoring-helper-prototype-spec.md) §§1–5. Add optional `selfCheck` (`baseline[3]` + `optimised[1]`) to `schemas/assessment.schema.json` (`1.4.0`) and `content-src/self-checks.js` for the 4 pilot questions (`5-1`, `4-2`, `6-6`, `11-3`) verbatim from [docs/scoring-helper-checks-catalog.md](docs/scoring-helper-checks-catalog.md); wire into `content-src/author-assessment.js`, rebuild `data/nis2-assessment.json` & `data/generated/nis2-assessment.js`, and add `selfCheck` to neutrality lint; render collapsed `<details class="nis2-score-helper">` directly under the prompt / above the `0–4` radios (updating `tests/assessment-ui.test.js` to select `.nis2-evidence` by class) with deterministic suggestion rules (Apply enabled only when `b >= 1` and editable; disabled at `b = 0`, in `N/A`, and in read-only/Merged views; `o=1, b<3` guardrail; ephemeral ticks only) + `"Copy discussion prompt (offline, nothing is sent)"` button (excluding current score, org name, and notes) + unified `css/layout.css` styling (`1.5rem` checkboxes) + hidden in `css/print.css`. Unit, a11y, neutrality, sync, and E2E tests pass. |
| [x] NIS-092b | Populate Reality Check `selfCheck` for remaining 49 questions from reviewed catalog | P1 | M | Depends on NIS-092a. Convert the remaining 49 reviewed questions from [docs/scoring-helper-checks-catalog.md](docs/scoring-helper-checks-catalog.md) into `content-src/self-checks.js` (so all 53 questions × 4 checks = 212 checks are present, plain text, vendor-neutral), rebuild `data/nis2-assessment.json` & `data/generated/nis2-assessment.js`, and add a mechanical test verifying all 53 questions carry `baseline[3]` + `optimised[1]`, `>= 20` chars, zero neutrality hits, and `check:sync` passes. |

## Later
- Quick mode (about 25 questions): confirmed as **after** the full bank.
- Sector-specific question packs for non-2024/2690 entities.
- Integration with an external Red Hat tool's import API (if a separate tool is ever built).
- Trend charts across more than two assessments.

## Suggested first sprint
NIS-001, 002, 003, 004, 005, 010 (start), 012, 020, 031.


## Blocked / notes
_(The agent appends dated one-line notes here when a task is blocked or a decision is needed.)_
- 2026-12-05: NIS-008 deferred (P2) — needs NIS-010 bank (done) and NIS-013 evidence drawer for `standardRefs` display; revisit after NIS-013.
- 2026-12-05: NIS-085 blocked — Release 1.0 tag waits on (HUMAN) NIS-083 sign-off (SPEC §9 criterion 6, C-3/C-4); do not tag until SME + Red Hat owner sign-off recorded.
