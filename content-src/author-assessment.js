#!/usr/bin/env node
// NIS-010: Author data/nis2-assessment.json (13 chapters, one question per
// ENISA section) from content-src/enisa-intermediate.json (NIS-006 output).
//
// - Node only, zero dependencies, deterministic output.
// - Prompts, rubrics, controlCategory and IDs below are our own authored
//   content (SPEC C-1c). auditEvidence items are adapted (shortened) from the
//   ENISA intermediate evidence blocks (SPEC C-1a/C-2) with attribution in
//   meta-adjacent UI strings (js/strings.js), README.md and reports.
// - Vendor-neutral: no product or vendor names (checked by the generator and
//   by scripts/lint.js against config/neutrality-terms.json, NIS-011).
// - Control categories follow SPEC 3.1: technical_core (own technical
//   implementation), technical_ecosystem (needs supplier/partner or
//   third-party capability), governance_physical (governance, people or
//   physical). Roughly 60% of sections are governance/ecosystem by design
//   (SPEC 1.3a), so Tab 3 honestly reports partial Red Hat relevance.
// - Run: node content-src/author-assessment.js
//   (reads content-src/enisa-intermediate.json, writes data/nis2-assessment.json)

"use strict";

const fs = require("fs");
const path = require("path");
const { RUBRICS } = require("./rubrics");
const { GUIDANCE } = require("./guidance");
const { EVIDENCE } = require("./evidence");
const { PROFILES, tagsForQuestion } = require("./profiles");
const { SELF_CHECKS } = require("./self-checks");

const REPO_ROOT = path.resolve(__dirname, "..");
const INTERMEDIATE = path.join(__dirname, "enisa-intermediate.json");
const OUTPUT = path.join(REPO_ROOT, "data", "nis2-assessment.json");

const SCHEMA_VERSION = "1.4.0";
const FRAMEWORK = "ENISA NIS2 Technical Implementation Guidance (Reg. EU 2024/2690)";

// Banned vendor/product terms for the neutral bank, loaded from the
// configurable NIS-011 list (config/neutrality-terms.json) so the generator
// guard and the lint gate can never drift apart. Falls back to a small
// built-in list only when the config file is missing (for example when this
// script is vendored elsewhere).
let BANNED_TERMS;
try {
  const termsData = JSON.parse(
    fs.readFileSync(path.join(REPO_ROOT, "config", "neutrality-terms.json"), "utf8")
  );
  BANNED_TERMS = Array.isArray(termsData) ? termsData : termsData.terms;
  if (!Array.isArray(BANNED_TERMS)) {
    throw new Error("no terms array");
  }
} catch (err) {
  BANNED_TERMS = [
    "Red Hat",
    "RedHat",
    "OpenShift",
    "Ansible",
    "RHEL",
    "Microsoft",
    "Azure",
    "AWS",
    "Google Cloud",
    "Cisco",
    "IBM",
    "Oracle",
    "VMware",
  ];
}

const DOMAIN_TITLES = {
  1: "Policy on the Security of Network and Information Systems",
  2: "Risk Management Policy",
  3: "Incident Handling",
  4: "Business Continuity and Crisis Management",
  5: "Supply Chain Security",
  6: "Security in Acquisition, Development and Maintenance",
  7: "Policies and Procedures to Assess the Effectiveness of Measures",
  8: "Basic Cyber Hygiene Practices and Security Training",
  9: "Cryptography",
  10: "Human Resources Security",
  11: "Access Control",
  12: "Asset Management",
  13: "Environmental and Physical Security",
};

const DOMAIN_SLUGS = {
  1: "security-policy",
  2: "risk-management",
  3: "incident-handling",
  4: "business-continuity",
  5: "supply-chain",
  6: "secure-lifecycle",
  7: "effectiveness-assessment",
  8: "hygiene-training",
  9: "cryptography",
  10: "hr-security",
  11: "access-control",
  12: "asset-management",
  13: "physical-security",
};

