# PROVENANCE — ENISA intermediate content (NIS-006)

## Source

- **Document:** ENISA *Technical Implementation Guidance on Cybersecurity Risk-Management Measures*, version 1.0, June 2025.
- **Regulation covered:** Commission Implementing Regulation (EU) 2024/2690 (NIS2 technical and methodological requirements).
- **Source URL:** https://www.enisa.europa.eu/publications/nis2-technical-implementation-guidance
- **Local input (not committed):** the PDF in the repo root
  `ENISA_Technical_implementation_guidance_on_cybersecurity_risk_management_measures_version_1.0.pdf`
  (git-ignored via `.gitignore` `ENISA_*.pdf`), converted locally with:
  ```sh
  pdftotext -layout ENISA_*.pdf /tmp/enisa.txt
  node content-src/parse-enisa.js /tmp/enisa.txt content-src/enisa-intermediate.json
  ```

## Licence

- The ENISA PDF front matter states: **© European Union Agency for Cybersecurity (ENISA), 2025.**
- **Reuse authorised under Creative Commons Attribution 4.0 International (CC BY 4.0)**
  (https://creativecommons.org/licenses/by/4.0/), provided appropriate credit is given and any changes are indicated.
- The legal notice adds: all references to it or its use as a whole or in part must mention ENISA as its source.
  Third-party sources quoted in it keep their own rights.
- **This repository honours that licence as follows:**
  - `content-src/enisa-intermediate.json` is an adapted, reformatted extraction (whitespace normalised,
    headers/footers removed, guidance and evidence grouped per requirement). It carries the attribution
    in its `meta.attribution` field.
  - Required attribution (SPEC §7b) for any UI/report reuse:
    > Requirement, guidance and evidence text is adapted from *ENISA, Technical Implementation Guidance on
    > Commission Implementing Regulation (EU) 2024/2690, version 1.0, June 2025* © European Union Agency
    > for Cybersecurity (ENISA), 2025, licensed under CC BY 4.0
    > (https://creativecommons.org/licenses/by/4.0/). Text has been shortened and reformatted.
    > ENISA does not endorse this tool.
  - Full CC BY 4.0 attribution package (README/footer/evidence drawer/reports + `data/LICENSE-CONTENT.md`)
    lands in NIS-009. This file (NIS-006) only records provenance.
- This is a good-faith reading of the licence text, not legal advice. The repository owner confirms before publishing.

## What the parser produces

- **Script:** `content-src/parse-enisa.js` (Node, zero dependencies, deterministic output).
- **Output (committed):** `content-src/enisa-intermediate.json` with:
  - `meta` (source, version, licence, attribution, generator, input note),
  - `chapters` (13),
  - `sections` (X.Y identifiers),
  - `requirements` (numbered X.Y.Z plus two-level 7.x/9.x and unnumbered 5.2/12.5 paragraphs),
  - per-requirement `guidance`, `evidence`, `tipsGuidance`, `tipsEvidence`, `refIds`
    (Annex point references, footnote numbers, URLs).
- **Counts from the 170-page PDF via `pdftotext -layout` (2026-12-05 run):**
  - chapters: **13**
  - X.Y sections: **53** (47 uppercase subsections + 6 two-level requirement groups 7.1–7.3/9.1–9.3; backlog says “about 52”)
  - requirements: **159 entries** = **151** three-level (X.Y.Z) + **6** two-level (7.1–7.3, 9.1–9.3) + **2** unnumbered
    (5.2 registry paragraph, 12.5 deposit/return paragraph); numbered total **157** (“about 154” in the backlog —
    difference is counting method and `pdftotext` line wrapping, e.g. the split “point … / 3.2.1. and record evidence.”
    continuation in 3.5.4 which the parser rejoins instead of double-counting)
  - guidance blocks (`GUIDANCE` headers, including TIPS and one “GUIDANCE 67, 68” variant): **199**
  - evidence blocks (`EXAMPLES OF EVIDENCE` headers, including TIPS): **198** (matches backlog)
  - TIPS boxes: **39**, footnotes captured: **97**
- Page headers (“TECHNICAL IMPLEMENTATION GUIDANCE”, “June 2025, version 1.0”), lone page numbers,
  “Chapter …” dividers and footnote bodies are stripped from requirement/guidance/evidence text;
  footnote numbers are kept only as `refIds` (`footnote(N)`).

## CISO Assistant cross-check (optional, uncommitted, never copied)

- **Why this is mentioned:** [CISO Assistant](https://github.com/intuitem/ciso-assistant-community) is an unrelated open-source GRC project that publishes its own YAML extraction of the ENISA guidance under **AGPLv3** (per its `LICENSE.md`). To keep this Apache-2.0 / CC BY 4.0 repository free of AGPL obligations (SPEC §7a/§7b), **no CISO Assistant content is ever copied or committed here**—all ENISA text in this repo is parsed directly from the official ENISA PDF (CC BY 4.0).
- **You do not need CISO Assistant** to build, test, or use this repository.
- **Optional local count verification (maintainers only):** If you download CISO Assistant's NIS2 YAML locally to verify that our PDF parser did not drop a section, you can pass `--cross-check <path>` to `node content-src/parse-enisa.js` (or set `CISO_YAML_PATH` / place it at `content-src/cross-check.yaml`). It only logs line and `ref_id` counts to stdout for comparison; its text is never written to `enisa-intermediate.json`.
- `content-src/cross-check*`, `content-src/*.txt`, and `*.yaml` intermediates are git-ignored. CI validates the committed `enisa-intermediate.json` plus small inline fixtures and does not require the PDF or any external YAML.

## From ENISA Annex sections to the 53 survey questions

ENISA’s Technical Implementation Guidance does not contain ready-made survey questions. Instead, it sets out **13 Chapters → 53 numbered Annex sections (`X.Y`) → 159 requirements (`X.Y.Z`)** plus `GUIDANCE`, `TIPS`, and `EXAMPLES OF EVIDENCE`.

To keep the self-assessment practical for engineering, operations, and governance teams without losing traceability, `content-src/author-assessment.js` builds **one maturity question per ENISA `X.Y` section (53 sections → 53 questions)** from five authored companion modules:

| Source file | What it adds per ENISA `X.Y` section |
|---|---|
| `content-src/enisa-intermediate.json` | Verbatim parsed ENISA requirements (`X.Y.Z`), guidance, tips, and evidence lists. |
| `content-src/author-assessment.js` | Synthesises the plain-English question prompt (`prompt`), `enisaRef` (`Annex X.Y`), and `standardRefs` (ISO/IEC 27001 & NIST CSF identifiers only). |
| `content-src/rubrics.js` | 0–4 maturity level descriptions (Level 3 = documented, enforced baseline; Level 4 = automated/continuous). |
| `content-src/guidance.js` | Plain-English *Good practice*, *Common gap*, and *Why auditors care* notes adapted from ENISA guidance. |
| `content-src/evidence.js` | Shortened, concrete audit evidence list adapted from ENISA’s `EXAMPLES OF EVIDENCE`. |
| `content-src/self-checks.js` | 3 baseline + 1 optimised *Reality Check* litmus questions (`Help me score this`). |

### Worked traceability example — Question `5.1` (Supply Chain Security)
1. **NIS2 Directive (EU) 2022/2555, Art. 21(2)(d):** *"supply chain security, including security-related aspects concerning the relationships between each entity and its direct suppliers or service providers."*
2. **Implementing Regulation (EU) 2024/2690, Annex `5.1` (`5.1.1`–`5.1.7`):** Supply-chain security policy (`5.1.1`), selection criteria & pre-contract risk assessment (`5.1.2`, `5.1.5`), contractual security/SLA terms (`5.1.4`), and lifecycle monitoring & reviews (`5.1.6`, `5.1.7`).
3. **ENISA Technical Implementation Guidance v1.0 (`5.1.1` & `5.1.7` Guidance / Tips / Evidence):** Explicitly addresses free and open-source software (FOSS) dependencies and OSS stewards (citing CRA Art. 3(14)), advising FOSS risk assessments, sustainable maintenance/patch checks, community/steward engagement, and retaining *"results from risk assessments of the FOSS"* as evidence.
4. **Synthesised Survey Question `5.1` (`data/nis2-assessment.json`):** *"How mature is supply chain security across both commercial suppliers and open-source software (FOSS) dependencies, including risk assessment, support lifecycles, and contract or stewardship terms?"*

> **Note:** Question wording, 0–4 maturity rubrics, and Reality Check litmus tests are original adaptations authored for this tool so teams can answer 53 clear questions instead of 159 dense legal paragraphs. Every question carries its exact `enisaRef` so reviewers can verify it directly against the official ENISA PDF.

