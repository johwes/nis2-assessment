# Supply-Chain Visibility Demo (NIS2 Chapters 5.1, 6.2 & 12.4)

This walkthrough uses this repository's own container image (`quay.io/jwesterl/nis2-assessment:latest`) as a live, hands-on teaching example of **software supply-chain visibility** under NIS2 (ENISA Sections `5.1`, `6.2`, and `12.4`) and the EU Cyber Resilience Act (CRA).

> **Condensed live walkthrough script:** Run `./scripts/supply-chain-demo.sh` (pauses interactively by default; pass `--no-pause` to run straight through, or pass any other image URL / `@sha256:<digest>` to compare side-by-side) for a 6-step live terminal walkthrough. *(Short on time? For a 10-minute express version, focus on **Steps 3, 4, and 6**.)* This document is the **extended hands-on lab** covering SLSA/SPDX blob extraction, `trivy fs`, `trivy sbom` for vendored JS, and `retire`.

## The Core Lesson ("Meal vs. Ingredients")

Even when you:
1. Build on a **trusted, vendor-supported base image** (`registry.access.redhat.com/ubi9/httpd-24:latest` — signed RPMs built by Red Hat), **and**
2. Attach a **build-time SBOM and SLSA provenance** to your own container build (via GitHub Actions / Buildx), **and**
3. Pass a **VEX/CSAF-filtered vulnerability gate** in CI (no actionable HIGH/CRITICAL CVEs reported by your scanner),

you can *still* have **blind spots** in what is actually running in production:
- **Container provenance only covers *your* assembly** — it proves how GitHub Actions built the container image, *not* how third-party open-source libraries dropped inside it were built or who patches them.
- **Standard SCA scanners only see declared manifests** (`package-lock.json`, `pom.xml`, `requirements.txt`) or OS RPM databases — any **vendored or copied open-source file** (like `vendor/chart.umd.min.js` in this app!) is completely invisible to `trivy fs` and `trivy image` unless tracked explicitly in an SBOM.

---

## Step 1 — Inspect the Container Image (OS Layer vs. App Layer)

### 1a. Scan the container with Trivy
```bash
trivy image quay.io/jwesterl/nis2-assessment:latest
```
**What it does:** Pulls the image manifest/layers from Quay.io and scans the OS package database (RPM) and any language package manifests it recognises.  
**What to point out:** Trivy identifies the **Red Hat Enterprise Linux 9 (UBI)** OS layer cleanly — and does **not** list `vendor/chart.umd.min.js` at all. *(Note: a raw `trivy image` scan without Red Hat CSAF/VEX filtering will report noisy LOW/MEDIUM/HIGH version-matched findings on RHEL packages whose fixes are backported; apply Red Hat VEX/CSAF via `--vex` or a Red Hat-aware scanner such as Clair/RHACS using `/usr/share/buildinfo/content-sets.json` to filter out unaffected backports.)*

### 1b. Generate a CycloneDX SBOM and group components by supplier
```bash
trivy image --format cyclonedx -q quay.io/jwesterl/nis2-assessment:latest \
  | jq '.components | sort_by([.type, (.supplier.name // "NO_SUPPLIER")]) | group_by([.type, (.supplier.name // "NO_SUPPLIER")]) | map({type: .[0].type, supplier: (.[0].supplier.name // "NO_SUPPLIER"), count: length})'
```
**What it does:** Generates a CycloneDX SBOM from the container image on the fly and counts components grouped by type and supplier.  
**What to point out:** The OS RPMs have a clear supplier (`Red Hat, Inc.`), while non-RPM application files have no OS-level supplier metadata.