// Per-section authored metadata. prompt and topic are our own wording;
// enisaRef cites the Annex section (SPEC C-1). Titles clean up
// pdftotext bleed where a trailing chapter heading leaked into the last
// section title of a chapter (see content-src/PROVENANCE.md).
const SECTIONS = {
  "1.1": { slug: "policy-security", category: "governance_physical", topic: "security policy", prompt: "How mature is the policy on the security of network and information systems, including active management-body approval, communication, and annual review?" },
  "1.2": { slug: "roles-responsibilities", category: "governance_physical", topic: "security roles and responsibilities", prompt: "How mature is the assignment of security roles, responsibilities, and reporting lines, including segregation of conflicting duties?" },
  "2.1": { slug: "risk-framework", category: "governance_physical", topic: "risk management framework", prompt: "How mature is the risk management framework, including documented assessments and a monitored risk treatment plan?" },
  "2.2": { slug: "compliance-monitoring", category: "governance_physical", topic: "compliance monitoring", prompt: "How mature is compliance monitoring of network and information security requirements, including technical drift detection and exception tracking?" },
  "2.3": { slug: "independent-review", category: "governance_physical", topic: "independent security reviews", prompt: "How mature are independent reviews of security measures and incident handling, including follow-up on findings?" },
  "3.1": { slug: "incident-policy", category: "governance_physical", topic: "incident handling policy", prompt: "How mature is the incident handling policy, including roles, out-of-hours escalation, 24h/72h/1-month regulatory reporting timelines, and periodic testing?" },
  "3.2": { slug: "monitoring-logging", category: "technical_core", topic: "monitoring and logging", prompt: "How mature are monitoring and logging, including log collection, protection, correlation, and retention?" },
  "3.3": { slug: "event-reporting", category: "governance_physical", topic: "event reporting", prompt: "How mature is event reporting by personnel and automated sources, including reporting channels and timelines?" },
  "3.4": { slug: "event-classification", category: "governance_physical", topic: "event assessment and classification", prompt: "How mature are event assessment and classification, including clear thresholds for declaring significant incidents within the 24h/72h reporting windows?" },
  "3.5": { slug: "incident-response", category: "technical_core", topic: "incident response", prompt: "How mature is incident response, including repeatable or automated containment, eradication, recovery, and forensic evidence handling?" },
  "3.6": { slug: "post-incident-review", category: "governance_physical", topic: "post-incident reviews", prompt: "How mature are post-incident reviews, including root-cause analysis and lessons applied?" },
  "4.1": { slug: "continuity-recovery-plan", category: "governance_physical", topic: "business continuity and recovery plans", prompt: "How mature are business continuity and disaster recovery plans, including recovery objectives and testing?" },
  "4.2": { slug: "backup-redundancy", category: "technical_core", topic: "backup and redundancy", prompt: "How mature are backup and redundancy arrangements, including off-site copies and restore testing?" },
  "4.3": { slug: "crisis-management", category: "governance_physical", topic: "crisis management", prompt: "How mature is crisis management, including crisis roles, communication, and exercises?" },
  "5.1": { slug: "supply-chain-policy", category: "technical_ecosystem", topic: "supply chain security", prompt: "How mature is supply chain security across both commercial suppliers and open-source software (FOSS) dependencies, including risk assessment, support lifecycles, and contract or stewardship terms?" },
  "5.2": { slug: "supplier-registry", category: "technical_ecosystem", topic: "supplier and service provider registry", prompt: "How mature is the registry of direct suppliers and service providers, including contact points and supplied products?" },
  "6.1": { slug: "secure-acquisition", category: "technical_ecosystem", topic: "security in acquisition", prompt: "How mature is security in acquisition of ICT products, services, and open-source components, including security requirements, support/end-of-life commitments, and acceptance checks?" },
  "6.2": { slug: "secure-development", category: "technical_ecosystem", topic: "secure development lifecycle", prompt: "How mature is the secure development lifecycle, including security requirements, code review, third-party open-source dependency vetting, SBOMs, and build provenance?" },
  "6.3": { slug: "configuration-management", category: "technical_core", topic: "configuration management", prompt: "How mature is configuration management across servers, networks, and container platforms, including hardened baselines, drift detection, and change records?" },
  "6.4": { slug: "change-maintenance", category: "technical_core", topic: "change, repair, and maintenance control", prompt: "How mature are change, repair, and maintenance procedures across servers, networks, and platforms, including repeatable testing, rollback, and audit trails?" },
  "6.5": { slug: "security-testing", category: "technical_core", topic: "security testing", prompt: "How mature is security testing, including vulnerability scanning and penetration testing?" },
  "6.6": { slug: "patch-management", category: "technical_core", topic: "security patch management", prompt: "How mature is security patch management across operating systems, container platforms, appliances, and open-source dependencies, including prioritisation, support lifecycles, and timely deployment?" },
  "6.7": { slug: "network-security", category: "technical_core", topic: "network security", prompt: "How mature is network security across perimeter, east-west internal, hybrid-cloud, and OT/edge links, including filtering, monitoring, and encryption in transit?" },
  "6.8": { slug: "network-segmentation", category: "technical_core", topic: "network segmentation", prompt: "How mature is network segmentation across network zones and container/workload platforms, including separation of critical zones and least-privilege access enforcement?" },
  "6.9": { slug: "malware-protection", category: "technical_core", topic: "protection against malicious software", prompt: "How mature is protection against malicious and unauthorised software across endpoints, servers, and container runtimes, including execution controls and signed-artifact enforcement?" },
  "6.10": { slug: "vulnerability-disclosure", category: "technical_core", topic: "vulnerability handling and disclosure", prompt: "How mature are vulnerability handling and coordinated disclosure procedures across commercial and open-source components, including intake, SBOM/VEX triage, and remediation tracking?" },
  "7.1": { slug: "effectiveness-policy", category: "governance_physical", topic: "effectiveness-assessment policy", prompt: "How mature is the policy for assessing the effectiveness of cybersecurity risk-management measures?" },
  "7.2": { slug: "effectiveness-measurement", category: "governance_physical", topic: "effectiveness monitoring and measurement", prompt: "How mature are the methods for monitoring and measuring the effectiveness of security measures (beyond paper policies), including continuous technical evidence and management reporting?" },
  "7.3": { slug: "effectiveness-review", category: "governance_physical", topic: "effectiveness-assessment reviews", prompt: "How mature is the periodic review and update of the effectiveness-assessment policy and procedures?" },
  "8.1": { slug: "awareness-hygiene", category: "governance_physical", topic: "awareness and cyber hygiene", prompt: "How mature are awareness raising and basic cyber hygiene practices for personnel?" },
  "8.2": { slug: "security-training", category: "governance_physical", topic: "security training", prompt: "How mature is security training, including mandatory management-body (board/executive) training, role-based technical content, frequency, and records?" },
  "9.1": { slug: "cryptography-policy", category: "technical_core", topic: "cryptography policy", prompt: "How mature is the cryptography policy, covering adequate use of cryptography for confidentiality, authenticity, and integrity?" },
  "9.2": { slug: "crypto-requirements", category: "technical_core", topic: "cryptographic requirements and key management", prompt: "How mature are the defined cryptographic requirements, including algorithms, key lengths, protocols, and key management?" },
  "9.3": { slug: "crypto-review", category: "technical_core", topic: "cryptography reviews", prompt: "How mature is the periodic review of cryptography in line with the state of the art?" },
  "10.1": { slug: "hr-security", category: "governance_physical", topic: "human resources security", prompt: "How mature is human resources security, including screening at hiring and ongoing responsibilities?" },
  "10.2": { slug: "background-verification", category: "governance_physical", topic: "background verification", prompt: "How mature is verification of background and qualifications, proportionate to role risk?" },
  "10.3": { slug: "termination-procedures", category: "governance_physical", topic: "termination and transfer procedures", prompt: "How mature are termination and change-of-employment procedures, including access revocation and asset return?" },
  "10.4": { slug: "disciplinary-process", category: "governance_physical", topic: "disciplinary process", prompt: "How mature is the disciplinary process for violations of security policies?" },
  "11.1": { slug: "access-policy", category: "governance_physical", topic: "access control policy", prompt: "How mature is the access control policy, including least privilege and periodic review?" },
  "11.2": { slug: "access-rights", category: "technical_core", topic: "management of access rights", prompt: "How mature is management of access rights across human and non-human/service accounts, including provisioning, periodic review, and timely removal?" },
  "11.3": { slug: "privileged-accounts", category: "technical_core", topic: "privileged account control", prompt: "How mature is control of privileged accounts, root/sudo access, and SSH keys, including credential vaulting, short-lived access, and session monitoring?" },
  "11.4": { slug: "admin-systems", category: "technical_core", topic: "administration system protection", prompt: "How mature is the protection of administration systems, control planes (Kubernetes/cloud/hypervisors), out-of-band management, and dedicated administration workstations?" },
  "11.5": { slug: "identification", category: "technical_core", topic: "identification", prompt: "How mature is identification across human users, local OS accounts, and non-human/service identities (API/CI tokens), including unique IDs and account inventory?" },
  "11.6": { slug: "authentication", category: "technical_core", topic: "authentication", prompt: "How mature is authentication across users, SSH keys, and machine secrets, including password/secret rules, lockout, and elimination of hardcoded credentials?" },
  "11.7": { slug: "mfa", category: "technical_core", topic: "multi-factor authentication", prompt: "How mature is multi-factor authentication across corporate SSO/VPN, direct server SSH, cluster/cloud APIs, internal admin consoles, and third-party remote access?" },
  "12.1": { slug: "asset-classification", category: "governance_physical", topic: "asset classification", prompt: "How mature is asset classification, including ownership and handling labels?" },
  "12.2": { slug: "asset-handling", category: "governance_physical", topic: "handling of assets", prompt: "How mature is handling of assets in line with classification, including media and information transfer?" },
  "12.3": { slug: "removable-media", category: "technical_core", topic: "removable media control", prompt: "How mature is the removable media policy, including authorisation and encryption?" },
  "12.4": { slug: "asset-inventory", category: "technical_core", topic: "asset inventory", prompt: "How mature is the asset inventory across hardware, operating systems, containers, cloud services, and open-source software components (including owners and end-of-life status)?" },
  "12.5": { slug: "asset-return", category: "governance_physical", topic: "asset return on termination", prompt: "How mature are procedures for deposit, return, or deletion of assets on termination of employment?" },
  "13.1": { slug: "supporting-utilities", category: "governance_physical", topic: "supporting utility protection", prompt: "How mature is protection of supporting utilities (power, cooling, connectivity) against failure?" },
  "13.2": { slug: "physical-threats", category: "governance_physical", topic: "physical and environmental protection", prompt: "How mature is protection against physical and environmental threats (fire, flood, physical damage)?" },
  "13.3": { slug: "perimeter-access", category: "governance_physical", topic: "perimeter and physical access control", prompt: "How mature are perimeter and physical access controls, including entry logging and visitor supervision?" },
};

