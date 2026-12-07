#!/usr/bin/env bash
# Interactive / narrated supply-chain traceability demo for NIS2 (ENISA 5.1, 6.2, 12.4).
#
# Usage:
#   ./scripts/supply-chain-demo.sh                                          # defaults to quay.io/jwesterl/nis2-assessment:latest
#   ./scripts/supply-chain-demo.sh registry.access.redhat.com/ubi9/httpd-24:latest
#   ./scripts/supply-chain-demo.sh <any-community-base-image>
#   ./scripts/supply-chain-demo.sh --pause <image>                          # pause for Enter between steps (workshop mode)
#
# Requires: podman, skopeo, jq (optional: trivy).

set -euo pipefail

PAUSE=false
IMAGE=""

for arg in "$@"; do
  case "$arg" in
    --pause|-p)
      PAUSE=true
      ;;
    --help|-h)
      sed -n '2,10p' "$0" | sed 's/^# \{0,1\}//'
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

banner() {
  echo ""
  echo "================================================================================"
  echo "  $1"
  echo "================================================================================"
}

explain() {
  echo ""
  echo ">>> WHAT YOU ARE SEEING:"
  while IFS= read -r line; do
    echo "    $line"
  done <<< "$1"
}

step_pause() {
  if [ "$PAUSE" = true ]; then
    echo ""
    read -r -p "Press [Enter] for next step..."
  fi
}

banner "NIS2 Supply-Chain Traceability Walkthrough"
echo "Target image: ${IMAGE}"
echo "Tip: Re-run this script with a different base image URL to compare traceability side-by-side."
step_pause

# ---------------------------------------------------------------------------
# STEP 1: Image-level OCI labels & build metadata
# ---------------------------------------------------------------------------
banner "STEP 1: Image-Level Traceability Labels (skopeo inspect)"
echo "+ skopeo inspect docker://${IMAGE} | jq '{Digest, Created, Vendor, Component, BuildHost, VCSRef, URL}'"
echo ""

skopeo inspect "docker://${IMAGE}" | jq '{
  Digest,
  Created,
  Vendor: .Labels.vendor,
  Component: .Labels["com.redhat.component"],
  BuildHost: .Labels["com.redhat.build-host"],
  VCSRef: .Labels["vcs-ref"],
  URL: .Labels.url
}'

explain "Look at Vendor, Component, BuildHost, and VCSRef:
- On a vendor-supported image (e.g. Red Hat UBI 9), these labels link the binary image back to a named supplier, build host, and exact git commit (vcs-ref).
- On a downstream community rebuild or ad-hoc image, these fields are often null or point only to a downstream rebuild pipeline—not the upstream security-fix commit."
step_pause

# ---------------------------------------------------------------------------
# STEP 2: Multi-arch OCI index & attached SBOM / SLSA attestations
# ---------------------------------------------------------------------------
banner "STEP 2: OCI Manifest Index & Attached Attestations (podman manifest inspect)"
echo "+ podman manifest inspect ${IMAGE} | jq '.manifests[] | ...'"
echo ""

MANIFEST_OUT=$(podman manifest inspect "${IMAGE}" 2>/dev/null || true)
if echo "${MANIFEST_OUT}" | jq -e '.manifests' >/dev/null 2>&1; then
  echo "${MANIFEST_OUT}" | jq '.manifests[] | {
    digest,
    arch: .platform.architecture,
    type: .annotations["vnd.docker.reference.type"],
    forImage: .annotations["vnd.docker.reference.digest"]
  }'
else
  echo "(Single-arch manifest — no OCI multi-arch index / attestation-manifest entries found.)"
fi

explain "Look for entries with type: \"attestation-manifest\":
- When present (as on quay.io/jwesterl/nis2-assessment:latest), the build pipeline attached an in-toto SPDX SBOM and SLSA build provenance alongside each architecture image.
- IMPORTANT NIS2 6.2 BOUNDARY: An attestation on your app image proves how YOUR CI assembled the container. Under SLSA, provenance does NOT automatically transfer to third-party libraries or base layers pulled into the build."
step_pause

# ---------------------------------------------------------------------------
# STEP 3: OS package vendor breakdown inside the container
# ---------------------------------------------------------------------------
banner "STEP 3: OS Package Vendor Breakdown (rpm -qa)"
echo "+ podman run --rm --entrypoint rpm ${IMAGE} -qa --qf '%{VENDOR}\n' | sort | uniq -c"
echo ""

if podman run --rm --entrypoint rpm "${IMAGE}" -qa --qf '%{VENDOR}\n' 2>/dev/null | sort | uniq -c; then
  true
else
  echo "(rpm is not installed in this image — e.g. Debian/Alpine/distroless base.)"
fi

