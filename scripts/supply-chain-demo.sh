#!/usr/bin/env bash
# Interactive, narrated supply-chain traceability demo for NIS2 (ENISA 5.1, 6.2, 12.4).
#
# Usage:
#   ./scripts/supply-chain-demo.sh                                          # defaults to quay.io/jwesterl/nis2-assessment:latest (public Quay repo)
#   ./scripts/supply-chain-demo.sh quay.io/jwesterl/nis2-assessment:demo-cve-2026-107494  # frozen workshop snapshot (guaranteed OpenSSL CVE + CSAF VEX)
#   ./scripts/supply-chain-demo.sh registry.access.redhat.com/ubi9/httpd-24:latest
#   ./scripts/supply-chain-demo.sh <any-community-el9-base-image>           # compare like-for-like major version (EL 9 vs UBI 9); watch Docker Hub rate limits in workshops
#   ./scripts/supply-chain-demo.sh --no-pause <image>                       # run straight through without waiting
#
# Note: This script is the condensed 6-step live walkthrough. For the extended
# hands-on lab (extracting SLSA/SPDX blobs, trivy fs, trivy sbom, retire), see
# docs/supply-chain-demo.md.
#
# Requires: podman, skopeo, jq (optional: trivy).

set -euo pipefail

# Pause interactively by default when attached to a terminal
if [ -t 0 ] && [ -t 1 ]; then
  PAUSE=true
else
  PAUSE=false
fi
IMAGE=""

for arg in "$@"; do
  case "$arg" in
    --no-pause|-y)
      PAUSE=false
      ;;
    --pause|-p)
      PAUSE=true
      ;;
    --help|-h)
      sed -n '2,15p' "$0" | sed 's/^# \{0,1\}//'
      exit 0
      ;;
    *)
      IMAGE="$arg"
      ;;
  esac
done

IMAGE="${IMAGE:-quay.io/jwesterl/nis2-assessment:latest}"

# Check required tools
for bin in podman skopeo jq; do
  if ! command -v "$bin" >/dev/null 2>&1; then
    echo "ERROR: '$bin' is required but not installed on PATH." >&2
    exit 1
  fi
done

# ANSI styling (disabled automatically when piped or when NO_COLOR is set)
if [ -t 1 ] && [ -z "${NO_COLOR:-}" ]; then
  C_RESET=$'\033[0m'
  C_BOLD=$'\033[1m'
  C_DIM=$'\033[2m'
  C_CYAN=$'\033[1;36m'
  C_YELLOW=$'\033[1;33m'
  C_GREEN=$'\033[1;32m'
  C_BLUE=$'\033[0;34m'
else
  C_RESET=""
  C_BOLD=""
  C_DIM=""
  C_CYAN=""
  C_YELLOW=""
  C_GREEN=""
  C_BLUE=""
fi

hr() {
  printf '%s────────────────────────────────────────────────────────────────────────────────%s\n' "${C_DIM}" "${C_RESET}"
}

banner() {
  echo ""
  printf '%s┌──────────────────────────────────────────────────────────────────────────────┐%s\n' "${C_CYAN}" "${C_RESET}"
  printf '%s│%s %-76s %s│%s\n' "${C_CYAN}" "${C_BOLD}" "$1" "${C_CYAN}" "${C_RESET}"
  printf '%s└──────────────────────────────────────────────────────────────────────────────┘%s\n' "${C_CYAN}" "${C_RESET}"
}

show_cmd() {
  echo ""
  printf '%sCommand:%s %s%s%s\n' "${C_DIM}" "${C_RESET}" "${C_BLUE}" "$1" "${C_RESET}"
  hr
}

indent() {
  sed 's/^/  /'
}

explain() {
  echo ""
  printf '%s▶ What you are seeing:%s\n' "${C_YELLOW}" "${C_RESET}"
  while IFS= read -r line; do
    if [ -n "$line" ]; then
      printf '  %s\n' "$line"
    else
      echo ""
    fi
  done <<< "$1"
}