// NIS-008: own informative mapping from ENISA sections to ISO/IEC 27001:2022
// Annex A control identifiers and NIST CSF 2.0 category identifiers.
// Identifiers only (no control text, SPEC 7b). Authored by the repo from the
// ENISA section topics and the public identifier lists; never copied from
// CISO Assistant (AGPL). ENISA remains the source of record; see
// docs/standard-refs.md for sources and method.
const STANDARD_REFS = {
  "1.1": { iso27001: ["A.5.1"], nistCsf: ["GV.PO-01", "GV.OC-01"] },
  "1.2": { iso27001: ["A.5.2", "A.5.3"], nistCsf: ["GV.RR-01", "GV.RR-02"] },
  "2.1": { iso27001: ["A.5.1", "A.5.36"], nistCsf: ["GV.RM-01", "ID.RA-01"] },
  "2.2": { iso27001: ["A.5.36", "A.5.31"], nistCsf: ["GV.OV-01", "GV.OV-02"] },
  "2.3": { iso27001: ["A.5.35"], nistCsf: ["GV.OV-01", "ID.IM-01"] },
  "3.1": { iso27001: ["A.5.24"], nistCsf: ["RS.MA-01", "GV.PO-01"] },
  "3.2": { iso27001: ["A.8.15", "A.8.16"], nistCsf: ["DE.CM-01", "DE.CM-09", "PR.PS-04"] },
  "3.3": { iso27001: ["A.6.8", "A.5.25"], nistCsf: ["RS.CO-02", "DE.AE-06"] },
  "3.4": { iso27001: ["A.5.25"], nistCsf: ["RS.MA-03", "DE.AE-08"] },
  "3.5": { iso27001: ["A.5.26", "A.5.28"], nistCsf: ["RS.MI-01", "RS.MI-02", "RS.AN-03"] },
  "3.6": { iso27001: ["A.5.27"], nistCsf: ["ID.IM-01", "ID.IM-03"] },
  "4.1": { iso27001: ["A.5.29", "A.5.30"], nistCsf: ["RC.RP-01", "PR.IR-03"] },
  "4.2": { iso27001: ["A.8.13", "A.8.14"], nistCsf: ["PR.DS-11", "PR.IR-04", "RC.RP-02"] },
  "4.3": { iso27001: ["A.5.24", "A.5.29"], nistCsf: ["RS.CO-02", "RS.CO-03", "RC.CO-03"] },
  "5.1": { iso27001: ["A.5.19", "A.5.20", "A.5.21"], nistCsf: ["GV.SC-01", "GV.SC-02"] },
  "5.2": { iso27001: ["A.5.19", "A.5.22"], nistCsf: ["GV.SC-01", "GV.SC-04"] },
  "6.1": { iso27001: ["A.5.20", "A.5.23"], nistCsf: ["GV.SC-02", "GV.SC-05"] },
  "6.2": { iso27001: ["A.8.25", "A.8.26", "A.8.28"], nistCsf: ["PR.PS-06", "PR.PS-01"] },
  "6.3": { iso27001: ["A.8.9"], nistCsf: ["PR.PS-01", "PR.IR-01"] },
  "6.4": { iso27001: ["A.8.32"], nistCsf: ["PR.PS-01", "PR.PS-02"] },
  "6.5": { iso27001: ["A.8.29"], nistCsf: ["DE.CM-01", "ID.RA-01"] },
  "6.6": { iso27001: ["A.8.8"], nistCsf: ["PR.PS-02", "ID.RA-01"] },
  "6.7": { iso27001: ["A.8.20", "A.8.21"], nistCsf: ["PR.IR-01", "PR.DS-02"] },
  "6.8": { iso27001: ["A.8.22"], nistCsf: ["PR.IR-01", "PR.AA-05"] },
  "6.9": { iso27001: ["A.8.7"], nistCsf: ["PR.PS-05", "DE.CM-09"] },
  "6.10": { iso27001: ["A.8.8", "A.5.26"], nistCsf: ["ID.RA-08", "ID.RA-01"] },
  "7.1": { iso27001: ["A.5.35", "A.5.36"], nistCsf: ["GV.OV-01", "ID.IM-01"] },
  "7.2": { iso27001: ["A.5.35", "A.5.36"], nistCsf: ["GV.OV-02", "ID.IM-02"] },
  "7.3": { iso27001: ["A.5.35", "A.5.36"], nistCsf: ["GV.OV-03", "ID.IM-01"] },
  "8.1": { iso27001: ["A.6.3", "A.7.7"], nistCsf: ["PR.AT-01"] },
  "8.2": { iso27001: ["A.6.3"], nistCsf: ["PR.AT-01", "PR.AT-02"] },
  "9.1": { iso27001: ["A.8.24"], nistCsf: ["PR.DS-01", "PR.DS-02"] },
  "9.2": { iso27001: ["A.8.24"], nistCsf: ["PR.DS-01", "PR.DS-02", "PR.AA-01"] },
  "9.3": { iso27001: ["A.8.24", "A.5.35"], nistCsf: ["ID.IM-01", "PR.DS-01"] },
  "10.1": { iso27001: ["A.6.1", "A.6.2"], nistCsf: ["GV.RR-04", "PR.AT-01"] },
  "10.2": { iso27001: ["A.6.1"], nistCsf: ["GV.RR-04", "GV.RR-01"] },
  "10.3": { iso27001: ["A.6.5", "A.5.18"], nistCsf: ["PR.AA-01", "PR.AA-05", "GV.RR-04"] },
  "10.4": { iso27001: ["A.6.4"], nistCsf: ["GV.RR-04", "GV.RR-02"] },
  "11.1": { iso27001: ["A.5.15", "A.5.17"], nistCsf: ["GV.PO-01", "PR.AA-05"] },
  "11.2": { iso27001: ["A.5.18"], nistCsf: ["PR.AA-01", "PR.AA-05"] },
  "11.3": { iso27001: ["A.8.2", "A.8.5"], nistCsf: ["PR.AA-05", "PR.AA-01"] },
  "11.4": { iso27001: ["A.8.2"], nistCsf: ["PR.AA-05", "PR.PS-01"] },
  "11.5": { iso27001: ["A.5.16"], nistCsf: ["PR.AA-01", "PR.AA-02"] },
  "11.6": { iso27001: ["A.5.17", "A.8.5"], nistCsf: ["PR.AA-01", "PR.AA-03"] },
  "11.7": { iso27001: ["A.8.5"], nistCsf: ["PR.AA-03", "PR.AA-05"] },
  "12.1": { iso27001: ["A.5.12", "A.5.9"], nistCsf: ["ID.AM-05", "PR.DS-01"] },
  "12.2": { iso27001: ["A.5.13", "A.5.14"], nistCsf: ["PR.DS-01", "PR.DS-02"] },
  "12.3": { iso27001: ["A.7.10", "A.8.1"], nistCsf: ["PR.DS-01", "PR.PS-01"] },
  "12.4": { iso27001: ["A.5.9"], nistCsf: ["ID.AM-01", "ID.AM-02"] },
  "12.5": { iso27001: ["A.5.11", "A.6.5"], nistCsf: ["ID.AM-08", "GV.RR-04"] },
  "13.1": { iso27001: ["A.7.11"], nistCsf: ["PR.IR-02", "PR.IR-03", "PR.IR-04"] },
  "13.2": { iso27001: ["A.7.5"], nistCsf: ["PR.IR-02", "ID.RA-03"] },
  "13.3": { iso27001: ["A.7.1", "A.7.2"], nistCsf: ["PR.AA-06"] },
};

