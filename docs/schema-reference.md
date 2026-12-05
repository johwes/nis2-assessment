# Schema reference

Contracts from SPEC §3, validated by `node scripts/schema-validate.js`
(`npm run validate`) and covered by `tests/schemas.test.js`. All files
carry a semver version; see `CHANGELOG.md` for history and
[`export-versioning.md`](export-versioning.md) for the import rules.

Conventions used below: `req` = required property; `id` = stable,
immutable join key matching `^[A-Za-z0-9][A-Za-z0-9_-]*$` (never rename;
deletion orphans saved reports).

## 1. `data/nis2-assessment.json` — question bank

Schema: `schemas/assessment.schema.json`. Generator input for
`data/generated/nis2-assessment.js` (`window.NIS2_ASSESSMENT`). Current
`schemaVersion`: `1.2.0` — 13 domains (chapters 1–13), 53 questions.

| Field | Req | Type / values | Notes |
|---|---|---|---|
| `schemaVersion` | yes | semver, e.g. `1.2.0` | Bump minor on add, major on rename/delete. Consumers join on ids, not versions. |
| `framework` | yes | string | Names the ENISA guidance + Regulation (EU) 2024/2690. |
| `maturityLevels` | yes | 5 × `{level 0–4, label, summary}` | Fixed 0–4 scale; levels must be exactly `[0,1,2,3,4]`. |
| `targets` | yes | `{important: 2.5, essential: 3.0}` | Defaults, user-overridable (SPEC §6, owner-confirmed). Numbers in 0–4. |
| `domains[]` | yes | array | One per chapter, `chapter` 1–13 in order, `weight` (currently 1.0). |
| `domain.id` | yes | `id` | e.g. `ch1-security-policy`. Unique. |
| `domain.chapter` | yes | 1–13 | Must equal the `Annex X` chapter of every question inside. |
| `domain.title` | yes | string | Chapter title. |
| `domain.weight` | yes | number ≥ 0 | Weight in the overall mean (SPEC §6). |
| `domain.questions[]` | yes | array | ≥ 1 question each. |

Question object:

| Field | Req | Type / values | Notes |
|---|---|---|---|
| `id` | yes | `id` | e.g. `7-4-backup-restore-test`. Unique bank-wide, immutable. |
| `enisaRef` | yes | `"Annex X.Y"` | Section id; X must equal the domain `chapter`. |
| `controlCategory` | yes | `technical_core` \| `technical_ecosystem` \| `governance_physical` | Drives the Tab 3 responsibility split (SPEC §3.1). |
| `prompt` | yes | string ≥ 20 chars | Vendor-neutral (lint-enforced). |
| `rubric` | yes | keys `"0"`–`"4"`, each ≥ 20 chars, all distinct | Our authored content (SPEC C-1c). |
| `auditEvidence[]` | yes | 2–5 strings, each ≥ 10 chars | Adapted ENISA text, CC BY 4.0 (SPEC §7b). |
| `standardRefs` | no (but present on all 53 today) | `{iso27001[], nistCsf[]}` | Identifiers only: `A.[5-8].N` and `(GV\|ID\|PR\|DE\|RS\|RC).[A-Z]{2}-NN`. See [`standard-refs.md`](standard-refs.md). |

Minimal question:

```json
{
  "id": "7-4-backup-restore-test",
  "enisaRef": "Annex 7.4",
  "controlCategory": "technical_ecosystem",
  "prompt": "How mature is ... ?",
  "rubric": { "0": "...", "1": "...", "2": "...", "3": "...", "4": "..." },
  "auditEvidence": ["...", "..."],
  "standardRefs": { "iso27001": ["A.8.13"], "nistCsf": ["PR.PS-04"] }
}
```

## 2. `nis2-assessment-export.json` — maturity report (interchange)

Schema: `schemas/export.schema.json`. Interface between the survey
(Tabs 1–2) and Tab 3 (SPEC §3.2). Public, versioned contract. Current
`exportVersion`: `1.2.0` (`EXPORT_VERSION` in `js/state.js`).

| Field | Req | Type / values | Notes |
|---|---|---|---|
| `exportVersion` | yes | semver | Major mismatch → reject; minor mismatch → import with warning. |
| `assessmentSchemaVersion` | yes | semver | Bank version the report was written against. |
| `exportedAt` | yes | RFC 3339 date-time | Assessment date shown in Tab 3. |
| `metadata.organization` | yes | string ≥ 1 | Falls back to “Unnamed organisation” when empty at export. |
| `metadata.entityClassification` | yes | `essential` \| `important` | Selects the default target. |
| `metadata.targetBaseline` | yes | 0–4 | User-overridable target in effect at export. |
| `responses{<questionId>}` | yes | object keyed by question id | `{score, notes?, na?, naJustification?}` (below). |
| `response.score` | no | integer 0–4 \| null \| absent | Null/absent = unanswered (excluded from averages). |
| `response.notes` | no | string | Free text, `textContent`-rendered. |
| `response.na` | no | boolean | `true` = Not applicable (excluded from scoring, FR-A6). |
| `response.naJustification` | no | string | Required by UI convention when `na` is true. |
| `computed` | no | `{domainScores{<domainId>: 0–4\|null>, overall: 0–4\|null}` | Informational only — **consumers must recompute from `responses`** and ignore `computed` on mismatch. |

Runtime import rules (see [`export-versioning.md`](export-versioning.md)
for the full matrix): files > **2 MB** rejected; unknown question IDs
warned + ignored; errors are non-destructive (current state untouched).

## 3. `data/redhat-solutions.json` — overlay catalogue

