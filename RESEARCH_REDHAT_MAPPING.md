# Research: Red Hat Products vs. NIS2 / ENISA Controls

Input to `data/redhat-solutions.json` (SPEC §3.3, BL/NIS-040/041).

> [!IMPORTANT]
> **Evidence quality.** I validated product names and capabilities with web search summaries, which cite redhat.com, IBM and trade press. Citation links come back as redirects, so I have **not** opened primary pages. Treat everything here as *"plausible and consistent with public sources"*, not as signed off. Release-gate NIS-083 still requires a Red Hat product owner to confirm each entry. The `docsUrl` for each product should be filled in from redhat.com by hand.

> [!NOTE]
> **Source for controls.** Requirement numbers come from the ENISA *Technical implementation guidance* (v1.0, June 2025) in this folder. It has 13 chapters, 154 numbered requirements and 198 "Examples of evidence" blocks. Those evidence blocks are the content for `auditEvidence`. The guide does **not** contain standards-mapping tables in the text. Mapping to ISO 27001 and similar must come from ENISA's separate mapping spreadsheet, if we want it.

## 1. Validation of background-file claims

| Claim in background files | Result | Action |
|---|---|---|
| **Red Hat Lightwell** | **Confirmed.** A joint Red Hat and IBM initiative (`https://www.redhat.com/en/lightwell`, `https://docs.redhat.com/en/documentation/lightwell_network/`). *Lightwell Network* organises content into three repository tiers: **Validated** (upstream-parity OSS packages rebuilt from source in Red Hat pipelines with **SLSA Level 3** provenance and **SBOMs** for governed intake), **Remediated** (exact-version backported security fixes, starting with Java, with **VEX/CSAF** advisories), and **Predisclosure**. *Lightwell Clearinghouse* handles custom vulnerability/package requests, verification, disclosure coordination and Security TAM support. | Keep. Describe Validated/Remediated/Predisclosure tiers, governed-intake provenance, SBOMs, VEX/CSAF and Clearinghouse. |
| `.rhlw` / version suffixes | **Confirmed as packaging detail.** Remediated and Predisclosure backport packages carry Lightwell version suffixes. | Internal packaging detail; no need to mention in Tab 3 UI copy. SLSA L3 is confirmed for both **Red Hat Lightwell** (`https://www.redhat.com/en/lightwell`) and **Red Hat Trusted Libraries**. |
| **RHTPA, RHTAS** | **Confirmed.** Trusted Profile Analyzer covers SBOM, VEX and CVE analysis. Trusted Artifact Signer is Sigstore-based keyless signing and provenance. | Keep. |
| **RHTAP** | **Renamed or repackaged.** Sources now call it *Trusted Application Pipeline* and show it bundled with Developer Hub in **Red Hat Advanced Developer Suite**. | Use "Trusted Software Supply Chain (Trusted Profile Analyzer, Trusted Artifact Signer, Trusted Application Pipeline)" and mention Advanced Developer Suite as packaging. Re-check names before release. |
| **Red Hat Lightspeed** (formerly Red Hat Insights) | **Confirmed (rebranded).** Red Hat Insights has been officially rebranded to **Red Hat Lightspeed** (`https://www.redhat.com/en/lightspeed`), unifying the vulnerability, compliance, advisor and remediation service with AI-assisted guidance. | Use "Red Hat Lightspeed (formerly Red Hat Insights)" and keep stable catalogue ID `rh-insights`. |
| RHEL, Satellite, OpenShift, RHACS, Compliance Operator, AAP and EDA, Keycloak, IdM | **Confirmed.** | Keep. |
| Compliance profiles | **Confirmed (partly).** The OpenShift Compliance Operator ships CIS, NIST 800-53 and BSI-aligned profiles; ANSSI BP-028 ships via RHEL OpenSCAP. A dedicated **NIS2 profile was not confirmed.** | Never claim "NIS2 profile". Say "CIS, NIST 800-53 and BSI" on OpenShift and include ANSSI on RHEL OpenSCAP. |

