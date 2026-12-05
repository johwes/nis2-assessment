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

### Added (NIS-084)

- `docs/user-guide.md`: end-user guide (Tabs 1–3, scoring, export /
  import / baseline / share link, sample, reports, accessibility, legal
  notices, troubleshooting).
- `docs/content-maintenance.md`: SA guide — add a question and a mapping
  from the docs alone (field rules, neutrality check, regenerate +
  validate + commit flow, pre-push checklist, worked example).
- `docs/schema-reference.md`: field reference for all four schemas
  (assessment, export, solutions, claims), generated bundles, and the
  version lookup table.
- `CHANGELOG.md` (this file) and `tests/docs.test.js` covering the
  acceptance criterion “an SA can add a question and a mapping from the
  docs alone”.

## [0.1.0] — 2026-12-05 (pre-1.0; Release 1.0 waits on NIS-083 + NIS-085)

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
