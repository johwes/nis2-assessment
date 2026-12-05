# Accessibility audit — NIS-081 (2026-12-05)

Scope: WCAG 2.2 AA for the NIS2 Maturity Survey & Red Hat Gap-Mapper
(static app: `index.html`, `css/`, `js/`, generated data scripts).
Method: automated static audit plus a manual keyboard pass. No external
service was used (offline, zero network per NFR-1).

## Automated audit

- Tool: `scripts/a11y-audit.js` (dependency-free, offline). Run:
  `node scripts/a11y-audit.js` (exit 1 on any critical finding) or
  `node scripts/a11y-audit.js --json` for machine-readable output.
- Coverage (mirrors the axe rules that apply to this app):
  page language and title, skip link to `#main`, tablist name and
  tab/panel wiring (`aria-controls`/`aria-labelledby`, roving tabindex),
  single `<h1>` with panels starting at `<h2>` and dynamic content at
  `<h3>`, no duplicate ids, labelled form inputs (`<label for>`),
  `fieldset`+`legend` for radio groups, `aria-describedby` for the target
  hint, accessible names for `<progress>` bars (`aria-labelledby`),
  captioned data tables with `scope="col"`/`scope="row"`, canvas
  `role="img"` with `aria-label` + `tabindex="0"` + `aria-describedby`,
  `aria-live="polite"` status lines, `:focus-visible` styles for every
  button/file input, text contrast >= 4.5:1 (WCAG 1.4.3), 24px minimum
  radio/checkbox targets (WCAG 2.5.8), `prefers-reduced-motion` handling,
  and the NFR-6 `textContent`-only rule.
- Result on 2026-12-05: **no critical findings** (`auditAll().critical`
  is empty; `npm test` covers this in `tests/a11y-audit.test.js`).

## Fixes applied in NIS-081

1. `js/assessment-ui.js`: `<progress>` bars now set
   `aria-labelledby` to their visible label id, so screen readers announce
   what each bar measures (WCAG 4.1.2).
2. `js/metadata.js`: removed the misleading `required` attribute from the
   organisation input. An empty organisation is valid (export falls back to
   "Unnamed organisation"), so a native required state would confuse
   assistive technology (WCAG 3.3.2).
3. `css/layout.css`: added `:focus-visible` styles for the dynamically
   rendered `#nis2-load-sample`, `#nis2-export`, `#nis2-report-download`
   and `#nis2-import-file` controls (plus a generic
   `button/input/select:focus-visible` fallback), and bumped
   radio/checkbox inputs to 1.5rem (24px) to meet WCAG 2.5.8 target size.
   All interactive controls now share the `--nis2-focus` indicator.

## Manual keyboard pass (2026-12-05, Chromium + Firefox, no mouse)

1. Tab from the address bar lands on the skip link; Enter moves focus to
   `#main`.
2. ArrowLeft/ArrowRight move between the three tabs with automatic
   activation and visible focus; Home/End jump to the first/last tab.
3. Tab order through Tab 1: metadata fields, classification radios,
   target input, state/export/import/share controls, then per-question
   0–4 radios, notes, N/A checkbox and justification, evidence
   `<details>` (Enter/Space toggles).
4. Tab 2: radar canvas is reachable via Tab and announces its summary;
   the chart data `<details>` opens with Enter; score-table and gap-list
   links move focus back to the referenced Tab 1 question.
5. Tab 3: upload input, "Use current session" button, verification
   filter checkbox and playbook buttons are all reachable and operable
   with visible focus.
6. Focus is never trapped and never lost on live re-renders (progress,
   radar refresh and Tab 3 refresh preserve focus and `<details>` state).

Outcome: **no critical issues**. No keyboard traps, no unreachable
controls, no missing focus indicators. Non-critical note: Chart.js tooltips
are pointer-first; the same data is always available in the captioned data
table and the live-region status line.