### Products found that are missing from the background files
- **Red Hat Trusted Libraries** (Python, GA): curated, continuously tested Python dependencies, SLSA L3 builds, SBOMs (overlaps with Red Hat Lightwell for dependency supply chain).
- **Red Hat Hardened Images / Project Hummingbird** (GA): minimal, near-zero-CVE container images with signed SBOMs and provenance.
- **Red Hat Quay** (with Clair scanning): registry with scanning and signing.
- **Red Hat Lightspeed (formerly Red Hat Insights)**: vulnerability, compliance and remediation service (`https://www.redhat.com/en/lightspeed`). It generates Ansible remediation playbooks.
- **RHEL image mode (bootc) and Image Builder**: immutable OS and hardened images, rollback.
- **RHEL 10 post-quantum cryptography** (ML-KEM, ML-DSA) and system-wide **crypto policies and FIPS mode**.
- **OpenShift Logging**: audit and log forwarding to a SIEM.
- **OADP** (OpenShift API for Data Protection): backup and restore. **OpenShift Virtualization**: VMs alongside containers.
- **Confidential Containers / Trustee** (sovereignty, data-in-use protection).
- **Red Hat Developer Hub** (golden paths for the secure development life cycle).

## 2. Proposed solution catalogue IDs

| ID | Product | Layer |
|---|---|---|
| `rh-lightwell` | Lightwell (Network: Validated / Remediated / Predisclosure; Clearinghouse) | Supply chain |
| `rh-trusted-libraries` | Trusted Libraries (Python, GA; overlaps with Lightwell) | Supply chain |
| `rh-hardened-images` | Hardened Images (Project Hummingbird, GA) | Supply chain |
| `rh-tssc` | Trusted Software Supply Chain: Profile Analyzer, Artifact Signer, Application Pipeline, Developer Hub (Advanced Developer Suite) | Supply chain and SDLC |
| `rh-quay` | Quay (with Clair) | Supply chain |
| `rh-rhel` | RHEL (SELinux, auditd, crypto policies, FIPS, live patching, OpenSCAP, image mode) | Platform |
| `rh-insights` | Red Hat Lightspeed (formerly Insights: vulnerability, compliance, advisor, remediation) | Platform and operations |
| `rh-satellite` | Satellite (patch and content lifecycle) | Platform and operations |
| `rh-openshift` | OpenShift (RBAC, OVN-K NetworkPolicy, Compliance Operator, Logging, Virtualization, OADP) | Platform |
| `rh-acs` | Advanced Cluster Security | Platform and runtime |
| `rh-aap` | Ansible Automation Platform (incl. Event-Driven Ansible) | Automation |
| `rh-idm` | Identity Management (FreeIPA: Kerberos, HBAC, sudo, CA) | Identity and crypto |
| `rh-keycloak` | Red Hat build of Keycloak (SSO, OIDC, SAML, MFA) | Identity |
| `rh-coco` | OpenShift sandboxed containers with Confidential Containers and Trustee | Sovereignty |

## 3. Control-to-product map (ENISA Annex sections)

**Coverage legend:** 🟥 **RH core** (a Red Hat product directly implements or evidences it), 🟧 **RH + ecosystem** (Red Hat supplies a component and other tools are needed), 🟨 **Ecosystem** (the product class exists, but it is mostly not Red Hat), ⬜ **Out of scope** (governance, people, physical). Mappings are **proposals** for the question bank and need SA review. The "Confidence" column states how sure I am that Red Hat is relevant.

### Chapter 1: Policy on security of network and information systems
| Sections | Cov. | Products | Rationale | Conf. |
|---|---|---|---|---|
| 1.1 Policy, 1.2 Roles & responsibilities | ⬜ | none | Governance. The honest answer is "not a product problem". | High |

### Chapter 2: Risk management
| Sections | Cov. | Products | Rationale | Conf. |
|---|---|---|---|---|
| 2.1 Risk management framework | ⬜ | none (Insights and RHACS give *inputs* such as vulnerability and exposure data) | Risk method and acceptance are organisational. | High |
| 2.2 Compliance monitoring | 🟧 | `rh-insights`, `rh-openshift` (Compliance Operator), `rh-acs`, `rh-rhel` (OpenSCAP) | Continuous technical compliance scanning and reports. | High |
| 2.3 Independent review | ⬜ | none | An independent party is required. | High |

### Chapter 3: Incident handling
| Sections | Cov. | Products | Rationale | Conf. |
|---|---|---|---|---|
| 3.1 Incident handling policy | ⬜ | none | Policy. | High |
| 3.2 Monitoring and logging | 🟧 | `rh-rhel` (auditd), `rh-openshift` (Logging, audit logs), `rh-acs` | Red Hat produces and forwards logs. A SIEM is third-party. | High |
| 3.3 Event reporting, 3.4 Assessment and classification | ⬜/🟨 | none | Process and SIEM or ticketing tools. | High |
| 3.5 Incident response | 🟧 | `rh-aap` (Event-Driven Ansible containment), `rh-acs` (runtime response) | Automated containment and rollback. The response process itself is organisational. | Medium |
| 3.6 Post-incident reviews | ⬜ | none | Process. | High |