function makeRubric(topic) {
  return {
    0: "No " + topic + " in place. Activity is missing or purely ad hoc with no records.",
    1: "Initial " + topic + ": informal steps exist for some systems or teams, but coverage is partial and undocumented.",
    2: "Developing " + topic + ": a defined approach covers most in-scope areas with assigned responsibilities; evidence is collected inconsistently.",
    3: "Defined " + topic + ": the approach is documented, communicated, and followed across the scope; compliance is monitored and reviewed at least annually.",
    4: "Optimised " + topic + ": effectiveness is measured with indicators, lessons from incidents and reviews drive improvement, and records demonstrate continual advancement.",
  };
}

function normalizeSpace(s) {
  return String(s).replace(/\s+/g, " ").trim();
}

function cleanFootnoteNoise(s) {
  return normalizeSpace(s)
    .replace(/\(\s*\d+\s*\)/g, "")
    .replace(/\s+([.,;:])/g, "$1")
    .replace(/\s+/g, " ")
    .trim();
}

function shortenSentence(text, maxLen) {
  const clean = normalizeSpace(text);
  if (clean.length <= maxLen) {
    return clean;
  }
  const cut = clean.slice(0, maxLen);
  // Prefer a complete sentence boundary when available in the latter half.
  const lastPeriod = cut.lastIndexOf(". ");
  if (lastPeriod > maxLen * 0.45) {
    return cut.slice(0, lastPeriod + 1).trim();
  }
  const lastSpace = cut.lastIndexOf(" ");
  let out = (lastSpace > maxLen * 0.6 ? cut.slice(0, lastSpace) : cut)
    .replace(/[;,.:\s]+$/, "")
    .replace(/\b(?:for|and|or|of|to|in|with|by|the|a|an|as|beyond|through|from|into|e\.g\.|i\.e\.)$/i, "")
    .replace(/[;,.:\s]+$/, "");
  // Close an unclosed parenthesis if truncation occurred inside one.
  const opens = (out.match(/\(/g) || []).length;
  const closes = (out.match(/\)/g) || []).length;
  if (opens > closes) {
    const idx = out.lastIndexOf("(");
    if (idx > maxLen * 0.4) {
      out = out.slice(0, idx).replace(/[;,.:\s]+$/, "");
    } else {
      out += ")";
    }
  }
  return out + ".";
}

