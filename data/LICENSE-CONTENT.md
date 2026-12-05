# Content licence — ENISA-derived material (NIS-009)

This file states the reuse terms for the **ENISA-derived content** in this
repository. It does not change the code licence (`LICENSE`, Apache-2.0).

## What is covered

- `data/nis2-assessment.json` — question prompts, 0–4 rubrics (our own
  wording), and audit-evidence / guidance items adapted from ENISA.
- `content-src/enisa-intermediate.json` — structured extraction of the ENISA
  guidance (sections, requirements, guidance, evidence, reference IDs).
- Any UI text, evidence drawer, or report output that quotes or
  paraphrases that material (served at runtime from
  `data/generated/*.js` and `js/strings.js`).

Rubric levels 0–4 are our own authored content. Requirement, guidance and
evidence text is adapted from ENISA (see attribution below).

## Source

- **Document:** ENISA *Technical Implementation Guidance on Commission
  Implementing Regulation (EU) 2024/2690*, version 1.0, June 2025.
- **Regulation covered:** Commission Implementing Regulation (EU) 2024/2690.
- **Source URL:** https://www.enisa.europa.eu/publications/nis2-technical-implementation-guidance
- **Local input (not committed):** the PDF in the repo root
  (`ENISA_*.pdf`, git-ignored), converted with `pdftotext` via
  `content-src/parse-enisa.js`. See `content-src/PROVENANCE.md`.

## Licence: CC BY 4.0

The ENISA guidance states: "© European Union Agency for Cybersecurity
(ENISA), 2025. Unless otherwise noted, the reuse of this document is
authorised under the **Creative Commons Attribution 4.0 International
(CC BY 4.0)** licence."

- **Licence deed and legal code:** https://creativecommons.org/licenses/by/4.0/
- You are free to share and adapt the ENISA-derived content, including for
  commercial use, provided you give appropriate credit, link the licence,
  indicate changes, and do not imply ENISA endorsement.
- Third-party sources quoted inside the ENISA guidance keep their own
  rights and are not covered by this grant.
- EU legislation itself (Regulation (EU) 2024/2690) is reusable as public
  law; cite the CELEX number. The authentic version is the Official Journal.

## Required attribution (SPEC §7b)

Use this text verbatim in the README, the app footer, the evidence drawer,
and every exported report:

> Requirement, guidance and evidence text is adapted from ENISA, Technical
> Implementation Guidance on Commission Implementing Regulation (EU)
> 2024/2690, version 1.0, June 2025 © European Union Agency for
> Cybersecurity (ENISA), 2025, licensed under CC BY 4.0
> (https://creativecommons.org/licenses/by/4.0/). Text has been shortened
> and reformatted. ENISA does not endorse this tool.

Short label for tight UI surfaces (evidence checklist headers, chart
footnotes):

> Source: ENISA Technical Implementation Guidance v1.0 (June 2025),
> CC BY 4.0. Adapted; ENISA does not endorse this tool.

## Changes made (CC BY 4.0 change notice)

- Text has been shortened and reformatted from the PDF layout into
  per-question prompts, 2–5 audit-evidence items, and guidance summaries.
- Whitespace normalised; page headers, footers, page numbers and footnote
  bodies removed; footnote numbers kept only as reference IDs where useful.
- Maturity rubrics 0–4 are new authored content, not ENISA text.
- ENISA does not endorse this tool.

## What is NOT under CC BY 4.0

- **Code and tooling** (`index.html`, `css/`, `js/`, `scripts/`,
  `schemas/`, build output structure): Apache-2.0, see `LICENSE` and
  `NOTICE`.
- **Red Hat mapping data** (`data/redhat-solutions.json`): Apache-2.0,
  same as the code (SPEC OQ-10 resolved). Product names are nominative use
  only; no trademark rights are granted.
- **Vendored Chart.js** (`vendor/chart.umd.min.js`): MIT, see
  `vendor/Chart.js-LICENSE.md` (upstream licence text, kept verbatim).

## Good-faith note

This is a good-faith reading of the licence texts, not legal advice. The
repository owner confirms before publishing (owner legal review happens in
NIS-083).
