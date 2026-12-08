# NIS2 Compliance-as-Code PoC (OpenSSF Gemara + ComplyTime / OSCAL Bridge)

This directory is a lightweight, self-contained proof of concept showing how the **technical supply-chain controls** from the NIS2 Maturity Survey (`5.1`, `6.2`, `6.6`, `6.10`, `12.4`) translate from regulatory prose into **machine-readable OpenSSF Gemara catalogs**, **automated container evaluation**, and **audit-ready JSON + Markdown evidence** that can be imported directly into the web app.

*(Organisational, HR, governance, crisis-management, and physical security controls are intentionally left in the human survey — this PoC focuses strictly on controls a machine can verify.)*

## Architecture (Gemara 7-Layer Mapping)

| Gemara Layer | Artifact in this PoC | Production Path (`complyctl` / OSCAL) |
|---|---|---|
| **L1 — Guidance** | `gemara/enisa-nis2-guidance.yaml` (`GuidanceCatalog`) | Validated with `cue vet` against `github.com/gemaraproj/gemara` |
| **L2 — Controls** | `gemara/container-controls.yaml` (`ControlCatalog`) | Packaged into an OCI `complypack` artifact |
| **L3 — Policy** | Target baseline (`NIS2-SC-01`..`06`) | Organisation-specific policy parameters in `complyctl` |
| **L4 — Target** | Any container image (e.g. `quay.io/jwesterl/nis2-assessment:latest`) | RHEL hosts, OpenShift clusters, CI/CD pipelines |
| **L5 — Evaluation** | `evaluate.sh` (`skopeo` + `podman` + `jq`) | `complyctl` driving OpenSCAP, OPA/Conforma, and Ampel providers |
| **L6 — Enforcement** | CI / admission gate (out of scope for PoC) | RHTAS + Conforma blocking non-compliant builds/deploys |
| **L7 — Audit** | Machine-readable JSON + Human-readable Markdown (importable into the web app) | Standardized NIST **OSCAL `assessment-results`**, SARIF, and Markdown |

## Quick Start

```bash
# 1. Evaluate our shipping image (5/6 PASS, 1 FAIL on vendored Chart.js blind spot)
./compliance-poc/evaluate.sh quay.io/jwesterl/nis2-assessment:latest \
  --json /tmp/ubi9-gap.json --markdown /tmp/ubi9-gap.md

# 2. Close the vendored-JS blind spot by supplying the CycloneDX app SBOM (6/6 PASS)
./compliance-poc/evaluate.sh quay.io/jwesterl/nis2-assessment:latest \
  --app-sbom compliance-poc/vendor-sbom.cdx.json \
  --json /tmp/ubi9-pass.json --markdown /tmp/ubi9-pass.md

# 3. Compare against a community EL 9 base image (flags missing SLSA, CPE/buildinfo, and community SLA WARN)
./compliance-poc/evaluate.sh <any-community-el9-base-image> \
  --json /tmp/community-evidence.json
```

Then open the **NIS2 Maturity Survey** web app → **Tab 2 (Results & Gap Analysis)** → **Automated Compliance Evidence (Gemara PoC)** and click **Import Evidence JSON** to view the Chart.js breakdown, control cards, and copyable Markdown/JSON reports offline in the browser.

## Validating the Gemara YAML Schemas (Optional)

If you have the [CUE CLI](https://cuelang.org/) installed:

```bash
cue vet -c -d '#GuidanceCatalog' github.com/gemaraproj/gemara@latest compliance-poc/gemara/enisa-nis2-guidance.yaml
cue vet -c -d '#ControlCatalog'  github.com/gemaraproj/gemara@latest compliance-poc/gemara/container-controls.yaml
```
