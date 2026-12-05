# Export versioning and migration notes (NIS-035)

Contract: SPEC section 3.2 (`exportVersion`, `assessmentSchemaVersion`,
`exportedAt`, `metadata`, `responses`, optional `computed`).

## Policy

- Versions are semver (`major.minor.patch`).
- Same `major`, same `minor` (patch drift only, e.g. `1.2.0` vs `1.2.1`):
  accepted silently.
- Same `major`, different `minor` (e.g. `1.1.0` vs supported `1.2.0`,
  older or newer): accepted **with a warning**. The warning names both
  versions and carries the migration note below. Scores are always
  recomputed from `responses`; `computed` is ignored.
- Different `major` (e.g. `2.0.0` or `0.9.0` vs supported `1.2.0`):
  **rejected** with a readable error. The current answers are left
  unchanged (non-destructive, FR-I2).
- Malformed or missing `exportVersion`: rejected.
- Unknown question IDs: reported as warnings and ignored (forward
  compatibility with newer banks). Dropped IDs never block an import.

Runtime rule lives in `js/state.js` (`checkExportVersion`,
`migrationNoteForVersion`, `importFromText`). It is pure, dependency-free
and works from `file://` (SPEC 2.5).

## Supported version

- Supported `exportVersion`: `1.3.0` (`EXPORT_VERSION` in `js/state.js`).
- Assessment bank `schemaVersion`: `1.3.0` (`data/nis2-assessment.json`).

## Migration notes

- `1.0.x` — Initial interchange format (SPEC 3.2): `exportVersion`,
  `assessmentSchemaVersion`, `exportedAt`, `metadata`, `responses` and
  optional `computed`. Imports with a warning; unknown question IDs are
  ignored and scores are recomputed from responses. No file change needed.
- `1.1.x` — Same contract, minor revision. Imports with a warning; same
  handling as `1.0.x`.
- `1.2.x` — Same contract. Imports with a warning (older minor); unknown IDs
  are ignored and scores are recomputed. Top-level `responses` never carried
  `unknown`.
- `1.3.x` — Current format. Full bundle: optional `profileInstances`
  (per-team buckets with `unknown` support, matched strictly by `instanceId`)
  plus `mergeStrategy` (`weakest-link` default or `mean`). Top-level
  `responses` is the merged view and never carries `unknown` (1.2.0-safe).
  Newer `1.x` reports (e.g. `1.4.0`) import with a warning; answers for
  questions this survey does not know are ignored — update the survey for
  full coverage.
- `2.x` / `0.x` (any other major) — Not compatible. Export a new report
  from a compatible survey version.

The same notes are served at runtime via
`NIS2.state.migrationNoteForVersion(docVersion, currentVersion)` and are
appended to the import warning / major-mismatch error so users see them in
the import and baseline status lines.