Schema: `schemas/solutions.schema.json`. Generates
`data/generated/redhat-solutions.js` (`window.NIS2_SOLUTIONS`). Current
`catalogVersion`: `1.2.0`, `compatibleAssessmentSchema`: `"1.x"`.
14 solutions, 53 mappings (one per bank question).

| Field | Req | Type / values | Notes |
|---|---|---|---|
| `catalogVersion` | yes | semver | Bump minor on add, major on breaking id/coverage changes. |
| `compatibleAssessmentSchema` | yes | e.g. `1.x` | Bank major range this catalogue maps. Tab 3 warns on mismatch. |
| `solutions{<solutionId>}` | yes | object keyed by `id` | 14 entries (NIS-040). |
| `solution.name` | yes | string | Exact official product name (nominative use, SPEC §1.3b). |
| `solution.layer` | yes | string | Architecture layer, e.g. “Software Supply Chain”. |
| `solution.tagline` | yes | string | One-line description. |
| `solution.capabilities[]` | yes | ≥ 1 strings | What the product does. |
| `solution.evidenceGenerated[]` | yes | ≥ 1 strings | Audit artefacts it produces. |
| `solution.ecosystemIntegrations[]` | yes | strings | Partner/third-party touchpoints. |
| `solution.lifecycle` | yes | `ga` \| `preview` \| `emerging` | Shown as a label in Tab 3. |
| `solution.status` | yes | `proposed` \| `verified` | All `proposed` until owner sign-off (NIS-083). |
| `solution.docsUrl` | no | `https://…` URI | Link only, never fetched at runtime. Omit until owner-confirmed; never invent. |
| `questionMappings[]` | yes | array | Exactly one entry per bank question id (no orphans/gaps/duplicates). |

Mapping object:

| Field | Req | Type / values | Notes |
|---|---|---|---|
| `questionId` | yes | `id` | Must equal a bank question id. |
| `coverage` | yes | `redhat_core` \| `redhat_plus_ecosystem` \| `ecosystem_only` \| `out_of_scope` | Honesty split; ~60% `out_of_scope`/`ecosystem_only` by design. |
| `solutionIds[]` | yes | `id`s of `solutions` | Every id must resolve. Must be `[]` when `out_of_scope`. |
| `howItHelps` | yes | string ≥ 1 | Question-specific explanation; for `out_of_scope`, the governance/physical reason. |
| `confidence` | yes | `high` \| `medium` \| `low` | Mapping confidence. |
| `status` | yes | `proposed` \| `verified` | All `proposed` until NIS-083. |

## 4. `data/redhat-claims.json` — claims registry

Schema: `schemas/claims.schema.json`. Quarterly re-validation record
(NIS-047); see [`redhat-claims-review.md`](redhat-claims-review.md).
Current `registryVersion`: `1.0.0`, `catalogVersion`: `1.2.0`.

| Field | Req | Type / values | Notes |
|---|---|---|---|
| `registryVersion` | yes | semver | Registry format version. |
| `reviewCadence` | yes | `"quarterly"` | Fixed. |
| `lastReviewed` / `nextReviewDue` | yes | `YYYY-MM-DD` | Due = last + 3 months. |
| `catalogVersion` | yes | semver | Catalogue version last checked. |
| `entries[]` | yes | array, ≥ 1 | One per catalogue solution (14). |
| `entry.solutionId` | yes | `id` | Must equal a catalogue solution id. |
| `entry.productName` | yes | string | Exact official name. |
| `entry.lastChecked` | yes | `YYYY-MM-DD` | Per-solution check date. |
| `entry.status` | yes | `proposed` \| `verified` | `proposed` until NIS-083. |
| `entry.claimsSummary` | yes | string | Summary of catalogue claims — no new claims. |
| `entry.sources[]` | yes | ≥ 1 `{reference, checkedOn: YYYY-MM-DD, sourceUrl: https://…\|null, note?}` | `null` URL = pending owner input (never invent URLs). |
| `revalidationChecklist[]` | yes | ≥ 1 `{id, check, why?}` | Rename/wording traps (RHTAP, Lightspeed vs Insights, NIS2 profile, …). |

## 5. Generated bundles (SPEC §2.5)

`npm run build:data` (`scripts/build-data.js`, Node only, zero
dependencies) serialises each JSON source into a classic-script bundle:

| Source | Bundle | Global |
|---|---|---|
| `data/nis2-assessment.json` | `data/generated/nis2-assessment.js` | `window.NIS2_ASSESSMENT` |
| `data/redhat-solutions.json` | `data/generated/redhat-solutions.js` | `window.NIS2_SOLUTIONS` |
| `data/samples/sample-assessment.json` | `data/generated/sample-assessment.js` | `window.NIS2_SAMPLE_ASSESSMENT` |

Bundles are deterministic (pretty-printed JSON + trailing newline) and
**committed**, so a fresh `git clone` runs with no tooling. CI runs
`npm run build:data` followed by `git diff --exit-code data/generated`
and fails on drift. Runtime files must stay classic scripts (no ES
modules, no `fetch` for data, no remote `src`/`href`) per `npm run lint`
and the strict CSP (`default-src 'self'`, SPEC §2.5/NFR-1).

## 6. Versioning quick lookup

| Artefact | Current | Bumped by |
|---|---|---|
| Bank `schemaVersion` | `1.2.0` | additive question/domain → minor; id rename/delete → major (owner decision) |
| Export `exportVersion` | `1.2.0` | contract change → see [`export-versioning.md`](export-versioning.md) matrix |
| Catalogue `catalogVersion` | `1.2.0` | additive solution/mapping → minor; id/coverage break → major |
| Claims `registryVersion` | `1.0.0` | registry format change |
| App (`package.json`) | `0.1.0` | releases; 1.0 waits on NIS-083 + NIS-085 |

Full history: `CHANGELOG.md` (repo root).