### Chapter 4: Business continuity and crisis management
| Sections | Cov. | Products | Rationale | Conf. |
|---|---|---|---|---|
| 4.1 BC and DR plan | ⬜/🟧 | `rh-aap` (DR failover automation), `rh-openshift` (HA) | Plan and BIA are organisational. DR *execution* can be automated. | Medium |
| 4.2 Backup and redundancy | 🟧 | `rh-openshift` (OADP), `rh-aap` (backup and restore orchestration), `rh-rhel` (ReaR) | Backup and restore for OpenShift workloads. Many customers use third-party backup tools for VMs and databases. | Medium (ReaR is unverified) |
| 4.3 Crisis management | ⬜ | none | Governance. | High |

### Chapter 5: Supply chain security
| Sections | Cov. | Products | Rationale | Conf. |
|---|---|---|---|---|
| 5.1 Supply chain policy (incl. FOSS guidance) | ⬜/🟧 | `rh-lightwell`, `rh-trusted-libraries`, `rh-tssc` | The *policy* is organisational. The guide's FOSS note, and the "who supports your open source" question, is where Red Hat is relevant as a supported steward. | Medium |
| 5.2 Directory of suppliers | ⬜ | none | Register and contracts. SBOMs from `rh-tssc` can feed a component view, but this is not a supplier directory. | High |

### Chapter 6: Acquisition, development and maintenance
| Sections | Cov. | Products | Rationale | Conf. |
|---|---|---|---|---|
| 6.1 Security in ICT acquisition | ⬜/🟧 | `rh-trusted-libraries`, `rh-hardened-images`, `rh-lightwell` (as procurement sources) | Criteria are organisational. | Medium |
| 6.2 Secure development life cycle | 🟥 | `rh-tssc` (Developer Hub, Application Pipeline, Profile Analyzer, Artifact Signer), `rh-quay`, `rh-lightwell` (Validated/Remediated) | Secure pipelines, SBOM, signing, provenance (including third-party library provenance via Lightwell Validated). | High |
| 6.3 Configuration management | 🟥 | `rh-aap`, `rh-rhel` (image mode), `rh-satellite`, `rh-openshift` (GitOps) | Declarative configuration, drift detection and enforcement. | High |
| 6.4 Change management | 🟧 | `rh-aap` (RBAC, audit trail), `rh-openshift` (GitOps) | Technical enforcement and evidence. The approval process is organisational. | Medium |
| 6.5 Security testing | 🟨/🟧 | `rh-acs` (image and config checks), `rh-quay` (Clair) | Scanning only. Penetration and DAST testing are ecosystem. | Medium |
| 6.6 Security patch management | 🟥 | `rh-insights`, `rh-satellite`, `rh-aap` (rolling patching), `rh-rhel` (live patching), `rh-lightwell` (app dependencies) | Patch the OS, platform and app libraries. Evidence includes logs and rollback. | High |
| 6.7 Network security | 🟧 | `rh-openshift` (OVN-K, NetworkPolicy), `rh-rhel` (firewalld, nftables) | Cluster and host controls. Perimeter and firewall are ecosystem. | High |
| 6.8 Network segmentation | 🟧 | `rh-openshift` (NetworkPolicy, multi-network), `rh-acs` (flow visualisation and policy generation) | Workload segmentation. | High |
| 6.9 Malicious and unauthorised software | 🟧 | `rh-acs` (admission control, runtime), `rh-tssc` (signature verification), `rh-lightwell` (Validated intake provenance), `rh-rhel` (SELinux, fapolicyd) | Allow-listing, signed-only deployment, verified OSS library intake, runtime detection. EDR is ecosystem. | Medium |
| 6.10 Vulnerability handling and disclosure | 🟧 | `rh-insights`, `rh-acs`, `rh-tssc` (VEX), `rh-lightwell` | Detection, VEX, remediation. The public disclosure policy is organisational. | Medium |

