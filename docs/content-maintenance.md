# Content-maintenance guide (for SAs)

You can change any question text, mapping or target by editing JSON —
no code changes needed (FR-C2). This guide is self-sufficient: follow it
top to bottom to **add one question and one mapping**, then validate.

Sources of truth (edit these, nothing else):

| File | What it holds | Schema |
|---|---|---|
| `data/nis2-assessment.json` | Question bank (53 questions, 13 chapters) | `schemas/assessment.schema.json` |
| `data/redhat-solutions.json` | Solutions catalogue + per-question mappings | `schemas/solutions.schema.json` |
| `data/redhat-claims.json` | Quarterly claim-review registry | `schemas/claims.schema.json` |
| `config/neutrality-terms.json` | Banned vendor/product terms for the bank | — (used by `npm run lint`) |

Generated bundles (`data/generated/*.js`) are committed. After every
JSON edit run `npm run build:data` and commit the regenerated files —
CI fails when they are out of sync. Runtime loads data only through
classic `<script>` tags (SPEC §2.5): never add `fetch()` or ES modules.

## 0. Before you start

```sh
npm run validate   # schemas vs. data/*.json — must pass before and after
npm test           # unit, schema and data tests (node --test)
npm run lint       # runtime hygiene + neutrality + branding checks
```

Target state (December 2025): bank `schemaVersion 1.2.0`, catalogue
`catalogVersion 1.2.0` with `compatibleAssessmentSchema "1.x"`, export
`1.2.0`, claims registry `1.0.0`. See `CHANGELOG.md` for version policy.

Rules that apply to every edit:

- **IDs are stable, immutable join keys** (`^[A-Za-z0-9][A-Za-z0-9_-]*$`).
  Never rename an existing question, domain or solution id — exports and
  the overlay join on them. Deleting a question orphans saved reports.
- **Tabs 1–2 stay vendor-neutral.** The bank must not contain any term in
  `config/neutrality-terms.json` (`npm run lint` fails the build if one
  is found; matching is case-insensitive on word boundaries). Product
  names belong in `data/redhat-solutions.json` only (nominative use,
  SPEC §1.3b).
- **Never invent Red Hat product claims or URLs.** Use
  [`RESEARCH_REDHAT_MAPPING.md`](../RESEARCH_REDHAT_MAPPING.md) as input,
  mark everything `proposed` until the owner sets `verified` (NIS-083),
  and leave `docsUrl` out until the owner confirms a `https://` page by
  hand. Record claim checks in `data/redhat-claims.json` (see
  [`redhat-claims-review.md`](redhat-claims-review.md)).
- **ENISA-derived text carries attribution** (`data/LICENSE-CONTENT.md`,
  SPEC §7b). Requirement/guidance/evidence wording is adapted from ENISA
  v1.0 (June 2025), CC BY 4.0; rubrics 0–4 are our own authored content.
  Do not copy ISO control text — `standardRefs` holds identifiers only.

## 1. Add a question (worked example)

Scenario: ENISA publishes a new section “Annex 7.4” on backup restoration
testing, and chapter 7 needs a second question for it.

### 1.1 Pick the location and id

- Find the domain whose `chapter` matches the section's chapter (here the
  chapter-7 domain, e.g. id `ch7-...`). The `enisaRef` chapter must equal
  the domain `chapter` (enforced by tests).
- Invent a new stable id in the existing style, e.g.
  `7-4-backup-restore-test`. Check it is unique across the whole bank.

### 1.2 Write the question object

Append to that domain's `questions` array:

```json
{
  "id": "7-4-backup-restore-test",
  "enisaRef": "Annex 7.4",
  "controlCategory": "technical_ecosystem",
  "prompt": "How mature is backup restoration testing, including scheduled restore drills, sampled integrity checks, and documented recovery-time results?",
  "rubric": {
    "0": "No backup restoration testing. Backups may exist but restores are never attempted or recorded.",
    "1": "Initial restoration testing: occasional ad hoc restores for isolated systems, with partial or missing records.",
    "2": "Developing restoration testing: a defined drill schedule covers most in-scope systems, but sampling is inconsistent and recovery times are not tracked.",
    "3": "Defined restoration testing: scheduled drills with sampled integrity checks run across the scope, results and recovery times are documented and reviewed.",
    "4": "Optimised restoration testing: restore effectiveness is measured with indicators, failures drive improvement, and records demonstrate continual advancement."
  },
  "auditEvidence": [
    "Documented backup restoration test plan covering the in-scope systems and the drill schedule.",
    "Sampled restore logs or test reports showing integrity checks and measured recovery times.",
    "Review records confirming that failed restores trigger corrective actions."
  ],
  "standardRefs": {
    "iso27001": ["A.8.13"],
    "nistCsf": ["PR.PS-04", "RC.RP-03"]
  }
}
```

Field rules (all enforced by `schemas/assessment.schema.json`):

- `id`: `^[A-Za-z0-9][A-Za-z0-9_-]*$`, unique, never renamed afterwards.
- `enisaRef`: `"Annex X.Y"` where X equals the domain `chapter`.
- `controlCategory`: one of `technical_core` (product can implement it),
  `technical_ecosystem` (needs partner/third-party tooling), or
  `governance_physical` (people/process/physical — no product claim).
  About 60% of the bank is governance/physical by design (SPEC §1.3a).