### 1c. Contrast Red Hat-owned RPMs vs. vendored upstream JS inside the container
```bash
# Every OS package in the base image carries a Red Hat vendor signature
podman run --rm --entrypoint rpm quay.io/jwesterl/nis2-assessment:latest \
  -qa --qf '%{VENDOR}\n' | sort | uniq -c

# Contrast with our vendored upstream library (not owned by any RPM / vendor)
podman run --rm --entrypoint rpm quay.io/jwesterl/nis2-assessment:latest \
  -qf /var/www/html/vendor/chart.umd.min.js
```
**What it does:** Queries the RPM database inside the container. The first command shows 100% of OS software packages come from `Red Hat, Inc.` (any `2 (none)` entries are `gpg-pubkey-*` pseudo-packages storing Red Hat's imported GPG public signing keys); the second returns `file /var/www/html/vendor/chart.umd.min.js is not owned by any package`.  
**What to point out:** The moment you layer upstream libraries on top of a trusted base image, those files sit outside the OS vendor's RPM trust boundary.

### 1d. Optional: Fetch a live Red Hat CSAF 2.0 VEX document & pass `--vex` to Trivy
*(Requires internet access to `security.access.redhat.com`; we intentionally do not commit cached third-party VEX files to git. For a repeatable workshop snapshot guaranteed to contain `CVE-2026-107494` on `openssl-libs`, use `quay.io/jwesterl/nis2-assessment:demo-cve-2026-107494` while `:latest` stays patched.)*
```bash
# Pick the first HIGH/CRITICAL CVE reported by Trivy and fetch Red Hat's live CSAF 2.0 VEX JSON
CVE=$(trivy image --quiet --severity HIGH,CRITICAL --format json quay.io/jwesterl/nis2-assessment:latest \
  | jq -r '[.Results[]?.Vulnerabilities[]?.VulnerabilityID | select(startswith("CVE-"))] | first')
YEAR=$(echo "$CVE" | cut -d'-' -f2)
curl -fsSL "https://security.access.redhat.com/data/csaf/v2/vex/${YEAR}/${CVE,,}.json" -o /tmp/rh-vex.json

# Inspect Red Hat's authoritative CSAF VEX status (known_affected / fixed / known_not_affected)
jq '{cve: .vulnerabilities[0].cve, category: .document.category, severity: .document.aggregate_severity.text, title: .vulnerabilities[0].title}' /tmp/rh-vex.json

# Pass a CSAF or OpenVEX document to Trivy so not_affected findings are suppressed with an audit trail
trivy image --severity HIGH,CRITICAL --show-suppressed --vex /tmp/rh-vex.json quay.io/jwesterl/nis2-assessment:latest
```
**What it does:** Pulls Red Hat's live machine-readable CSAF 2.0 VEX document for a CVE on demand and demonstrates how Trivy (`--vex`), Clair, and RHACS consume VEX statements for auditable vulnerability triage (ENISA `6.10`).

---

## Step 2 — Inspect the Attached Buildx SBOM & SLSA Provenance (Podman + Skopeo)

Our GitHub Actions workflow (`.github/workflows/container.yml`) builds multi-arch images (`amd64` + `arm64`) with `sbom: true` and `provenance: true`.

### 2a. List the OCI index (images + attestation manifests)
```bash
skopeo inspect --raw docker://quay.io/jwesterl/nis2-assessment:latest \
  | jq '.manifests[] | {digest, arch: .platform.architecture, type: .annotations["vnd.docker.reference.type"], forImage: .annotations["vnd.docker.reference.digest"]}'
```
**What it does:** Queries the remote OCI image index directly (no local pull required) and shows the four entries: two runnable container images (`amd64`, `arm64`) and two `attestation-manifest` entries (one per architecture, linked via `forImage`).

### 2b. Pull and read the `amd64` SLSA provenance & SPDX SBOM
```bash
# Grab the first attestation manifest digest (amd64)
ATT_DIGEST=$(skopeo inspect --raw docker://quay.io/jwesterl/nis2-assessment:latest \
  | jq -r '.manifests[] | select(.annotations["vnd.docker.reference.type"]=="attestation-manifest") | .digest' \
  | head -n 1)

# Copy just the small attestation manifest to a local OCI directory
rm -rf /tmp/nis2-att
skopeo copy docker://quay.io/jwesterl/nis2-assessment@${ATT_DIGEST} oci:/tmp/nis2-att

# Print the SLSA build provenance (GitHub Actions builder + UBI 9 base digest)
SLSA=$(jq -r '.layers[] | select(.annotations["in-toto.io/predicate-type"] | contains("slsa")) | .digest' \
  /tmp/nis2-att/blobs/sha256/${ATT_DIGEST#sha256:})
jq '.predicate | {builder: .runDetails.builder.id, baseImages: .buildDefinition.resolvedDependencies}' \
  /tmp/nis2-att/blobs/sha256/${SLSA#sha256:}

# Print the SPDX SBOM summary grouped by supplier
SBOM=$(jq -r '.layers[] | select(.annotations["in-toto.io/predicate-type"] | contains("spdx")) | .digest' \
  /tmp/nis2-att/blobs/sha256/${ATT_DIGEST#sha256:})
jq '.predicate.packages | group_by(.supplier // .originator // "NO_SUPPLIER") | map({supplier: (.[0].supplier // .[0].originator // "NO_SUPPLIER"), count: length})' \
  /tmp/nis2-att/blobs/sha256/${SBOM#sha256:}
```
**What it does:** Downloads only the attestation manifest and extracts the in-toto SLSA provenance and SPDX SBOM JSON blobs.  
**What to point out:** SLSA provenance here proves *our* CI pipeline built the image on top of `ubi9/httpd-24@sha256:...`. Under the SLSA specification, build levels describe a specific artifact and **do not transfer** to upstream dependencies pulled into it.

---

## Step 3 — Expose the Blind Spot on Upstream & Vendored Libraries

### 3a. Scan the repo's manifest with Trivy (and Snyk)
```bash
# Default scan hides devDependencies (returns 0 packages — and misses vendor/chart.umd.min.js!)
trivy fs --scanners vuln,license .

# Include devDependencies to see the 3 Playwright npm packages pulled from registry.npmjs.org
trivy fs --include-dev-deps --scanners vuln,license .

# Snyk equivalent (prints full upstream dependency tree)
snyk test --dev --print-deps
snyk container test quay.io/jwesterl/nis2-assessment:latest --file=Containerfile
```
**What it does:** Scans `package-lock.json` for vulnerabilities and licences.  
**What to point out:**
1. Our app has only 3 dev-only npm packages (`playwright*`, Apache-2.0, 0 CVEs) — in a typical Node.js, Java, or Python app, this step prints hundreds of transitive libraries pulled straight from public registries (`npmjs.org`, Maven Central, PyPI) with no vendor SLA or build provenance.
2. **Crucially**, `vendor/chart.umd.min.js` (Chart.js 4.6.2 — the *only* third-party library actually shipping to users' browsers!) is **completely invisible** to `trivy fs` because it is a vendored file rather than a manifest entry.

### 3b. Verify the vendored file's integrity (SHA-256)
```bash
echo "3f288f4f26882c26b58931fb586a9b4f30370b5de38d69dc005b0bd05b08e113  vendor/chart.umd.min.js" | sha256sum -c -
```
**What it does:** Verifies that `vendor/chart.umd.min.js` still matches the pinned SHA-256 recorded in `vendor/README.md`.

### 3c. Scan the vendored library via a CycloneDX SBOM (`trivy sbom`)
```bash
cat <<'EOF' > /tmp/vendor-sbom.cdx.json
{
  "bomFormat": "CycloneDX",
  "specVersion": "1.5",
  "version": 1,
  "components": [
    {
      "type": "library",
      "name": "chart.js",
      "version": "4.6.2",
      "purl": "pkg:npm/chart.js@4.6.2",
      "hashes": [{ "alg": "SHA-256", "content": "3f288f4f26882c26b58931fb586a9b4f30370b5de38d69dc005b0bd05b08e113" }]
    }
  ]
}
EOF

trivy sbom /tmp/vendor-sbom.cdx.json
```
**What it does:** Feeds Trivy a minimal CycloneDX 1.5 SBOM with the library's Package URL (`pkg:npm/chart.js@4.6.2`) and SHA-256 digest so Trivy can check it against its vulnerability database.  
*(Tip for live demos: temporarily change `"4.6.2"` to `"2.9.3"` in `/tmp/vendor-sbom.cdx.json` and re-run `trivy sbom` to show Trivy flagging CVEs immediately once the component is visible in an SBOM.)*

### 3d. Fingerprint loose/vendored JS files directly (optional)
```bash
npx retire --path vendor/
```
**What it does:** Fingerprints standalone/minified JavaScript files by filename, hash, and content patterns when no package manifest or SBOM exists.

---

## Step 4 — Base-Image Traceability Talking Point (Commercial vs. Community Rebuilds)

In NIS2 `5.1` and `6.1` workshops, teams often ask how choosing a **vendor-supported base image** (such as UBI / RHEL) compares to a **rolling upstream stream** (such as CentOS Stream), a **free downstream community rebuild**, or a **commercially supported rebuild**:
- **Rolling upstream streams** sit *before* enterprise releases — good for development/testing, but without multi-year minor-version freezes or commercial support SLAs.
- **Free downstream community rebuilds** are *not* banned by NIS2, but under **ENISA v1.0 §5.1 (pp. 66 & 72)** a free community project without a contract is not a direct supplier and cannot be bound to compliance obligations — shifting the full burden of documented risk assessment, CVE monitoring/triage (without embedded CPE manifests), and patch-lag fallback planning onto the customer. Nor does a free community project carry EU CRA manufacturer CE marking (Recital 18 / Art. 24).
- **Commercially supported downstream rebuilds** operate on a *rebuild-and-own* model: they establish a contractual supplier relationship (and under EU CRA must independently own their PSIRT, 24h/72h reporting, SBOM/VEX, FIPS validations, and CE marking). Before treating a commercial rebuild as interchangeable with RHEL in a NIS2 `5.1` supplier file, ask three objective due-diligence questions: **(1) embargo-to-patch clock** on critical CVEs, **(2) machine-readable CSAF/VEX + embedded CPE sample**, and **(3) lifecycle/EOL and support SLA terms**.
- **Production takeaway:** Keep production containers on a supported, verifiable base image (`Containerfile` stays on `ubi9/httpd-24`, backed by Red Hat's support SLA, 10-year security lifecycle, direct embargoed CVE response, and native CPE + CSAF 2.0 VEX), **and** close the application-layer gap by routing third-party libraries through governed sources that ship signed SBOMs, VEX/CSAF advisories, and SLSA Level 3 build provenance automatically.

---

## Further Reading & National Authority References

- **Swedish Civil Contingencies Agency (MSB), *Digital Supply Chains Under Threat — 50 Recommendations to Strengthen Societal Security* (MSB1955, May 2022):** [rib.msb.se/filer/pdf/29988.pdf](https://rib.msb.se/filer/pdf/29988.pdf) — particularly Recommendations **#11** (single-upstream fourth-party dependencies), **#15** (regular supply-chain inventory), **#16** (verifying deliverables before installation/use), and **#20, #23, #25–#26** (supplier supply-chain control, vulnerability transparency, delivery SLAs, and integrity guarantees).
- **Swedish National Cyber Security Centre (NCSC), *Cybersäkerhetskollen* (*It-säkkollen* & *Leveranskedjekollen*):** [ncsc.se — Om Cybersäkerhetskollen](https://www.ncsc.se/sv/radgivning-och-stod/arbeta-systematiskt-med-informationssakerhet-och-cybersakerhet/cybersakerhetskollen/om-cybersakerhetskollen/) — Sweden's official national self-assessment tool supporting *Cybersäkerhetslagen* (SFS 2025:1506, Sweden's NIS2 transposition).
- **Automated Evidence PoC (OpenSSF Gemara + ComplyTime / NIST OSCAL):** [`compliance-poc/README.md`](../compliance-poc/README.md) — translates ENISA `5.1`, `6.2`, `6.6`, `6.10`, and `12.4` into Gemara Layer 1/2 YAML catalogs, automated container evaluation, and machine-readable JSON/OSCAL evidence viewable offline in Tab 2 of the web app.