step_pause() {
  if [ "$PAUSE" = true ]; then
    echo ""
    printf '%s[Press any key to continue, or Ctrl+C to quit]%s ' "${C_GREEN}" "${C_RESET}"
    read -rsn1 REPLY || true
    echo ""
  fi
}

banner "NIS2 Supply-Chain Traceability Walkthrough (ENISA 5.1, 6.2 & 12.4)"
echo ""
printf '  %sTarget image:%s %s%s%s\n' "${C_BOLD}" "${C_RESET}" "${C_GREEN}" "${IMAGE}" "${C_RESET}"
echo "  Condensed 6-step live walkthrough of supply-chain evidence on the image."
echo "  (See docs/supply-chain-demo.md for the extended SBOM/SLSA extraction lab.)"
echo "  Re-run with any other image URL or @sha256:<digest> to compare side-by-side."
step_pause

# ---------------------------------------------------------------------------
# STEP 1: Image-level OCI labels & build metadata
# ---------------------------------------------------------------------------
banner "STEP 1 of 6 — Image-Level Traceability Labels (skopeo inspect)"
show_cmd "skopeo inspect docker://${IMAGE} | jq '{Digest, Created, AppSource, AppRevision, BaseVendor, BaseName, BaseRelease, BaseVCSRef, BaseCatalogURL}'"