- `prompt`: ≥ 20 chars, vendor-neutral, no banned terms.
- `rubric`: keys exactly `"0"`–`"4"`, each level ≥ 20 chars, all five
  distinct and observable (each level must describe checkable practice).
- `auditEvidence`: 2–5 items, each ≥ 10 chars, adapted from ENISA
  examples/guidance (shortened/reformatted is expected and must be —
  see `data/LICENSE-CONTENT.md` “Changes made”).
- `standardRefs`: at least one `iso27001` (`A.5–A.8`, e.g. `A.8.13`) and
  one `nistCsf` (`GV|ID|PR|DE|RS|RC` + `.`, e.g. `PR.PS-04`) identifier.
  Identifiers only — never control text. See
  [`standard-refs.md`](standard-refs.md) for the method.

### 1.3 Check neutrality

```sh
npm run lint
```

If the lint names your question, reword it: the bank may describe a
technology class (“container platform”, “identity provider”) but never a
vendor or product. To extend or narrow the term list, edit
`config/neutrality-terms.json` and record why in `BACKLOG.md`.

## 2. Add the mapping (same question)

Every bank question needs **exactly one** entry in `questionMappings`
(CI fails on orphans, gaps or duplicates). Add yours next to the new id:

```json
{
  "questionId": "7-4-backup-restore-test",
  "coverage": "redhat_plus_ecosystem",
  "solutionIds": ["rh-openshift"],
  "howItHelps": "OpenShift OADP and declarative backups cover the platform recovery drills; partner backup tooling covers off-cluster copies. Restore-test discipline and recovery-time objectives remain the customer's governance responsibility.",
  "confidence": "medium",
  "status": "proposed"
}
```

Field rules (enforced by `schemas/solutions.schema.json` + tests):

- `questionId`: must equal a bank question id exactly.
- `coverage`: one of `redhat_core` (Red Hat alone), `redhat_plus_ecosystem`
  (Red Hat + partner), `ecosystem_only` (partner/third-party only), or
  `out_of_scope` (governance/physical — no product claim).
- `solutionIds`: must each exist in `solutions`. Must be `[]` when
  `coverage` is `out_of_scope`.
- `howItHelps`: required, non-empty. For `out_of_scope`, explain the
  governance/physical boundary (e.g. “Governance responsibility: … No
  product can adopt the policy.”).
- `confidence`: `high` / `medium` / `low` (how sure the mapping is).
- `status`: `proposed` until the owner explicitly sets `verified`
  (NIS-083). Never set `verified` yourself.
- New **solutions** need `name` (exact official product name),
  `layer`, `tagline`, `capabilities[]`, `evidenceGenerated[]`,
  `ecosystemIntegrations[]`, `lifecycle` (`ga` / `preview` /
  `emerging`), `status` (`proposed`), and optional `docsUrl`
  (`https://` only, link never fetched at runtime; omit until verified).
  Also add one entry per new solution to `data/redhat-claims.json`
  (registry `schemas/claims.schema.json`: `solutionId`, `productName`,
  `lastChecked`, `status`, `claimsSummary`, `sources[]` with
  `reference`/`checkedOn`/`sourceUrl` — `null` with a note until the
  owner confirms the URL).

Coverage honesty: keep roughly 60% of mappings at `out_of_scope` or
`ecosystem_only`. When in doubt, pick the weaker claim and say what the
product does **not** do.

## 3. Regenerate, validate, commit

```sh
npm run build:data   # regenerate data/generated/*.js
npm run validate     # schemas vs. data/*.json
npm run lint         # neutrality + branding + runtime hygiene
npm test             # node --test suite (bank, mappings, orphans, neutrality)
```

Then commit **the JSON sources and the regenerated bundles together**
(CI runs `git diff --exit-code data/generated` after `build:data`):

```sh
git add data/nis2-assessment.json data/redhat-solutions.json \
  data/redhat-claims.json data/generated/
git commit -m "docs+content: add <question-id> question and mapping"
```

Version policy (`CHANGELOG.md`): patch edits (wording, evidence) keep
`schemaVersion`/`catalogVersion`; adding a question or mapping bumps the
**minor** version of the touched file(s); renames or deletions bump the
**major** and need an owner decision first. Keep `compatibleAssessmentSchema`
(`"1.x"`) in step with the bank major.

## 4. Checklist before you push

- [ ] New question validates (`npm run validate`) and has all fields
      above, with `enisaRef` chapter == domain chapter.
- [ ] `npm run lint` passes (neutrality + no brand assets + no
      `fetch`/modules/CDN in runtime files).
- [ ] Exactly one mapping per new question; `solutionIds` resolve;
      `out_of_scope` has `[]`; everything new is `proposed`.
- [ ] `npm test` passes (bank shape, orphans/gaps, neutrality, generated
      round-trip).
- [ ] `data/generated/*.js` regenerated and committed with the sources.
- [ ] Claims registry updated for any new/changed product claim; next
      review date still within the quarter
      ([`redhat-claims-review.md`](redhat-claims-review.md)).
- [ ] If ENISA text was adapted, the per-question source line renders
      automatically from `enisaRef` — no manual attribution edit needed
      (wording lives in `js/strings.js` + `data/LICENSE-CONTENT.md`).
