# Reference-site review (NIS-007)

Reviewed: 2026-12-05. Source: `https://johwes.github.io/security-maturity-survey/`
(single-page static app: hero, threat context, assessment, radar results,
action triggers, executive reference). Files inspected: the page HTML,
`style.css` (design tokens, cards, assessment rows, results layout, print
rules) and `app.js` (`DIMENSIONS`, `ACTION_TRIGGERS`, `PROXY_METRICS`,
Chart.js radar setup, `beforeprint` canvas-to-image handling).

If the site is unreachable (offline/air-gapped), skip this review cleanly:
the notes below are advisory only and no reference code is vendored.

## Reuse (patterns worth keeping)

- **Layout:** centred `.container` (max-width ~1100px), section intro blocks,
  sticky header with anchor nav, 3-column `cards-3` threat/regulatory cards,
  responsive breakpoints (~900px / ~640px collapsing to 1 column). Maps to our
  `css/tokens.css` + `css/layout.css` neutral theme and the 3-tab shell.
- **Assessment cards:** numbered `dim-card` header (number badge + title +
  question), stacked `level-row` radio rows with level badge + label + short
  description, `answered` highlight state, footer with completion hint and a
  gated "View My Results (n / total)" button. Keep the interaction shape;
  reimplement with `textContent` only (NFR-6), never `innerHTML`.
- **Radar styling:** Chart.js 4.x radar with one dataset, `r: { min: 0,
  max: 5, ticks stepSize 1, pointLabels }`, hidden legend, solid fill plus
  coloured points, alongside an overall-score card and per-dimension
  score rows (name + track/fill bar + `Ln — label`). Extend to 13 axes with
  current / target / baseline polygons in NIS-021.
- **Print report:** dedicated print header (report title + date + rule),
  `@media print` hides header/hero/assessment/actions/footer/reference and
  shows only results, `canvas.toDataURL()` / `toBase64Image()` swap on
  `beforeprint` (restore on `afterprint`), `break-inside: avoid` on trigger
  cards, `print-color-adjust: exact` for score badges. Basis for our
  `css/print.css` executive report (NIS-060).
- **Results extras:** priority action-trigger cards (badge + immediate /
  secondary steps + CIS control tag) and a proxy-metrics reference table
  (technical metric, board-language proxy, definition, business impact).

## Change (what we must do differently)

- **CDN:** reference loads `https://cdn.jsdelivr.net/npm/chart.js@4.4.0`.
  We must vendor instead (`vendor/chart.umd.min.js`, pinned, MIT text kept)
  with classic `<script>` tags, relative paths, strict CSP
  (`default-src 'self'`), no `fetch`, no ES modules — so `file://`,
  GitHub Pages and air-gapped use all work (SPEC 2.5, NFR-1). Already
  enforced by `npm run lint` and the no-external-requests test (NIS-071).
- **7 dimensions:** reference hardcodes 7 dimensions x 5 levels
  (`DIMENSIONS` array in `app.js`). We need 13 ENISA chapters, about
  52 questions (one per section), data-driven from
  `data/nis2-assessment.json` via `npm run build:data` generated
  `window.NIS2_ASSESSMENT` scripts — no hardcoded question text in JS
  (SPEC C-1/C-2, NIS-010, FR-C2).
- **Results logic:** reference uses levels 1-5, requires all 7 answered,
  overall = flat mean, triggers = any dimension scoring 1-2. We need
  levels 0-4 plus N/A with justification (FR-A6), per-question rubrics and
  evidence drawers, per-chapter + overall progress (FR-A5), domain mean of
  answered applicable questions and weighted overall mean (FR-S1), gap =
  `max(0, target - score)` sorted descending (FR-S2), Important 2.5 /
  Essential 3.0 target presets (FR-A3), live radar + accessible table
  alternative (FR-S3/S4), `localStorage` autosave (FR-A4), export/import
  with validation and baseline overlay (FR-I1..I3), standalone Tab 3
  gap-mapper with coverage summary and playbook (FR-R1..R7), ENISA CC BY 4.0
  attribution and the independence/trademark notice in footer and reports
  (SPEC 1.3b/7b), and keyboard/axe accessibility (NFR-3).

## Licence note

Licence of the reference site is unknown, so no code or text was copied —
only interaction and styling patterns are recorded above. Our implementation
is fresh code under Apache-2.0 (ENISA-derived content under CC BY 4.0).