skopeo inspect "docker://${IMAGE}" | jq '{
  Digest,
  Created,
  AppSource: .Labels["org.opencontainers.image.source"],
  AppRevision: .Labels["org.opencontainers.image.revision"],
  BaseVendor: (.Labels.vendor // .Labels["org.opencontainers.image.vendor"]),
  BaseName: (.Labels.name // .Labels["org.opencontainers.image.title"]),
  BaseRelease: (.Labels.release // .Labels["org.opencontainers.image.version"]),
  BaseVCSRef: .Labels["vcs-ref"],
  BaseCatalogURL: (.Labels.url // .Labels["org.opencontainers.image.url"])
}' | indent

explain "• So what: These labels tell you which repo commit and OS base this running
  container claims to come from—your starting point for an asset inventory.
• Two layers of labels live on the image:
    - AppSource + AppRevision (from CI): your app's git repo and exact commit
      (inspect directly at <AppSource>/commit/<AppRevision>). Note: on the
      default image, github.com/johwes/… pushes to quay.io/jwesterl/… (different
      GitHub vs. Quay handles for the same repo owner, verifiable in Step 2).
    - BaseVendor / BaseName / BaseVCSRef (inherited from the base image):
      BaseVCSRef is the OS vendor's internal container dist-git commit—not your
      app repo. Look up BaseName + BaseRelease at BaseCatalogURL.
• How to validate: OCI labels are SELF-DECLARED metadata (anyone can write
  arbitrary LABELs in a Containerfile). They tell you where to look, not proof.
  Validate the app layer via Step 2's SLSA provenance/signatures, and the base
  image via the vendor's image signature + signed RPMs (Steps 3–5).
• NIS2 audit tie-in (ENISA 6.2 & 12.4): provides software asset inventory
  metadata linking a running digest to its app commit and base image."
step_pause

# ---------------------------------------------------------------------------
# STEP 2: Multi-arch OCI index & attached SBOM / SLSA attestations
# ---------------------------------------------------------------------------
banner "STEP 2 of 6 — OCI Manifest Index & Attestations (skopeo inspect --raw)"
show_cmd "skopeo inspect --raw docker://${IMAGE} | jq '.manifests[] | {digest, arch, type, forImage}'"

MANIFEST_OUT=$(skopeo inspect --raw "docker://${IMAGE}" 2>/dev/null || true)
if echo "${MANIFEST_OUT}" | jq -e '.manifests' >/dev/null 2>&1; then
  echo "${MANIFEST_OUT}" | jq '.manifests[] | {
    digest,
    arch: .platform.architecture,
    type: .annotations["vnd.docker.reference.type"],
    forImage: .annotations["vnd.docker.reference.digest"]
  }' | indent
else
  echo "  (Single-arch manifest — no OCI multi-arch index / attestation-manifest entries found.)"
fi

explain "• So what: Attestations are the receipt from your build system proving this
  container was built by CI (not someone's laptop) alongside a package list.
• Look for entries with type: \"attestation-manifest\".
• When present, check what is actually inside: quay.io/jwesterl/nis2-assessment
  attaches BOTH an in-toto SPDX SBOM and SLSA build provenance per arch; many
  public base images attach an SBOM only (no SLSA provenance), which is itself
  an important supply-chain contrast.
• NIS2 audit tie-in (ENISA 6.2 & 6.9): serves as build-provenance and SBOM
  evidence that a known CI pipeline built this container layer (proving build
  origin—not absence of vulnerabilities or upstream library provenance)."
step_pause

# ---------------------------------------------------------------------------
# STEP 3: OS package vendor breakdown inside the container
# ---------------------------------------------------------------------------
banner "STEP 3 of 6 — OS Package Vendor Breakdown (rpm -qa)"
show_cmd "podman run --rm --entrypoint rpm ${IMAGE} -qa --qf '%{VENDOR}\n' | sort | uniq -c"

if RPM_VENDORS=$(podman run --rm --entrypoint rpm "${IMAGE}" -qa --qf '%{VENDOR}\n' 2>/dev/null); then
  echo "${RPM_VENDORS}" | sort | uniq -c | indent
  if echo "${RPM_VENDORS}" | grep -q "(none)"; then
    echo ""
    printf '  %sInspecting the (none) entries (imported GPG signing keys):%s\n' "${C_DIM}" "${C_RESET}"
    podman run --rm --entrypoint rpm "${IMAGE}" -qa --qf '%{NAME}-%{VERSION} | %{SUMMARY} | %{VENDOR}\n' 2>/dev/null \
      | grep '(none)' | indent || true
  fi
else
  echo "  (rpm is not installed in this image — e.g. Debian/Alpine/distroless base.)"
fi

explain "• So what: If all OS software rows point to a commercially supported OS vendor
  (e.g. 'Red Hat, Inc.'), your OS security lifecycle and support SLA have a
  single accountable owner; if it's a community build, NIS2 5.1 expects a
  documented risk assessment and fallback plan.
• Counts every OS-level RPM inside the container by its declared VENDOR.
• Any '(none)' entries shown above are typically 'gpg-pubkey-*' pseudo-packages
  — RPM stores imported GPG public signing keys inside its own database without
  a Vendor tag (they are the keys used to verify packages, not unsigned software).
• On UBI 9 / RHEL, 100% of actual OS software packages report 'Red Hat, Inc.';
  on a community rebuild, you will see a community vendor with no commercial SLA.
• NIS2 audit tie-in (ENISA 5.1 & 6.1): evidences whether your OS layer comes
  from a contractually supported supplier (or flags community stacks that need a
  documented risk assessment and support/patch plan)."
step_pause

# ---------------------------------------------------------------------------
# STEP 4: Deep-dive on a single security-critical package (openssl-libs)
# ---------------------------------------------------------------------------
banner "STEP 4 of 6 — Package Origin, Signature & Maintainers (openssl-libs)"
show_cmd "podman run --rm --entrypoint rpm ${IMAGE} -qi openssl-libs | grep -E 'Name|Version|Release|Vendor|Packager|Build Host|Source RPM|Signature'"

if OPENSSL_INFO=$(podman run --rm --entrypoint rpm "${IMAGE}" -qi openssl-libs 2>/dev/null); then
  echo "${OPENSSL_INFO}" | grep -E "Name|Version|Release|Vendor|Packager|Build Host|Source RPM|Signature" | indent
  echo ""
  printf '  %sRecent RPM changelog (who packaged & backported the updates):%s\n' "${C_DIM}" "${C_RESET}"
  show_cmd "podman run --rm --entrypoint rpm ${IMAGE} -q --changelog openssl-libs | head -n 15"
  podman run --rm --entrypoint rpm "${IMAGE}" -q --changelog openssl-libs 2>/dev/null | head -n 15 | indent || true
else
  echo "  (openssl-libs RPM not found in this image.)"
fi

explain "• So what: Check whether the vendor signing your security packages is the same
  entity maintaining and backporting the updates—or a downstream rebuilder.
• Compare WHO BUILT/SIGNED the RPM (Vendor, Build Host, Signature) against
  WHO MAINTAINED/BACKPORTED THE PACKAGE in the changelog above:
• On Red Hat UBI/RHEL: the builder (Red Hat, Inc. via its Brew/Konflux build
  system, shown in Build Host above) and the package maintainers in the changelog
  are the same legal entity—integrating and backporting upstream fixes (including
  under CVE embargo) backed by commercial support SLAs, a 10-year security
  lifecycle, and native CSAF 2.0 VEX feeds.
• On a downstream community rebuild: Vendor/Build Host/Signature belong to the
  community rebuild farm, while the changelog still shows the upstream OS
  maintainers who packaged and backported the fixes—normal OSS history, but it
  makes an extra downstream hop (single-upstream dependency) visible to GRC.
• Why this matters for NIS2 (Article 21(2)(d) — ENISA 5.1 & 6.6):
  - Supply chain (5.1, pp. 66 & 72): NIS2 does not ban community OSS, but free
    community projects are not contractual suppliers—so the customer owns the
    risk assessment, CVE triage, and fallback plan. Even with paid third-party
    support on a rebuild, ask for: (1) embargo-to-patch clock, (2) CSAF/VEX +
    CPE sample, and (3) lifecycle/EOL and support SLA terms.
  - Patching (6.6): To stay compatible with upstream, a downstream rebuild
    typically waits for upstream source/packages to be published rather than
    maintaining independent backports—affecting urgent CVE turnaround."
step_pause

# ---------------------------------------------------------------------------
# STEP 5: Embedded CPE / content-manifest metadata (/usr/share/buildinfo & /root/buildinfo)
# ---------------------------------------------------------------------------
banner "STEP 5 of 6 — Embedded Security & CPE Metadata (buildinfo)"
show_cmd "podman run --rm --user 0 --entrypoint sh ${IMAGE} -c 'ls -la /usr/share/buildinfo/ /root/buildinfo/ 2>/dev/null'"

BUILDINFO=$(podman run --rm --user 0 --entrypoint sh "${IMAGE}" -c 'ls -la /usr/share/buildinfo/ /root/buildinfo/ 2>/dev/null' || true)
if [ -n "${BUILDINFO}" ]; then
  echo "${BUILDINFO}" | indent
else
  echo "  (Neither /usr/share/buildinfo/ nor /root/buildinfo/ exists in this image.)"
fi

explain "• So what: Without embedded product IDs (CPEs), vulnerability scanners guess
  from version numbers and flood teams with false alarms on backported fixes.
• Note: --user 0 is used for read-only inspection because the image runs as
  non-root UID 1001, which cannot list the legacy /root/buildinfo/ directory.
• Red Hat UBI/RHEL images embed content-set / CPE metadata (/usr/share/buildinfo/
  content-sets.json as the canonical path, plus legacy /root/buildinfo/) so
  Red Hat-aware scanners (Trivy, Clair, RHACS) match exact CSAF/VEX advisories
  on backported CVE fixes—greatly reducing version-number false positives.
• Images without embedded CPE manifests force scanners to fall back to generic
  heuristics or lagging downstream errata feeds.
• NIS2 audit tie-in (ENISA 6.6 & 6.10): accurate CPE + VEX/CSAF matching turns
  noisy vulnerability scans into reliable, auditable CVE triage and SLA records."

if [ "$PAUSE" = true ] && command -v trivy >/dev/null 2>&1 && command -v curl >/dev/null 2>&1; then
  echo ""
  printf '%s[Optional — requires internet access to security.access.redhat.com]%s\n' "${C_DIM}" "${C_RESET}"
  printf '%sFetch a live Red Hat CSAF 2.0 VEX document for a CVE found in this image? [y/N]:%s ' "${C_GREEN}" "${C_RESET}"
  read -rsn1 VEX_ANS || VEX_ANS=""
  echo ""
  if [ "${VEX_ANS}" = "y" ] || [ "${VEX_ANS}" = "Y" ]; then
    show_cmd "trivy image --quiet --severity HIGH,CRITICAL --format json ${IMAGE} | jq (pick first CVE) + curl Red Hat CSAF VEX"
    VEX_TMP=$(mktemp /tmp/rh-vex.XXXXXX.json)
    FIRST_CVE=$(trivy image --quiet --severity HIGH,CRITICAL --format json "${IMAGE}" 2>/dev/null \
      | jq -r '[.Results[]?.Vulnerabilities[]?.VulnerabilityID | select(startswith("CVE-"))] | first // empty')
    if [ -n "${FIRST_CVE}" ]; then
      CVE_YEAR=$(echo "${FIRST_CVE}" | cut -d'-' -f2)
      CVE_LOWER=$(echo "${FIRST_CVE}" | tr '[:upper:]' '[:lower:]')
      VEX_URL="https://security.access.redhat.com/data/csaf/v2/vex/${CVE_YEAR}/${CVE_LOWER}.json"
      printf '  Selected CVE from Trivy scan: %s%s%s\n' "${C_BOLD}" "${FIRST_CVE}" "${C_RESET}"
      printf '  Fetching: %s\n' "${VEX_URL}"
      if curl -fsSL "${VEX_URL}" -o "${VEX_TMP}" 2>/dev/null; then
        jq '{
          cve: .vulnerabilities[0].cve,
          category: .document.category,
          csaf_version: .document.csaf_version,
          severity: .document.aggregate_severity.text,
          title: .vulnerabilities[0].title,
          rhel9_affected: ([.vulnerabilities[0].product_status.known_affected[]? | select(contains("red_hat_enterprise_linux_9"))] | .[0:3]),
          rhel9_fixed_or_not_affected_count: (([.vulnerabilities[0].product_status.fixed[]?, .vulnerabilities[0].product_status.known_not_affected[]?]) | length)
        }' "${VEX_TMP}" | indent
        explain "• You just pulled Red Hat's live, machine-readable CSAF 2.0 VEX document
  for ${FIRST_CVE} directly from security.access.redhat.com.
• Scanners like Trivy ('trivy image --vex <file> --show-suppressed'), Clair,
  and RHACS consume CSAF/OpenVEX documents to separate genuinely affected
  packages from 'not_affected' ones with an auditable justification (ENISA 6.10)."
      else
        echo "  (Could not fetch ${VEX_URL} — offline or no Red Hat CSAF VEX published for this CVE.)"
      fi
    else
      echo "  (No HIGH/CRITICAL CVEs reported by Trivy for this image — re-run with"
      echo "   quay.io/jwesterl/nis2-assessment:demo-cve-2026-107494 for a frozen VEX demo.)"
    fi
    rm -f "${VEX_TMP}"
  fi
fi
step_pause

# ---------------------------------------------------------------------------
# STEP 6: Application-layer blind spot (vendored JS & Trivy)
# ---------------------------------------------------------------------------
banner "STEP 6 of 6 — App-Layer Blind Spot (6a: Vendored File, 6b: SBOM Summary)"

printf '  %s6a. Checking for vendored app-layer library (skips on bare OS base images):%s\n' "${C_DIM}" "${C_RESET}"
HAS_VENDOR_JS=false
if podman run --rm --user 0 --entrypoint sh "${IMAGE}" -c 'test -f /var/www/html/vendor/chart.umd.min.js' 2>/dev/null; then
  HAS_VENDOR_JS=true
  show_cmd "podman run --rm --entrypoint rpm ${IMAGE} -qf /var/www/html/vendor/chart.umd.min.js"
  (podman run --rm --entrypoint rpm "${IMAGE}" -qf /var/www/html/vendor/chart.umd.min.js 2>&1 || true) | indent

  explain "• So what: Even on a fully supported OS base, any third-party library copied
  into your app sits outside the OS vendor's trust boundary and scanner radar.
• /var/www/html/vendor/chart.umd.min.js (Chart.js 4.6.2) is NOT owned by any RPM!
• Even on a 100% Red Hat-signed UBI 9 base, any third-party JS/Java/Python
  library copied or pulled from public upstream sits outside the OS trust boundary.
• NIS2 audit tie-in (ENISA 6.2, 6.10 & 12.4): manifest-only scanners ('trivy fs .')
  miss vendored files completely. Recording them in a CycloneDX SBOM (PURL +
  SHA-256) or consuming libraries from a governed repo gives auditors the complete
  software inventory needed to answer 'are we affected by this CVE?' in hours."
else
  echo ""
  echo "  (No /var/www/html/vendor/chart.umd.min.js in this image — expected on bare OS base images.)"
fi

echo ""
printf '  %s6b. CycloneDX SBOM supplier grouping (runs on any image when trivy is installed):%s\n' "${C_DIM}" "${C_RESET}"
if command -v trivy >/dev/null 2>&1; then
  show_cmd "trivy image --quiet --format cyclonedx ${IMAGE} | jq (component count by type & supplier)"
  trivy image --quiet --format cyclonedx "${IMAGE}" \
    | jq '.components | sort_by([.type, (.supplier.name // "NO_SUPPLIER")]) | group_by([.type, (.supplier.name // "NO_SUPPLIER")]) | map({type: .[0].type, supplier: (.[0].supplier.name // "NO_SUPPLIER"), count: length})' \
    | indent
  explain "• Notice that the CycloneDX SBOM counts the OS RPMs by vendor (plus any
  gpg-pubkey NO_SUPPLIER entries) with ZERO vendored JS libraries.
• Also note: if you run a raw 'trivy image' CVE scan without Red Hat CSAF/VEX
  filtering, version-only matching will over-report backported RHEL fixes—which
  is exactly why Step 5's CPE + VEX metadata matters in practice."

  if [ "${HAS_VENDOR_JS}" = true ]; then
    VENDOR_SBOM=$(mktemp /tmp/vendor-sbom.XXXXXX.cdx.json)
    cat <<'EOF' > "${VENDOR_SBOM}"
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
    show_cmd "trivy sbom ${VENDOR_SBOM}   # closing the blind spot with a CycloneDX SBOM"
    (trivy sbom "${VENDOR_SBOM}" 2>&1 || true) | indent
    rm -f "${VENDOR_SBOM}"
    explain "• Payoff: Once Chart.js 4.6.2 is declared in a CycloneDX SBOM (with its
  PURL and SHA-256), Trivy immediately sees and scans it—closing the blind spot
  for NIS2 asset inventory (12.4) and vulnerability management (6.10)."
  fi
else
  echo ""
  echo "  (Optional: install 'trivy' to also see a live CycloneDX SBOM component summary.)"
fi

banner "Walkthrough Complete"
echo ""
echo "  Compare side-by-side (or use the frozen CVE/VEX workshop snapshot):"
echo "    ./scripts/supply-chain-demo.sh quay.io/jwesterl/nis2-assessment:demo-cve-2026-107494"
echo "    ./scripts/supply-chain-demo.sh registry.access.redhat.com/ubi9/httpd-24:latest"
echo "    ./scripts/supply-chain-demo.sh <other-image-ref>"
echo ""
echo "  Extended hands-on lab (SLSA/SPDX blob extraction, trivy fs, trivy sbom, retire):"
echo "    docs/supply-chain-demo.md"
echo ""
