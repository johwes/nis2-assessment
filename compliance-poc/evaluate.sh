#!/usr/bin/env bash
# Gemara Layer 5 Evaluation PoC -> Layer 7 Machine-Readable Evidence (JSON + Markdown)
# Evaluates a container image against the 6 technical NIS2 controls in:
#   compliance-poc/gemara/container-controls.yaml (mapped to ENISA 5.1, 6.2, 6.6, 6.10, 12.4)
#
# Usage:
#   ./compliance-poc/evaluate.sh [image-ref] [--app-sbom <cdx.json>] [--json <out.json>] [--markdown <out.md>]
#
# Examples:
#   ./compliance-poc/evaluate.sh quay.io/jwesterl/nis2-assessment:latest
#   ./compliance-poc/evaluate.sh quay.io/jwesterl/nis2-assessment:latest --app-sbom compliance-poc/vendor-sbom.cdx.json --json /tmp/ubi9-evidence.json
#   ./compliance-poc/evaluate.sh docker.io/library/rockylinux:9 --json /tmp/rocky9-evidence.json
#
# Requires: skopeo, podman, jq

set -euo pipefail

IMAGE=""
APP_SBOM=""
JSON_OUT=""
MD_OUT=""

while [ $# -gt 0 ]; do
  case "$1" in
    --app-sbom)
      APP_SBOM="${2:-}"
      shift 2
      ;;
    --json)
      JSON_OUT="${2:-}"
      shift 2
      ;;
    --markdown|--md)
      MD_OUT="${2:-}"
      shift 2
      ;;
    --help|-h)
      sed -n '2,15p' "$0" | sed 's/^# \{0,1\}//'
      exit 0
      ;;
    *)
      IMAGE="$1"
      shift
      ;;
  esac
done

IMAGE="${IMAGE:-quay.io/jwesterl/nis2-assessment:latest}"

for bin in skopeo podman jq; do
  if ! command -v "$bin" >/dev/null 2>&1; then
    echo "ERROR: '$bin' is required but not installed on PATH." >&2
    exit 1
  fi
done

EVALUATED_AT=$(date -u +"%Y-%m-%dT%H:%M:%SZ")

# ---------------------------------------------------------------------------
# Collect raw facts from image (read-only)
# ---------------------------------------------------------------------------
INSPECT_JSON=$(skopeo inspect "docker://${IMAGE}")
DIGEST=$(echo "${INSPECT_JSON}" | jq -r '.Digest // ""')
CREATED=$(echo "${INSPECT_JSON}" | jq -r '.Created // ""')
APP_SOURCE=$(echo "${INSPECT_JSON}" | jq -r '.Labels["org.opencontainers.image.source"] // ""')
APP_REVISION=$(echo "${INSPECT_JSON}" | jq -r '.Labels["org.opencontainers.image.revision"] // ""')
BASE_VENDOR=$(echo "${INSPECT_JSON}" | jq -r '.Labels.vendor // .Labels["org.opencontainers.image.vendor"] // ""')
BASE_VCS_REF=$(echo "${INSPECT_JSON}" | jq -r '.Labels["vcs-ref"] // ""')

# Inspect raw manifest index & first attestation manifest layers (if any)
RAW_MANIFEST=$(skopeo inspect --raw "docker://${IMAGE}" 2>/dev/null || echo "{}")
ATT_DIGEST=$(echo "${RAW_MANIFEST}" | jq -r '[.manifests[]? | select(.annotations["vnd.docker.reference.type"]=="attestation-manifest") | .digest] | first // ""')
HAS_SBOM_ATT=false
HAS_SLSA_ATT=false
ATT_PREDICATES=""
if [ -n "${ATT_DIGEST}" ]; then
  # Strip tag or digest from IMAGE to form repo@ATT_DIGEST
  IMAGE_NO_DIGEST="${IMAGE%%@*}"
  # Only strip :tag if colon appears after the last /
  LAST_SLASH="${IMAGE_NO_DIGEST##*/}"
  if [[ "${LAST_SLASH}" == *:* ]]; then
    IMAGE_REPO="${IMAGE_NO_DIGEST%:*}"
  else
    IMAGE_REPO="${IMAGE_NO_DIGEST}"
  fi
  ATT_MANIFEST=$(skopeo inspect --raw "docker://${IMAGE_REPO}@${ATT_DIGEST}" 2>/dev/null || echo "{}")
  ATT_PREDICATES=$(echo "${ATT_MANIFEST}" | jq -r '[.layers[]?.annotations["in-toto.io/predicate-type"] // empty] | unique | join(", ")')
  if echo "${ATT_PREDICATES}" | grep -qiE "spdx|cyclonedx"; then
    HAS_SBOM_ATT=true
  fi
  if echo "${ATT_PREDICATES}" | grep -qi "slsa"; then
    HAS_SLSA_ATT=true
  fi
