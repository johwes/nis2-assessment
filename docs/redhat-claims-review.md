# Red Hat claims registry and quarterly re-validation (NIS-047)

Owned by the repository owner with a Red Hat product-owner sign-off gate
(NIS-083). All catalogue and mapping entries stay `proposed` until that
sign-off. Never invent product claims or product page URLs.

## Registry

Machine-readable record: `data/redhat-claims.json` (schema:
`schemas/claims.schema.json`, validated by `npm run validate`).

- `registryVersion`: `1.0.0`.
- `reviewCadence`: `quarterly`.
- `lastReviewed`: `2026-12-06`.
- `nextReviewDue`: `2027-03-06` (lastReviewed + 3 months).
- `catalogVersion`: `1.2.0` (the `data/redhat-solutions.json` version checked).
- `entries`: one per NIS-040 solution (14). Each entry carries
  `solutionId`, `productName`, `lastChecked` (date), `status`
  (`verified` after NIS-083 sign-off; new unreviewed additions start as
  `proposed`), a `claimsSummary` (no new claims, only a summary of the
  catalogue capabilities/evidence), and at least one `sources[]` item with
  `reference` (for example `RESEARCH_REDHAT_MAPPING.md §1`), `checkedOn`
  (date) and `sourceUrl`.
- `sourceUrl` rule: a primary `https://` vendor page URL when the owner has
  confirmed it by opening the page; otherwise `null` with a note saying the
  owner must fill it by hand (NIS-083). Guessing URLs is forbidden, so
  `null` + note is the honest pending state (mirrors SPEC §3.3, where
  `docsUrl` may be omitted until human review).

## Quarterly process

1. For each of the 14 entries, open the vendor/product source, re-check
   the name, lifecycle (`ga` / `preview` / `emerging`) and every capability
   and evidence sentence against `data/redhat-solutions.json`.
2. Work through the checklist below. Pay special attention to rename risks
   (example: the old name RHTAP is now Trusted Application Pipeline,
   bundled with Developer Hub in Advanced Developer Suite).
3. Update the registry: `lastReviewed`, `nextReviewDue`, each entry
   `lastChecked`, each source `checkedOn`, and any confirmed `sourceUrl`.
   Keep `status: "proposed"` everywhere until the owner explicitly sets
   `verified` in NIS-083.
4. If a claim changed, update the catalogue/mapping first
   (`data/redhat-solutions.json` per SPEC §3.3), then the registry summary.
   Never add session recording, USBGuard, ReaR, SLSA L3 outside confirmed
   solutions (Lightwell Network and Trusted Libraries), or a dedicated NIS2
   Compliance Operator profile without a dated owner source.
5. Run `npm run validate` (covers `data/redhat-claims.json`) and `npm test`
   (covers `tests/claims-registry.test.js`), then commit.

## Re-validation checklist

- [ ] **RHTAP renaming:** use "Trusted Application Pipeline" (with Developer
  Hub in Advanced Developer Suite packaging). The old name RHTAP must never
  appear as a current product name.
- [ ] **Lightspeed / Insights rebrand:** use "Red Hat Lightspeed (formerly
  Red Hat Insights)" (`https://www.redhat.com/en/lightspeed`) for the
  vulnerability, compliance, advisor and remediation service; keep stable
  catalogue ID `rh-insights`.
- [ ] **No NIS2 profile:** never claim a dedicated NIS2 Compliance Operator
  profile. Allowed: OpenShift profiles aligned to CIS, NIST 800-53 and BSI
  (ANSSI BP-028 on RHEL OpenSCAP).
- [ ] **Lightwell scope:** Validated, Remediated and Predisclosure repository
  tiers; Network (self-service) vs Clearinghouse (custom requests); SBOMs,
  VEX/CSAF and SLSA L3 provenance (confirmed for both Lightwell Network and
  Trusted Libraries).
- [ ] **Hardened Images / Hummingbird:** owner confirmed GA (2026-12-06);
  re-check catalog scope and Hummingbird naming quarterly.
- [ ] **docsUrl:** fill per-solution `docsUrl` from redhat.com by hand
  (link only, never fetched at runtime, `https://` only); omit until verified.
- [ ] **Unverified extras:** no session recording, USBGuard, or ReaR claims
  without a dated owner source.
- [ ] **Crypto / PQC:** re-check RHEL system-wide crypto policies, FIPS mode,
  and RHEL 10 post-quantum wording (ML-KEM, ML-DSA; medium confidence).
- [ ] **Compliance Operator list:** re-check the OpenShift CIS/NIST/BSI
  profile list (and ANSSI BP-028 on RHEL OpenSCAP) plus OpenShift OADP /
  Virtualization / Logging / GitOps wording.
- [ ] **Confidential Containers boundary:** keep "does not replace physical
  controls".
- [ ] **Event-Driven Ansible:** part of Ansible Automation Platform, not a
  standalone product.
- [ ] **Dates and status:** bump `lastReviewed` / `nextReviewDue` /
  `lastChecked` / `checkedOn`; keep `proposed` until NIS-083 sign-off.

## Current snapshot (2026-12-06 — NIS-083 signed off)

| Solution | Checked | Status | Source |
|---|---|---|---|
| Red Hat Lightwell (`rh-lightwell`) | 2026-12-06 | verified | RESEARCH §1 + §2; `redhat.com/en/lightwell` & `docs.redhat.com/en/documentation/lightwell_network/` |
| Red Hat Trusted Libraries (`rh-trusted-libraries`) | 2026-12-06 | verified | RESEARCH §1 + §2; owner signed off (NIS-083) |
| Red Hat Hardened Images (`rh-hardened-images`) | 2026-12-06 | verified | RESEARCH §1 + §2; owner signed off (NIS-083) |
| Red Hat Trusted Software Supply Chain (`rh-tssc`) | 2026-12-06 | verified | RESEARCH §1 + §2; owner signed off (NIS-083) |
| Red Hat Quay (`rh-quay`) | 2026-12-06 | verified | RESEARCH §1 + §2; owner signed off (NIS-083) |
| Red Hat Enterprise Linux (`rh-rhel`) | 2026-12-06 | verified | RESEARCH §1 + §2; owner signed off (NIS-083) |
| Red Hat Lightspeed (formerly Red Hat Insights) (`rh-insights`) | 2026-12-06 | verified | RESEARCH §1 + §2; `redhat.com/en/lightspeed` |
| Red Hat Satellite (`rh-satellite`) | 2026-12-06 | verified | RESEARCH §1 + §2; owner signed off (NIS-083) |
| Red Hat OpenShift (`rh-openshift`) | 2026-12-06 | verified | RESEARCH §1 + §2; owner signed off (NIS-083) |
| Red Hat Advanced Cluster Security for Kubernetes (`rh-acs`) | 2026-12-06 | verified | RESEARCH §1 + §2; owner signed off (NIS-083) |
| Red Hat Ansible Automation Platform (`rh-aap`) | 2026-12-06 | verified | RESEARCH §1 + §2; owner signed off (NIS-083) |
| Red Hat Enterprise Linux Identity Management (`rh-idm`) | 2026-12-06 | verified | RESEARCH §1 + §2; owner signed off (NIS-083) |
| Red Hat build of Keycloak (`rh-keycloak`) | 2026-12-06 | verified | RESEARCH §1 + §2; owner signed off (NIS-083) |
| Red Hat OpenShift Confidential Containers (`rh-coco`) | 2026-12-06 | verified | RESEARCH §1 + §2; owner signed off (NIS-083) |

Next review due: **2027-03-06**.
