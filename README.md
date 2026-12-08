# NIS2 Maturity Survey & Red Hat Gap-Mapper

100% client-side static web application (SPEC.md):

1. **NIS2 Maturity Survey** — vendor-neutral self-assessment across the 13
   chapters of the ENISA technical guidance for Regulation (EU) 2024/2690.
2. **Red Hat Gap-Mapper** (Tab 3) — consumes an exported maturity report and
   maps gaps to products and ecosystem capabilities.

No backend, no network calls at runtime, no CDN. All rendering, scoring and
charting run in the browser.

## Run locally

No install step is needed to run the app. The generated data bundles
(`data/generated/*.js`) are committed, so a fresh `git clone` runs with
no tooling and no network. All code loads with classic `<script>` tags
and relative paths (SPEC 2.5), so the same files work from `file://`,
from GitHub Pages and from any static server.

### Option A — double-click `index.html` (`file://`)

1. Clone the repository: `git clone <your-fork-url> && cd nis2-assessment` (or
   download and unzip it).
2. Double-click `index.html`, or open it with
   `File > Open File` in Chromium, Firefox, WebKit/Safari or Edge.
3. No server and no network are needed. A strict
   `<meta http-equiv="Content-Security-Policy">` tag keeps the page
   self-contained, and JSON import/export use the File API and Blob
   downloads, which both work from `file://`.

### Option B — serve the folder statically

Any static server works. From the repository root run:

```sh
python3 -m http.server 8000
```

then open `http://localhost:8000/`. Alternatives such as
`npx serve .`, `python -m http.server` or your host's static file
server behave the same. No build step is required to view the app;
run `npm run build:data` only after editing `data/*.json`.

### Keeping your answers (localStorage caveat)

- Answers autosave to `localStorage` on every change (see
  `js/state.js`, guarded with `try/catch` so a blocked store never
  breaks the survey).
- From `file://`, each browser may scope `localStorage` differently
  per file path, and private/incognito windows may block or discard
  it. Moving or renaming the folder can also hide a previously saved
  state.
- For anything you want to keep, use **Export JSON**
  (`nis2-assessment-<org>-<date>.json`) and re-import it later. The
  exported report is the portable source of truth, not the browser
  store.

## Deploy your own

The app is a static folder (`index.html`, `css/`, `js/`, `data/`,
`vendor/`). It needs no backend and makes no runtime network calls,
so any static host works. All paths are relative, so the app also
works under a sub-path such as `https://<user>.github.io/<repo>/`.

### GitHub Pages (fork steps)

1. Fork this repository on GitHub (`Fork > Create a new fork`).
2. In your fork go to `Settings > Pages` and, under
   `Build and deployment`, select `GitHub Actions` as the source.
3. Push to (or merge into) `main`. The Pages workflow runs the tests
   first and then publishes the repository root.
4. Open `https://<your-user>.github.io/<your-repo>/`. Because links,
   scripts and stylesheets are relative, no base-path configuration
   is needed.
5. To update, edit `data/*.json`, run `npm run build:data`, commit
   the regenerated `data/generated/*.js` files, and push — Pages
   redeploys from `main`.

### Any static host

Copy the repository folder to any static host (for example an
internal web server, object storage with static-website hosting, or
`python3 -m http.server` behind a reverse proxy). Serve it as-is;
no environment variables, redirects or server-side rewrites are
required. Keep the directory structure intact so the relative
`data/generated/*.js` and `vendor/chart.umd.min.js` references keep
resolving.

### Container image (Quay.io & OpenShift)

A `Containerfile` based on `registry.access.redhat.com/ubi9/httpd-24`
serves the same static files on port 8080 as the non-root user
(UID 1001), so it runs under OpenShift's restricted SCC with no extra
privileges. Pre-built multi-arch images (`linux/amd64`, `linux/arm64`)
with attached SPDX SBOM and SLSA provenance attestations are published
by `.github/workflows/container.yml` to Quay.io:

```sh
podman run --rm -p 8080:8080 quay.io/jwesterl/nis2-assessment:latest
```

Or build locally from the repository root:

```sh
podman build -f Containerfile -t nis2-maturity:latest .
podman run --rm -p 8080:8080 nis2-maturity:latest
```

then open `http://localhost:8080/`. Full OpenShift notes — including a
`Deployment` + `Service` + `Route` example with edge TLS — live in
[`docs/openshift.md`](docs/openshift.md).

## Supply-chain visibility demo (NIS2 5.1, 6.2 & 12.4)

This repository's own container image doubles as a live, hands-on
workshop demo of software supply-chain visibility — from OCI labels and
SLSA/SBOM attestations down to RPM signatures, `openssl-libs` package
maintenance/backporting, embedded CPE/buildinfo metadata (with optional live
Red Hat CSAF 2.0 VEX lookup), and the vendored-library blind spot
(`vendor/chart.umd.min.js`) solved with a CycloneDX SBOM:

```sh
# Condensed 6-step interactive walkthrough (pauses between steps; pass --no-pause to run straight through)
./scripts/supply-chain-demo.sh

# Frozen workshop snapshot guaranteed to contain CVE-2026-107494 for live VEX demos
./scripts/supply-chain-demo.sh quay.io/jwesterl/nis2-assessment:demo-cve-2026-107494

# Compare side-by-side against any other base image
./scripts/supply-chain-demo.sh registry.access.redhat.com/ubi9/httpd-24:latest
```

See [`docs/supply-chain-demo.md`](docs/supply-chain-demo.md) for the
extended hands-on lab (SLSA/SPDX blob extraction, `trivy fs`, `trivy sbom`,
`retire`, national authority references, and a 10-minute express presenter guide).

## Automated compliance evidence PoC (OpenSSF Gemara / OSCAL)

To demonstrate bridging ENISA technical controls (`5.1`, `6.2`, `6.6`, `6.10`,
`12.4`) from self-assessment to automated machine evidence, [`compliance-poc/`](compliance-poc/README.md)
includes OpenSSF Gemara Layer 1/2 YAML catalogs (`enisa-nis2-guidance.yaml`,
`container-controls.yaml`), a CycloneDX app SBOM (`vendor-sbom.cdx.json`),
and a lightweight evaluator script:

```sh
./compliance-poc/evaluate.sh quay.io/jwesterl/nis2-assessment:latest \
  --app-sbom compliance-poc/vendor-sbom.cdx.json \
  --json /tmp/evidence.json --markdown /tmp/evidence.md
```

Open **Tab 2 (Maturity Overview) → Automated Technical Evidence (Gemara / OSCAL PoC)**
to import either `evaluate.sh` JSON or standard **NIST OSCAL 1.1.2
`assessment-results`** JSON (e.g. from ComplyTime / `complyctl`) — or click
the built-in samples to preview the Chart.js status breakdown, control table,
and copyable Markdown/JSON reports offline.

## Docs

- [`docs/user-guide.md`](docs/user-guide.md) — end-user guide (Tabs 1–3,
  multi-team instances, scoring, export/import/baseline/share, sample,
  reports, accessibility, legal notices, troubleshooting).
- [`docs/supply-chain-demo.md`](docs/supply-chain-demo.md) — extended
  hands-on supply-chain visibility lab (SBOM, SLSA, VEX, vendored JS
  blind spot) paired with `scripts/supply-chain-demo.sh`.
- [`compliance-poc/README.md`](compliance-poc/README.md) — OpenSSF Gemara
  L1/L2 catalogs, `evaluate.sh`, and ComplyTime / NIST OSCAL evidence PoC.
- [`docs/openshift.md`](docs/openshift.md) — OpenShift deployment guide
  (`Deployment`, `Service`, edge-TLS `Route`, restricted SCC).
- [`docs/content-maintenance.md`](docs/content-maintenance.md) — SA guide:
  add a question and a mapping from the docs alone (field rules,
  neutrality, regenerate + validate + commit, checklist, worked example).
- [`docs/schema-reference.md`](docs/schema-reference.md) — field reference
  for all four schemas (assessment, export, solutions, claims), generated
  bundles and versions.
- [`CHANGELOG.md`](CHANGELOG.md) — version history and policy.

### Official references

- **ENISA Technical Implementation Guidance on Commission Implementing Regulation (EU) 2024/2690, v1.0 (June 2025)** — authoritative source for all 13 chapters and 53 questions (CC BY 4.0): [enisa.europa.eu — NIS2 Technical Implementation Guidance](https://www.enisa.europa.eu/publications/nis2-technical-implementation-guidance) (bundled in this repo as `ENISA_Technical_implementation_guidance_on_cybersecurity_risk_management_measures_version_1.0.pdf`).
- **Swedish Civil Contingencies Agency (MSB), *Digital Supply Chains Under Threat — 50 Recommendations to Strengthen Societal Security* (MSB1955, May 2022)** — supply-chain threat analysis and recommendations informing our supply-chain walkthrough: [rib.msb.se/filer/pdf/29988.pdf](https://rib.msb.se/filer/pdf/29988.pdf).
- **Swedish National Cyber Security Centre (NCSC), *Cybersäkerhetskollen*** — national self-assessment supporting Sweden's *Cybersäkerhetslagen* (SFS 2025:1506): [ncsc.se — Om Cybersäkerhetskollen](https://www.ncsc.se/sv/radgivning-och-stod/arbeta-systematiskt-med-informationssakerhet-och-cybersakerhet/cybersakerhetskollen/om-cybersakerhetskollen/).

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
| `npm run test:e2e` | Playwright end-to-end tests (`file://` and static server) |
| `npm run gate` | Full release gate (`lint`, `validate`, `test`, `build:data`, sync check, `test:e2e`) |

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