### Chapter 7: Effectiveness assessment
| Sections | Cov. | Products | Rationale | Conf. |
|---|---|---|---|---|
| 7.x Policies and procedures to assess effectiveness | 🟧/⬜ | `rh-insights`, `rh-openshift` (Compliance Operator), `rh-aap` (scheduled audits) | Measurement and evidence generation. Metrics, KPIs and management review are organisational. | Medium |

### Chapter 8: Cyber hygiene and training
| Sections | Cov. | Products | Rationale | Conf. |
|---|---|---|---|---|
| 8.1 Awareness and basic hygiene | 🟧 | `rh-satellite`/`rh-aap` (updates, secure baselines) | Only the technical hygiene part. Awareness itself is ⬜. | Low |
| 8.2 Security training | ⬜ | none | People. | High |

### Chapter 9: Cryptography
| Sections | Cov. | Products | Rationale | Conf. |
|---|---|---|---|---|
| 9.x Cryptography policy, key and certificate management | 🟥/🟧 | `rh-rhel` (crypto policies, FIPS mode, PQC in RHEL 10), `rh-idm` (integrated CA), `rh-openshift` (etcd encryption, cert management) | System-wide algorithm policy and certificate lifecycle. HSMs and external key management are ecosystem. | High (PQC: Medium) |

### Chapter 10: Human resources security
| Sections | Cov. | Products | Rationale | Conf. |
|---|---|---|---|---|
| 10.1–10.4 | ⬜ | none | HR processes. (10.3 deprovisioning is technically supported by `rh-idm`/`rh-keycloak`, but it is an identity topic. See Chapter 11.) | High |

### Chapter 11: Access control
| Sections | Cov. | Products | Rationale | Conf. |
|---|---|---|---|---|
| 11.1 Access control policy | ⬜ | none | Policy. | High |
| 11.2 Access rights management | 🟥 | `rh-idm`, `rh-keycloak`, `rh-openshift` (RBAC), `rh-aap` (RBAC) | Central identity, groups and role-based access, de-provisioning. | High |
| 11.3 Privileged accounts, 11.4 Administration systems | 🟥/🟧 | `rh-idm` (sudo rules, HBAC), `rh-rhel` (session recording), `rh-aap` | Privileged access on Linux. A full PAM vault is ecosystem. | Medium (session recording is unverified) |
| 11.5 Identification, 11.6 Authentication | 🟥 | `rh-idm`, `rh-keycloak` | Unique identity, SSO, Kerberos, OIDC. | High |
| 11.7 Multi-factor authentication | 🟥/🟧 | `rh-keycloak` (OTP, WebAuthn), `rh-idm` (OTP, smart card) | MFA for apps and Linux. Integration with an existing IdP is common. | High |

### Chapter 12: Asset management
| Sections | Cov. | Products | Rationale | Conf. |
|---|---|---|---|---|
| 12.1 Classification, 12.2 Handling, 12.3 Removable media | ⬜/🟨 | `rh-rhel` (USBGuard) *(verify)* | Mostly organisational. | Low |
| 12.4 Asset inventory | 🟧 | `rh-satellite`, `rh-insights`, `rh-aap` (inventory), `rh-tssc` (software inventory via SBOM) | Inventory of hosts and software. Covers only the Red Hat estate and what is connected. A CMDB is ecosystem. | Medium |
| 12.5 Return/deletion at termination | ⬜ | none | HR and process. | High |

### Chapter 13: Environmental and physical security
| Sections | Cov. | Products | Rationale | Conf. |
|---|---|---|---|---|
| 13.1–13.3 | ⬜ | none | Physical. `rh-coco` supports data-in-use protection against infrastructure operators, but this does not replace physical controls. | High |

### Coverage summary
Out of about 52 sections, roughly **15–18 have a meaningful Red Hat mapping** (mostly Chapters 3.2, 4.2, 6, 9, 11 and 12.4). Roughly **60% are governance, people or physical**. This supports the honest-assessment positioning, and the tool should report it openly (FR-R6).

## 4. Implications for the SPEC
1. Questions should be **one per ENISA section (about 52)**, not 35–40. They can be grouped in the UI by chapter. Lighter coverage is possible by using only the 20-ish sections that matter for self-assessment, but this is a decision for you (see questions below).
2. Mapping `coverage` has four values. Add a `confidence` and a `sourceNote` field on each mapping. Add `status: verified|proposed` so unverified claims are visibly marked in the output.
3. Add `lifecycle: ga|preview|emerging` to solutions (Hardened Images, PQC features).
4. Keep a `claimsRegistry` of every product claim with date and source URL, so product owners can review it.
