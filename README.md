# NIS2 Maturity Survey & Red Hat Gap-Mapper

100% client-side static web application (SPEC.md):

1. **NIS2 Maturity Survey** — vendor-neutral self-assessment across the 13
   chapters of the ENISA technical guidance for Regulation (EU) 2024/2690.
2. **Red Hat Gap-Mapper** (Tab 3) — consumes an exported maturity report and
   maps gaps to products and ecosystem capabilities.

No backend, no network calls at runtime, no CDN. All rendering, scoring and
charting run in the browser.

## Run locally

No install step is needed to run the app. Use either:

- Double-click `index.html` (works from `file://`), or
- Serve the folder statically: `python3 -m http.server` then open
  `http://localhost:8000/`.

Data files are loaded with classic `<script>` tags from
`data/generated/*.js`, so no `fetch` is required. See SPEC section 2.5.

## Edit content

- `data/nis2-assessment.json` — question bank (source of truth, edit this).
- `data/redhat-solutions.json` — solutions overlay (source of truth).
- Generated classic-script bundles: `data/generated/*.js`.

After editing JSON, run:

```sh
npm run build:data
```

Commit the regenerated `data/generated/*.js` files. CI fails if they are
out of sync with the JSON sources.

## Scripts

| Command | Purpose |
|---|---|
| `npm run build:data` | Generate `data/generated/*.js` from `data/*.json` |
| `npm test` | Unit, schema and data tests (`node --test`) |
| `npm run lint` | Runtime-hygiene checks (SPEC 2.5, NFR-1) |
| `npm run validate` | Validate `data/*.json` against `schemas/*.schema.json` |
| `npm run check:sync` | Fail if `data/generated/*.js` is out of sync with `data/*.json` |

CI (`.github/workflows/ci.yml`) runs `lint`, `validate`, `build:data`,
the `check:sync` + `git diff --exit-code data/generated` sync check and
`test` on every PR and on every push to `main`. A failing step fails the
run and blocks merge when the branch requires these checks.

## Licences

- Code: Apache-2.0 (`LICENSE`, `NOTICE`).
- ENISA-derived content: CC BY 4.0 — see `data/LICENSE-CONTENT.md` and
  `content-src/PROVENANCE.md`.
- Vendored Chart.js: MIT — see `vendor/Chart.js-LICENSE.md` and
  `vendor/README.md`.

## Attribution

Requirement, guidance and evidence text is adapted from ENISA, Technical
Implementation Guidance on Commission Implementing Regulation (EU)
2024/2690, version 1.0, June 2025 © European Union Agency for
Cybersecurity (ENISA), 2025, licensed under CC BY 4.0
(https://creativecommons.org/licenses/by/4.0/). Text has been shortened
and reformatted. ENISA does not endorse this tool.

The same text is served at runtime from `js/strings.js`
(`window.NIS2.strings.ENISA_ATTRIBUTION`) and rendered in the app footer,
the evidence drawer source line, and every exported report. Short label
for tight surfaces: `Source: ENISA Technical Implementation Guidance
v1.0 (June 2025), CC BY 4.0. Adapted; ENISA does not endorse this tool.`

## Independence and trademarks

This is an independent, community tool. It is not an official Red Hat
product and is not endorsed by Red Hat or ENISA. Product names are
trademarks of their respective owners.

The same text is served at runtime from `js/strings.js`
(`window.NIS2.strings.INDEPENDENCE_NOTICE`) and rendered in the app
footer and every exported report. No Red Hat logos, brand colours, fonts,
Red Hat Design System or PatternFly theme are used anywhere in the repo
(enforced by `npm run lint`). Product names appear only to identify
products (nominative use).

> Indicative self-assessment only. National law and authority take
> precedence.