fi

# ---------------------------------------------------------------------------
# NIS2-SC-01: OCI Source & Revision Traceability (ENISA 6.2, 12.4)
# ---------------------------------------------------------------------------
if [ -n "${APP_SOURCE}" ] && [ -n "${APP_REVISION}" ]; then
  SC01_STATUS="PASS"
  SC01_SUMMARY="OCI source (${APP_SOURCE}) and revision (${APP_REVISION:0:12}) labels present."
elif [ -n "${APP_SOURCE}" ] || [ -n "${BASE_VCS_REF}" ]; then
  SC01_STATUS="WARN"
  SC01_SUMMARY="Partial VCS metadata only (source='${APP_SOURCE:-none}', revision='${APP_REVISION:-none}', vcs-ref='${BASE_VCS_REF:-none}')."
else
  SC01_STATUS="FAIL"
  SC01_SUMMARY="No OCI source repository or commit revision labels found."
fi

# ---------------------------------------------------------------------------
# NIS2-SC-02: Attached SBOM Attestation (ENISA 12.4)
# ---------------------------------------------------------------------------
if [ "${HAS_SBOM_ATT}" = true ]; then
  SC02_STATUS="PASS"
  SC02_SUMMARY="OCI index includes an SBOM attestation (${ATT_DIGEST:0:19}…; predicates: ${ATT_PREDICATES})."
else
  SC02_STATUS="FAIL"
  SC02_SUMMARY="No SPDX/CycloneDX SBOM attestation-manifest found in OCI index."
fi

# ---------------------------------------------------------------------------
# NIS2-SC-03: Attached SLSA Build Provenance Attestation (ENISA 6.2)
# ---------------------------------------------------------------------------
if [ "${HAS_SLSA_ATT}" = true ]; then
  SC03_STATUS="PASS"
  SC03_SUMMARY="OCI index includes an in-toto SLSA build provenance attestation (${ATT_DIGEST:0:19}…)."
elif [ -n "${ATT_DIGEST}" ]; then
  SC03_STATUS="FAIL"
  SC03_SUMMARY="Attestation manifest exists (${ATT_PREDICATES}) but carries NO SLSA build provenance predicate."
else
  SC03_STATUS="FAIL"
  SC03_SUMMARY="No SLSA build provenance attestation found in OCI index."
fi

# ---------------------------------------------------------------------------
# NIS2-SC-04: Signed OS Packages & Accountable Supplier (ENISA 5.1, 6.6)
# ---------------------------------------------------------------------------
RPM_OUT=$(podman run --rm --entrypoint rpm "${IMAGE}" -qa --qf '%{VENDOR}\n' 2>/dev/null || true)
if [ -n "${RPM_OUT}" ]; then
  SOFTWARE_VENDORS=$(echo "${RPM_OUT}" | grep -v '^(none)$' | sort | uniq -c | sed 's/^ *//')
  VENDOR_COUNT=$(echo "${RPM_OUT}" | grep -v '^(none)$' | sort -u | wc -l | tr -d ' ')
  PRIMARY_VENDOR=$(echo "${RPM_OUT}" | grep -v '^(none)$' | sort | uniq -c | sort -rn | head -n 1 | sed 's/^ *[0-9]* *//')
  PKG_TOTAL=$(echo "${RPM_OUT}" | grep -v '^(none)$' | wc -l | tr -d ' ')
  GPG_KEYS=$(echo "${RPM_OUT}" | grep -c '^(none)$' || true)
  if [ "${VENDOR_COUNT}" -eq 1 ] && echo "${PRIMARY_VENDOR}" | grep -qiE "Red Hat|SUSE|Canonical|Oracle"; then
    SC04_STATUS="PASS"
    SC04_SUMMARY="${PKG_TOTAL} OS RPMs from single commercial OS vendor (${PRIMARY_VENDOR}; ${GPG_KEYS} gpg-pubkey entries)."
  elif [ "${VENDOR_COUNT}" -eq 1 ]; then
    SC04_STATUS="WARN"
    SC04_SUMMARY="${PKG_TOTAL} OS RPMs from community/non-commercial vendor (${PRIMARY_VENDOR}; ${GPG_KEYS} gpg-pubkey entries) — document NIS2 5.1 risk assessment & patch SLA plan."
  else
    SC04_STATUS="WARN"
    SC04_SUMMARY="Mixed OS package vendors (${VENDOR_COUNT} distinct vendors across ${PKG_TOTAL} RPMs) — verify supplier inventory."
  fi
