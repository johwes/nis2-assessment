# Schemas

JSON Schemas for the data contracts in SPEC section 3 (authored in NIS-003):

- `assessment.schema.json` validates `data/nis2-assessment.json` (SPEC 3.1:
  `schemaVersion`, `framework`, 5 `maturityLevels`, `targets`, `domains`
  with stable IDs, `controlCategory`, 5-level `rubric` and 2-5
  `auditEvidence` items per question).
- `export.schema.json` validates the interchange format (SPEC 3.2:
  `exportVersion`, `assessmentSchemaVersion`, `exportedAt`, `metadata`,
  `responses` with 0-4/`null`/absent scores and `na` markings, optional
  `computed` which consumers must recompute).
- `solutions.schema.json` validates `data/redhat-solutions.json` (SPEC 3.3:
  `catalogVersion`, `compatibleAssessmentSchema`, `solutions` with
  `lifecycle` (`ga`/`preview`/`emerging`) and `status`
  (`proposed`/`verified`), `questionMappings` with `coverage`, `confidence`
  and `status`; `out_of_scope` entries must have empty `solutionIds`).

Validation is dependency-free (Node only): `node scripts/schema-validate.js`
checks the shipped data files, and `tests/schemas.test.js` covers valid and
invalid fixtures via `node --test`.
