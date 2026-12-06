# Changelog

All notable changes to this project. Versioning follows semver:

- **App** (`package.json`): `major.minor.patch`.
- **Data contracts** (`schemaVersion`, `exportVersion`, `catalogVersion`,
  `registryVersion` in `data/*.json` + `schemas/*.schema.json`): semver
  each. Adding a question, mapping or solution bumps the touched file's
  **minor**; renaming or deleting a stable id bumps its **major** and
  needs an owner decision first (ids are immutable join keys for saved
  reports). Patch = wording-only fixes.
- Import compatibility for the export contract is defined in
  [`docs/export-versioning.md`](docs/export-versioning.md): same
  major+minor imports silently, minor drift warns, major mismatch is
  rejected (non-destructive).

## [Unreleased]

## [1.0.1] — 2026-12-06

### Fixed

- **Team instance answer routing (`js/app.js`)**: answering questions inside a newly created team instance (`+ Add team instance`) now writes directly to that instance's `responses` bucket and re-merges top-level `currentResponses`, so Tab 2 charts, Tab 3 gap mapping, and **Export JSON** all reflect the team's answers instead of reading an empty bucket.
- **Team instance persistence (`js/state.js`, `js/app.js`)**: `localStorage` autosave/restore and **New / Clear** now preserve and reset `profileInstances` and `mergeStrategy` cleanly across page reloads.

### Added

- Collapsible in-app **How to use this tool** quick guide (`index.html`, hidden in print) and updated `docs/user-guide.md` for team profiles, filters, multi-team merge, and Reality Check.

## [1.0.0] — 2026-12-06 (Release 1.0)

First production release following human SME and Red Hat owner sign-off (`NIS-083`) and full Release 1.0 acceptance verification (`NIS-085`).

### Added

- **53-question ENISA NIS2 maturity bank (`1.4.0`)**: 13 chapters aligned to ENISA Technical Implementation Guidance v1.0 (June 2025) with concrete 0–4 rubrics, plain-English guidance (including EU CRA vs. community OSS due-diligence notes), audit evidence, ISO/IEC 27001:2022 + NIST CSF 2.0 `standardRefs`, and 212 Reality Check litmus checks (`NIS-017`, `NIS-092a`, `NIS-092b`).
- **Role-based team profiles & multi-team merge (`1.3.0` export contract)**: 6 team profiles, multi-instance scoring, "Don't know / Needs follow-up" tracking, weakest-link (`min`) and `mean` merge, dynamic-axis radar + bar-chart fallback, and scoped Markdown/PDF reports (`NIS-090`, `NIS-091`).
- **Red Hat Gap-Mapper & verified solution catalogue (`1.2.0`)**: 14 owner-verified Red Hat solutions (including Red Hat Lightspeed formerly Insights, Red Hat Lightwell Validated/Remediated/Predisclosure tiers, Red Hat Hardened Images GA, and Red Hat Trusted Libraries Python GA) and 53 control mappings maintaining >60% honest non-Red-Hat (`out_of_scope` / `ecosystem_only`) coverage (`NIS-083`).
- **Offline, privacy-preserving runtime**: strict CSP (`default-src 'self'`), zero runtime network calls, `file://` local execution, `textContent`-only rendering, WCAG 2.2 AA accessibility, GitHub Pages workflow, and non-root OpenShift `Containerfile`.
- **Documentation (`NIS-084`)**: `docs/user-guide.md`, `docs/content-maintenance.md`, `docs/schema-reference.md`, and `CHANGELOG.md`.

### Data contracts

- `data/nis2-assessment.json`: `schemaVersion: "1.4.0"`
- `schemas/export.schema.json`: `exportVersion: "1.3.0"`
- `data/redhat-solutions.json`: `catalogVersion: "1.2.0"` (all 14 solutions & 53 mappings `status: "verified"`)
- `data/redhat-claims.json`: `registryVersion: "1.0.0"` (all 14 entries `status: "verified"`, next quarterly review `2027-03-06`)

## [0.1.0] — 2026-12-05 (pre-1.0)

Pre-1.0 snapshot. Data contracts at the versions below; code ships the
full survey, mapper, reports and offline/Pages/Containerfile support.
Product claims and the question bank await human sign-off (NIS-083).

### Data contracts

- Assessment bank `schemaVersion` **1.2.0**: 13 chapters, 53 questions
  (one per ENISA section), 0–4 rubrics, 2–5 evidence items per question,
  `controlCategory` split, ISO 27001:2022 + NIST CSF 2.0 `standardRefs`
  identifiers (NIS-008/010).
- Export contract `exportVersion` **1.2.0**: `exportVersion`,
  `assessmentSchemaVersion`, `exportedAt`, `metadata`, `responses`,
  optional informational `computed`; 2 MB cap; minor-drift warning,
  major-mismatch rejection (NIS-031/032/035).
- Solutions catalogue `catalogVersion` **1.2.0**,
  `compatibleAssessmentSchema` **1.x**: 14 solutions, 53 mappings, all
  `proposed`, lifecycle labels `ga`/`preview`/`emerging`
  (NIS-040/041/046).
- Claims registry `registryVersion` **1.0.0** (`catalogVersion` 1.2.0):
  quarterly cadence, next review 2027-03-05 (NIS-047).

### App milestones in this snapshot

- M0 foundations: scaffold + `build:data`, schemas, CI, vendored
  Chart.js 4.6.2, ENISA parse, licence/attribution, branding lint,
  reference review, `standardRefs` (NIS-001–011 except human items).
- M1 survey + scoring + state: Tabs 1–2, 0–4 renderer, classification
  targets, N/A, progress, scoring/radar/overview/chart alternative,
  autosave, export/import/baseline/share, versioning (NIS-012–035).
- M2 mapper + playbook: mapper core + Tab 3 + ecosystem/out-of-scope
  panels + compatibility check + Markdown playbook + print
  (NIS-040–051).
- M3 reporting/hosting: print stylesheet, Markdown report,
  applicability/disclaimer, sample, CSP/no-requests test, `file://`
  support + `gate`, README deploy docs, Pages workflow, Containerfile,
  E2E, a11y audit, security review (NIS-060–082).

## Links

- Spec: `SPEC.md` (§3 data contracts, §6 scoring, §7b licences,
  §2.5 hosting).
- Backlog: `BACKLOG.md` (NIS-084 this change; NIS-083 human sign-off
  still open; NIS-085 tags Release 1.0).
- Migration notes per export version:
  [`docs/export-versioning.md`](docs/export-versioning.md).