function shortenEvidence(text, maxLen) {
  return shortenSentence(text, maxLen);
}

// Merge a trailing-colon header with its immediately following semicolon
// sub-bullets (e.g., "Logs ... may include:" + "timestamps;" + ...) into one
// readable bullet while preserving the exact ENISA prefix for provenance.
function foldEvidenceItems(rawList) {
  const out = [];
  let i = 0;
  while (i < rawList.length) {
    const cur = normalizeSpace(rawList[i]);
    if (!cur) {
      i += 1;
      continue;
    }
    if (cur.endsWith(":") && i + 1 < rawList.length) {
      const subs = [];
      let j = i + 1;
      while (j < rawList.length) {
        const nxt = normalizeSpace(rawList[j]);
        if (!nxt) {
          j += 1;
          continue;
        }
        const looksSub = /;$/.test(nxt) || (nxt.length < 70 && /^[a-z0-9]/.test(nxt));
        if (!looksSub) {
          break;
        }
        const cleanedSub = nxt.replace(/[;.\s]+$/, "").trim();
        if (cleanedSub && !/^(and|or)$/i.test(cleanedSub)) {
          subs.push(cleanedSub);
        }
        j += 1;
        if (subs.length >= 4) {
          // Skip remaining sub-bullets belonging to this list.
          while (j < rawList.length && /;$/.test(normalizeSpace(rawList[j]))) {
            j += 1;
          }
          break;
        }
      }
      if (subs.length > 0) {
        out.push(cur + " " + subs.join("; ") + ".");
        i = j;
        continue;
      }
    }
    // Skip stray short semicolon fragments that weren't preceded by a header.
    if (/;$/.test(cur) && cur.length < 40) {
      i += 1;
      continue;
    }
    out.push(cur);
    i += 1;
  }
  return out;
}