explain "This counts every OS-level RPM inside the container by its declared VENDOR:
- On UBI 9 / RHEL, 100% of OS packages report 'Red Hat, Inc.' (signed RPMs with a commercial lifecycle and CVE SLA).
- On a community rebuild, you will see a community vendor string—meaning no commercial vendor SLA and no legally accountable EU CRA manufacturer."
step_pause

# ---------------------------------------------------------------------------
# STEP 4: Deep-dive on a single security-critical package (openssl-libs)
# ---------------------------------------------------------------------------
banner "STEP 4: Package-Level Origin & Signature (rpm -qi openssl-libs)"
echo "+ podman run --rm --entrypoint rpm ${IMAGE} -qi openssl-libs | grep -E 'Name|Version|Release|Vendor|Packager|Build Host|Source RPM|Signature'"
echo ""

if podman run --rm --entrypoint rpm "${IMAGE}" -qi openssl-libs 2>/dev/null \
  | grep -E "Name|Version|Release|Vendor|Packager|Build Host|Source RPM|Signature"; then
  true
else
  echo "(openssl-libs RPM not found in this image.)"
fi

explain "Inspect these exact fields:
- Signature: Proves who cryptographically signed the binary RPM (not who wrote the patch).
- Build Host & Packager: Shows which build farm compiled the package.
- Source RPM: Shows the exact SRPM name. On a downstream community rebuild, Source RPM points to a re-ingested/rebuilt SRPM—creating a traceability gap between the upstream embargoed security fix (git commit / RHSA) and the downstream rebuilt binary."
step_pause

# ---------------------------------------------------------------------------
# STEP 5: Embedded CPE / content-manifest metadata (/root/buildinfo)
# ---------------------------------------------------------------------------
banner "STEP 5: Embedded Security & CPE Metadata (/root/buildinfo/)"
echo "+ podman run --rm --entrypoint ls ${IMAGE} -la /root/buildinfo/"
echo ""

if podman run --rm --entrypoint ls "${IMAGE}" -la /root/buildinfo/ 2>/dev/null; then
  true
else
  echo "(/root/buildinfo/ does not exist in this image.)"
fi

explain "Why /root/buildinfo/ matters for vulnerability scanning (NIS2 6.6 & 6.10):
- Red Hat UBI/RHEL images embed /root/buildinfo/content_manifests/ (CPE identifiers) so scanners (Trivy, Clair, RHACS) match exact Red Hat CSAF/VEX advisories on backported CVE fixes—avoiding false positives.
- Images without embedded CPE manifests force scanners to rely on generic version heuristics or lagging downstream errata feeds."
step_pause

# ---------------------------------------------------------------------------
# STEP 6: Application-layer blind spot (vendored JS & Trivy)
# ---------------------------------------------------------------------------
banner "STEP 6: Application-Layer Blind Spot (Vendored OSS & Scanner Visibility)"

if podman run --rm --entrypoint test "${IMAGE}" -f /var/www/html/vendor/chart.umd.min.js 2>/dev/null; then
  echo "+ podman run --rm --entrypoint rpm ${IMAGE} -qf /var/www/html/vendor/chart.umd.min.js"
  echo ""
  podman run --rm --entrypoint rpm "${IMAGE}" -qf /var/www/html/vendor/chart.umd.min.js || true
  explain "Notice that /var/www/html/vendor/chart.umd.min.js (Chart.js 4.6.2) is NOT owned by any RPM!
- Even on a 100% Red Hat-signed UBI 9 base image, any third-party JS/Java/Python library you copy or pull from public upstream sits outside the OS vendor's trust boundary.
- Standard manifest scanners (like 'trivy fs .') miss vendored files completely unless you record them in an SBOM (CycloneDX/SPDX with PURL + SHA-256) or route dependencies through a governed repository."
else
  echo "(This image does not contain /var/www/html/vendor/chart.umd.min.js — skipping app-layer check.)"
fi

if command -v trivy >/dev/null 2>&1; then
  echo ""
  echo "+ trivy image --quiet --format cyclonedx ${IMAGE} | jq (component count by type & supplier)"
  trivy image --quiet --format cyclonedx "${IMAGE}" \
    | jq '.components | group_by([.type, (.supplier.name // "NO_SUPPLIER")]) | map({type: .[0].type, supplier: (.[0].supplier.name // "NO_SUPPLIER"), count: length})'
else
  echo ""
  echo "(Optional: install 'trivy' to also see a live CycloneDX SBOM component summary here.)"
fi

banner "Demo Complete"
echo "To compare against another base image, run:"
echo "  ./scripts/supply-chain-demo.sh <other-image-ref>"
echo "For the full walkthrough including 'trivy sbom' on vendored libraries, see docs/supply-chain-demo.md."
