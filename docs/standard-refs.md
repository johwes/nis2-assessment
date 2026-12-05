# Standard references (NIS-008)

Informative ISO/IEC 27001:2022 and NIST CSF 2.0 identifiers shown in the
evidence drawer (`standardRefs` in `data/nis2-assessment.json`).

## What is stored

- **Identifiers only.** Each question carries e.g.
  `{"iso27001": ["A.5.1"], "nistCsf": ["GV.PO-01", "GV.OC-01"]}`.
- No ISO or NIST control text is reproduced. ISO/IEC 27001 is copyrighted;
  citing control identifiers is fine, copying control text is not (SPEC §7b).
- The ENISA guidance remains the source of record (CC BY 4.0, see
  `data/LICENSE-CONTENT.md` and `content-src/PROVENANCE.md`).

## Sources

- ENISA *Technical Implementation Guidance on Cybersecurity Risk-Management
  Measures*, v1.0, June 2025 (sections X.Y → one question per section).
- ISO/IEC 27001:2022 Annex A control identifiers (A.5–A.8) from the
  published standard's Annex A headings — identifiers only.
- NIST Cybersecurity Framework (CSF) 2.0 core (Govern, Identify, Protect,
  Detect, Respond, Recover) Functions/Categories — public domain
  (https://doi.org/10.6028/NIST.CSWP.29), identifiers only.

## Method (own mapping, not copied)

- Authored in `content-src/author-assessment.js` (`STANDARD_REFS`, keyed by
  ENISA section id) from the section topics. Regenerate with
  `node content-src/author-assessment.js` then `npm run build:data`.
- The CISO Assistant community YAML (AGPLv3) was **not** copied or imported;
  at most it may be used locally as an uncommitted cross-check per SPEC §7b.
- Each question has ≥1 ISO and ≥1 NIST CSF identifier. Coverage and
  correctness are informative, not authoritative; national law and the
  competent authority take precedence (SPEC §1.3a, NIS-062).

## Verification

- `schemas/assessment.schema.json` (`$defs/standardRefs`) enforces the
  identifier patterns.
- `tests/standard-refs.test.js` checks every question, the drawer rendering
  (`js/assessment-ui.js` `formatStandardRefs`), and that no control text is
  stored.