// Collect 2-3 complete, self-contained ENISA guidance bullets explaining what
// the control means in practice (CC BY 4.0 adapted, NIS-017).
// Filters out split list fragments (lowercase starts, trailing commas/colons/
// semicolons/conjunctions) and prioritises concrete FOSS, support-lifecycle,
// end-of-life, and third-party dependency guidance when present in the section.
const HIGH_SIGNAL_GUIDANCE_RE = /foss|open[\s-]source|oss steward|end[\s-]of[\s-]life|unsupported|third[\s-]party|support contract|life\s?cycle|obsolescence|sbom|provenance|vulnerability/i;
const GENERIC_STANDARDS_RE = /^take into account (?:well known|industry-recognised) standards/i;

function isCompleteGuidanceSentence(s) {
  if (!s || s.length < 35) {
    return false;
  }
  if (!/^[A-Z]/.test(s)) {
    return false;
  }
  if (/[,;:]$|\b(?:and|or)$/i.test(s)) {
    return false;
  }
  if (/^(see|refer to)\s+/i.test(s) && s.length < 80) {
    return false;
  }
  // Skip bare standard-citation lines like "ISO 22301:2019 - ..."
  if (/^(?:ISO|NIST|EN|IEC)\s+\d+/i.test(s) && !/[.!?]$/.test(s)) {
    return false;
  }
  return true;
}