else
  SC04_STATUS="WARN"
  SC04_SUMMARY="No RPM database detected (non-RPM base image); verify OS supplier via distro package metadata."
fi

# ---------------------------------------------------------------------------
# NIS2-SC-05: Embedded CPE / Content-Set Metadata (ENISA 6.6, 6.10)
# ---------------------------------------------------------------------------
BUILDINFO_PATHS=$(podman run --rm --user 0 --entrypoint sh "${IMAGE}" -c '
  paths=""
  [ -f /usr/share/buildinfo/content-sets.json ] && paths="/usr/share/buildinfo/content-sets.json"
  [ -d /root/buildinfo ] && paths="${paths:+${paths}, }/root/buildinfo/"
  printf "%s" "$paths"
' 2>/dev/null || true)

if [ -n "${BUILDINFO_PATHS}" ]; then
  SC05_STATUS="PASS"
  SC05_SUMMARY="Embedded CPE/content-set metadata present (${BUILDINFO_PATHS}) for accurate CSAF/VEX CVE matching."
else
  SC05_STATUS="FAIL"
  SC05_SUMMARY="No /usr/share/buildinfo/content-sets.json or /root/buildinfo/ found — scanners fall back to generic version matching."
fi

# ---------------------------------------------------------------------------
# NIS2-SC-06: App-Layer / Vendored Library SBOM Coverage (ENISA 12.4, 6.10)
# ---------------------------------------------------------------------------
HAS_VENDOR_JS=false
if podman run --rm --user 0 --entrypoint sh "${IMAGE}" -c 'test -f /var/www/html/vendor/chart.umd.min.js' 2>/dev/null; then
  HAS_VENDOR_JS=true
fi

if [ "${HAS_VENDOR_JS}" = false ]; then
  SC06_STATUS="NOT_APPLICABLE"
  SC06_SUMMARY="No vendored /var/www/html/vendor/chart.umd.min.js in image (bare OS base or different app layout)."
else
  VENDOR_SHA=$(podman run --rm --user 0 --entrypoint sha256sum "${IMAGE}" /var/www/html/vendor/chart.umd.min.js 2>/dev/null | awk '{print $1}' || true)
  if [ -n "${APP_SBOM}" ] && [ -f "${APP_SBOM}" ] && jq -e --arg sha "${VENDOR_SHA}" '.components[]? | select(.hashes[]?.content == $sha)' "${APP_SBOM}" >/dev/null 2>&1; then
    SC06_STATUS="PASS"
    SC06_SUMMARY="Vendored library chart.umd.min.js (SHA-256 ${VENDOR_SHA:0:12}…) is declared and hash-verified in ${APP_SBOM}."
  else
    SC06_STATUS="FAIL"
    SC06_SUMMARY="Vendored library /var/www/html/vendor/chart.umd.min.js (SHA-256 ${VENDOR_SHA:0:12}…) is NOT owned by any RPM and not declared in an app SBOM. Pass --app-sbom compliance-poc/vendor-sbom.cdx.json to close the gap."
  fi
fi

# ---------------------------------------------------------------------------
# Assemble Machine-Readable JSON Evidence Report
# ---------------------------------------------------------------------------
REPORT_JSON=$(jq -n \
  --arg image "${IMAGE}" \
  --arg digest "${DIGEST}" \
  --arg created "${CREATED}" \
  --arg evaluatedAt "${EVALUATED_AT}" \
  --arg appSource "${APP_SOURCE}" \
  --arg appRevision "${APP_REVISION}" \
  --arg baseVendor "${BASE_VENDOR}" \
  --arg sc01Status "${SC01_STATUS}" --arg sc01Summary "${SC01_SUMMARY}" \
  --arg sc02Status "${SC02_STATUS}" --arg sc02Summary "${SC02_SUMMARY}" \
  --arg sc03Status "${SC03_STATUS}" --arg sc03Summary "${SC03_SUMMARY}" \
  --arg sc04Status "${SC04_STATUS}" --arg sc04Summary "${SC04_SUMMARY}" \
  --arg sc05Status "${SC05_STATUS}" --arg sc05Summary "${SC05_SUMMARY}" \
  --arg sc06Status "${SC06_STATUS}" --arg sc06Summary "${SC06_SUMMARY}" \
  '
  def makeCtrl($id; $title; $enisa; $status; $summary):
    { id: $id, title: $title, enisaRefs: $enisa, status: $status, summary: $summary };
  [
    makeCtrl("NIS2-SC-01"; "OCI Source & Revision Traceability"; ["6.2", "12.4"]; $sc01Status; $sc01Summary),
    makeCtrl("NIS2-SC-02"; "Attached SBOM Attestation"; ["12.4"]; $sc02Status; $sc02Summary),
    makeCtrl("NIS2-SC-03"; "Attached SLSA Build Provenance Attestation"; ["6.2"]; $sc03Status; $sc03Summary),
    makeCtrl("NIS2-SC-04"; "Signed OS Packages & Accountable Supplier"; ["5.1", "6.6"]; $sc04Status; $sc04Summary),
    makeCtrl("NIS2-SC-05"; "Embedded CPE / Content-Set Metadata"; ["6.6", "6.10"]; $sc05Status; $sc05Summary),
    makeCtrl("NIS2-SC-06"; "App-Layer / Vendored Library SBOM Coverage"; ["12.4", "6.10"]; $sc06Status; $sc06Summary)
  ] as $ctrls |
  {
    schemaVersion: "1.0.0",
    format: "nis2-gemara-evidence-poc",
    catalogRef: "compliance-poc/gemara/container-controls.yaml",
    guidanceRef: "compliance-poc/gemara/enisa-nis2-guidance.yaml",
    evaluatedAt: $evaluatedAt,
    target: {
      image: $image,
      digest: $digest,
      created: $created,
      appSource: (if $appSource == "" then null else $appSource end),
      appRevision: (if $appRevision == "" then null else $appRevision end),
      baseVendor: (if $baseVendor == "" then null else $baseVendor end)
    },
    summary: {
      pass: ($ctrls | map(select(.status == "PASS")) | length),
      warn: ($ctrls | map(select(.status == "WARN")) | length),
      fail: ($ctrls | map(select(.status == "FAIL")) | length),
      notApplicable: ($ctrls | map(select(.status == "NOT_APPLICABLE")) | length),
      total: ($ctrls | length)
    },
    controls: $ctrls
  }')

# ---------------------------------------------------------------------------
# Assemble Human-Readable Markdown Report
# ---------------------------------------------------------------------------
PASS_C=$(echo "${REPORT_JSON}" | jq -r '.summary.pass')
WARN_C=$(echo "${REPORT_JSON}" | jq -r '.summary.warn')
FAIL_C=$(echo "${REPORT_JSON}" | jq -r '.summary.fail')
NA_C=$(echo "${REPORT_JSON}" | jq -r '.summary.notApplicable')

REPORT_MD=$(cat <<EOF
# NIS2 Automated Supply-Chain Evidence Report (Gemara PoC)

- **Target image:** \`${IMAGE}\`
- **Digest:** \`${DIGEST}\`
- **Evaluated at:** \`${EVALUATED_AT}\`
- **Summary:** **${PASS_C} PASS** | **${WARN_C} WARN** | **${FAIL_C} FAIL** | **${NA_C} N/A**

| Control | ENISA | Status | Evidence Summary |
|---|---|---|---|
| **NIS2-SC-01** OCI Source & Revision | 6.2, 12.4 | **${SC01_STATUS}** | ${SC01_SUMMARY} |
| **NIS2-SC-02** Attached SBOM Attestation | 12.4 | **${SC02_STATUS}** | ${SC02_SUMMARY} |
| **NIS2-SC-03** Attached SLSA Provenance | 6.2 | **${SC03_STATUS}** | ${SC03_SUMMARY} |
| **NIS2-SC-04** Signed OS Packages & Supplier | 5.1, 6.6 | **${SC04_STATUS}** | ${SC04_SUMMARY} |
| **NIS2-SC-05** Embedded CPE / Content-Sets | 6.6, 6.10 | **${SC05_STATUS}** | ${SC05_SUMMARY} |
| **NIS2-SC-06** App-Layer / Vendored SBOM | 12.4, 6.10 | **${SC06_STATUS}** | ${SC06_SUMMARY} |

> *Adapted from ENISA Technical Implementation Guidance v1.0 (June 2025), CC BY 4.0. Indicative technical evidence only; organisational/governance controls remain evaluated in the NIS2 Maturity Survey.*
EOF
)

if [ -n "${JSON_OUT}" ]; then
  printf '%s\n' "${REPORT_JSON}" > "${JSON_OUT}"
  echo "Wrote machine-readable JSON evidence to: ${JSON_OUT}" >&2
fi

if [ -n "${MD_OUT}" ]; then
  printf '%s\n' "${REPORT_MD}" > "${MD_OUT}"
  echo "Wrote human-readable Markdown report to: ${MD_OUT}" >&2
fi

if [ -z "${JSON_OUT}" ] && [ -z "${MD_OUT}" ]; then
  printf '%s\n' "${REPORT_MD}"
fi