function extractGuidance(deref) {
  const seen = new Set();
  const scored = [];
  let order = 0;
  for (const req of deref) {
    for (const item of req.guidance || []) {
      const clean = cleanFootnoteNoise(item).replace(/▪|/g, "").replace(/\s+/g, " ").trim();
      if (!isCompleteGuidanceSentence(clean)) {
        continue;
      }
      const key = clean.toLowerCase();
      if (seen.has(key)) {
        continue;
      }
      seen.add(key);
      let priority = 1;
      if (HIGH_SIGNAL_GUIDANCE_RE.test(clean)) {
        priority = 2;
      } else if (GENERIC_STANDARDS_RE.test(clean)) {
        priority = 0;
      }
      scored.push({ text: shortenSentence(clean, 300), priority: priority, order: order++ });
    }
  }
  if (scored.length > 0) {
    scored.sort((a, b) => (b.priority - a.priority) || (a.order - b.order));
    return scored.slice(0, 3).map((x) => x.text);
  }
  // Fallback if every guidance bullet in a section was a colon-header list:
  // fold and take up to 2 complete items.
  const fallback = [];
  const raw = deref.flatMap((r) => r.guidance || []);
  for (const item of foldEvidenceItems(raw)) {
    const clean = cleanFootnoteNoise(item).replace(/▪|/g, "").replace(/\s+/g, " ").trim();
    if (clean.length >= 25 && /^[A-Z]/.test(clean) && !/[,;:]$/.test(clean)) {
      fallback.push(shortenSentence(clean, 300));
      if (fallback.length >= 2) {
        break;
      }
    }
  }
  return fallback;
}

function checkNeutral(text, where) {
  for (const term of BANNED_TERMS) {
    if (text.includes(term)) {
      throw new Error("author-assessment: banned vendor term \"" + term + "\" in " + where);
    }
  }
}

function build() {
  const intermediate = JSON.parse(fs.readFileSync(INTERMEDIATE, "utf8"));
  const byId = new Map(intermediate.requirements.map((r) => [r.id, r]));
  const sectionById = new Map(intermediate.sections.map((s) => [s.id, s]));

  // Every authored section must exist in the intermediate output and vice versa.
  const missing = Object.keys(SECTIONS).filter((id) => !sectionById.has(id));
  if (missing.length > 0) {
    throw new Error("author-assessment: sections missing from intermediate: " + missing.join(", "));
  }
  const extra = intermediate.sections.map((s) => s.id).filter((id) => !SECTIONS[id]);
  if (extra.length > 0) {
    throw new Error("author-assessment: intermediate has sections without authored metadata: " + extra.join(", "));
  }

  const chapters = intermediate.chapters.slice().sort((a, b) => a.number - b.number);
  if (chapters.length !== 13 || chapters.some((c, i) => c.number !== i + 1)) {
    throw new Error("author-assessment: expected chapters 1-13, got " + chapters.map((c) => c.number).join(","));
  }

  const domains = chapters.map((ch) => {
    const num = ch.number;
    const sectionIds = ch.sections.slice().sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));
    const questions = sectionIds.map((sectionId) => {
      const meta = SECTIONS[sectionId];
      const section = sectionById.get(sectionId);
      const deref = section.requirementIds.map((rid) => byId.get(rid)).filter(Boolean);

      const auditEvidence = EVIDENCE[sectionId];
      if (!Array.isArray(auditEvidence) || auditEvidence.length < 2 || auditEvidence.length > 5) {
        throw new Error("author-assessment: missing or invalid auditEvidence for section " + sectionId);
      }
      const guidance = GUIDANCE[sectionId];
      if (!Array.isArray(guidance) || guidance.length === 0) {
        throw new Error("author-assessment: missing guidance for section " + sectionId);
      }

      const id = sectionId.replace(/\./g, "-") + "-" + meta.slug;
      const enisaRef = "Annex " + sectionId;
      const rubric = RUBRICS[sectionId];
      if (!rubric) {
        throw new Error("author-assessment: missing concrete rubric for section " + sectionId);
      }

      for (const text of [
        meta.prompt,
        rubric["0"],
        rubric["1"],
        rubric["2"],
        rubric["3"],
        rubric["4"],
        ...guidance,
        ...auditEvidence,
      ]) {
        checkNeutral(text, id);
      }

      // NIS-092a/092b: optional Reality Check selfCheck (baseline[3] + optimised[1]).
      // All 53 questions carry it (NIS-092b); all strings stay vendor-neutral.
      let selfCheck = null;
      if (Object.prototype.hasOwnProperty.call(SELF_CHECKS, id)) {
        const raw = SELF_CHECKS[id];
        if (
          !raw ||
          !Array.isArray(raw.baseline) ||
          raw.baseline.length !== 3 ||
          !Array.isArray(raw.optimised) ||
          raw.optimised.length !== 1
        ) {
          throw new Error("author-assessment: invalid SELF_CHECKS entry for " + id);
        }
        for (const text of [...raw.baseline, ...raw.optimised]) {
          if (typeof text !== "string" || text.length < 20) {
            throw new Error("author-assessment: selfCheck text too short for " + id);
          }
          checkNeutral(text, id + " selfCheck");
        }
        selfCheck = {
          baseline: raw.baseline.slice(),
          optimised: raw.optimised.slice(),
        };
      }

      const refs = STANDARD_REFS[sectionId];
      if (!refs || !Array.isArray(refs.iso27001) || !Array.isArray(refs.nistCsf)) {
        throw new Error("author-assessment: missing STANDARD_REFS for section " + sectionId);
      }
      const standardRefs = {
        iso27001: refs.iso27001.slice(),
        nistCsf: refs.nistCsf.slice(),
      };

      const questionObj = {
        id: id,
        enisaRef: enisaRef,
        controlCategory: meta.category,
        prompt: meta.prompt,
        rubric: rubric,
        auditEvidence: auditEvidence,
        standardRefs: standardRefs,
        tags: tagsForQuestion(id),
      };
      if (selfCheck) {
        questionObj.selfCheck = selfCheck;
      }
      if (guidance.length > 0) {
        questionObj.guidance = guidance;
      }
      return questionObj;
    });
    return {
      id: "ch" + num + "-" + DOMAIN_SLUGS[num],
      chapter: num,
      title: DOMAIN_TITLES[num],
      weight: 1.0,
      questions: questions,
    };
  });

  // NIS-090: role profiles + per-question tags (vendor-neutral). Every
  // question must belong to at least one team profile (100% coverage).
  const allIds = new Set();
  for (const d of domains) {
    for (const q of d.questions) {
      allIds.add(q.id);
      if (!Array.isArray(q.tags) || q.tags.length === 0) {
        throw new Error("author-assessment: question without profile tags: " + q.id);
      }
    }
  }
  for (const p of PROFILES) {
    for (const text of [p.label, p.description, p.audience || ""]) {
      checkNeutral(text, "profile " + p.id);
    }
    for (const qid of p.questionIds) {
      if (!allIds.has(qid)) {
        throw new Error("author-assessment: profile " + p.id + " references unknown question " + qid);
      }
    }
  }
  const uncovered = [...allIds].filter((id) => tagsForQuestion(id).length === 0);
  if (uncovered.length > 0) {
    throw new Error("author-assessment: questions without a profile: " + uncovered.join(", "));
  }

  const profiles = PROFILES.map((p) => ({
    id: p.id,
    label: p.label,
    description: p.description,
    audience: p.audience,
    questionIds: p.questionIds.slice(),
  }));

  return {
    schemaVersion: SCHEMA_VERSION,
    framework: FRAMEWORK,
    maturityLevels: [
      { level: 0, label: "Non-Existent", summary: "Practice is absent." },
      { level: 1, label: "Initial", summary: "Practice is ad hoc." },
      { level: 2, label: "Developing", summary: "Practice is partially defined." },
      { level: 3, label: "Defined", summary: "Practice is defined and followed." },
      { level: 4, label: "Optimised", summary: "Practice is measured and improved." },
    ],
    targets: { important: 2.5, essential: 3.0 },
    profiles: profiles,
    domains: domains,
  };
}

function main() {
  const bank = build();
  const questionCount = bank.domains.reduce((n, d) => n + d.questions.length, 0);
  fs.mkdirSync(path.dirname(OUTPUT), { recursive: true });
  fs.writeFileSync(OUTPUT, JSON.stringify(bank, null, 2) + "\n", "utf8");
  console.log("author-assessment: chapters=" + bank.domains.length + " questions=" + questionCount + " -> " + path.relative(REPO_ROOT, OUTPUT));
}

if (require.main === module) {
  main();
}

module.exports = { build, SECTIONS, STANDARD_REFS, DOMAIN_TITLES, makeRubric, BANNED_TERMS };
