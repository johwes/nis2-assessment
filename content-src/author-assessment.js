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

const REPO_ROOT = path.resolve(__dirname, "..");
const INTERMEDIATE = path.join(__dirname, "enisa-intermediate.json");
const OUTPUT = path.join(REPO_ROOT, "data", "nis2-assessment.json");

const SCHEMA_VERSION = "1.2.0";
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
  "1.1": { slug: "policy-security", category: "governance_physical", topic: "security policy", prompt: "How mature is the policy on the security of network and information systems, including its approval, communication, and annual review?" },
  "1.2": { slug: "roles-responsibilities", category: "governance_physical", topic: "security roles and responsibilities", prompt: "How mature is the assignment of security roles, responsibilities, and reporting lines, including segregation of conflicting duties?" },
  "2.1": { slug: "risk-framework", category: "governance_physical", topic: "risk management framework", prompt: "How mature is the risk management framework, including documented assessments and a monitored risk treatment plan?" },
  "2.2": { slug: "compliance-monitoring", category: "governance_physical", topic: "compliance monitoring", prompt: "How mature is compliance monitoring of network and information security requirements?" },
  "2.3": { slug: "independent-review", category: "governance_physical", topic: "independent security reviews", prompt: "How mature are independent reviews of security measures and incident handling, including follow-up on findings?" },
  "3.1": { slug: "incident-policy", category: "governance_physical", topic: "incident handling policy", prompt: "How mature is the incident handling policy, including roles, communication, and periodic testing?" },
  "3.2": { slug: "monitoring-logging", category: "technical_core", topic: "monitoring and logging", prompt: "How mature are monitoring and logging, including log collection, protection, correlation, and retention?" },
  "3.3": { slug: "event-reporting", category: "governance_physical", topic: "event reporting", prompt: "How mature is event reporting by personnel and automated sources, including reporting channels and timelines?" },
  "3.4": { slug: "event-classification", category: "governance_physical", topic: "event assessment and classification", prompt: "How mature are event assessment and classification, including criteria for declaring incidents?" },
  "3.5": { slug: "incident-response", category: "technical_core", topic: "incident response", prompt: "How mature is incident response, including containment, eradication, recovery, and evidence handling?" },
  "3.6": { slug: "post-incident-review", category: "governance_physical", topic: "post-incident reviews", prompt: "How mature are post-incident reviews, including root-cause analysis and lessons applied?" },
  "4.1": { slug: "continuity-recovery-plan", category: "governance_physical", topic: "business continuity and recovery plans", prompt: "How mature are business continuity and disaster recovery plans, including recovery objectives and testing?" },
  "4.2": { slug: "backup-redundancy", category: "technical_core", topic: "backup and redundancy", prompt: "How mature are backup and redundancy arrangements, including off-site copies and restore testing?" },
  "4.3": { slug: "crisis-management", category: "governance_physical", topic: "crisis management", prompt: "How mature is crisis management, including crisis roles, communication, and exercises?" },
  "5.1": { slug: "supply-chain-policy", category: "technical_ecosystem", topic: "supply chain security", prompt: "How mature is supply chain security, including supplier requirements, risk assessment, and contract terms?" },
  "5.2": { slug: "supplier-registry", category: "technical_ecosystem", topic: "supplier and service provider registry", prompt: "How mature is the registry of direct suppliers and service providers, including contact points and supplied products?" },
  "6.1": { slug: "secure-acquisition", category: "technical_ecosystem", topic: "security in acquisition", prompt: "How mature is security in acquisition of ICT products and services, including requirements and acceptance checks?" },
  "6.2": { slug: "secure-development", category: "technical_ecosystem", topic: "secure development lifecycle", prompt: "How mature is the secure development lifecycle, including security requirements and code review?" },
  "6.3": { slug: "configuration-management", category: "technical_core", topic: "configuration management", prompt: "How mature is configuration management, including baselines, hardening, and change records?" },
  "6.4": { slug: "change-maintenance", category: "technical_core", topic: "change, repair, and maintenance control", prompt: "How mature are change, repair, and maintenance procedures, including testing and rollback?" },
  "6.5": { slug: "security-testing", category: "technical_core", topic: "security testing", prompt: "How mature is security testing, including vulnerability scanning and penetration testing?" },
  "6.6": { slug: "patch-management", category: "technical_core", topic: "security patch management", prompt: "How mature is security patch management, including prioritisation and timely deployment?" },
  "6.7": { slug: "network-security", category: "technical_core", topic: "network security", prompt: "How mature is network security, including filtering, monitoring, and protection of data in transit?" },
  "6.8": { slug: "network-segmentation", category: "technical_core", topic: "network segmentation", prompt: "How mature is network segmentation, including separation of critical zones and access enforcement?" },
  "6.9": { slug: "malware-protection", category: "technical_core", topic: "protection against malicious software", prompt: "How mature is protection against malicious and unauthorised software, including endpoint controls and application control?" },
  "6.10": { slug: "vulnerability-disclosure", category: "technical_core", topic: "vulnerability handling and disclosure", prompt: "How mature are vulnerability handling and coordinated disclosure procedures, including intake and remediation tracking?" },
  "7.1": { slug: "effectiveness-policy", category: "governance_physical", topic: "effectiveness-assessment policy", prompt: "How mature is the policy for assessing the effectiveness of cybersecurity risk-management measures?" },
  "7.2": { slug: "effectiveness-measurement", category: "governance_physical", topic: "effectiveness monitoring and measurement", prompt: "How mature are the methods for monitoring and measuring the effectiveness of security measures, including reporting to management?" },
  "7.3": { slug: "effectiveness-review", category: "governance_physical", topic: "effectiveness-assessment reviews", prompt: "How mature is the periodic review and update of the effectiveness-assessment policy and procedures?" },
  "8.1": { slug: "awareness-hygiene", category: "governance_physical", topic: "awareness and cyber hygiene", prompt: "How mature are awareness raising and basic cyber hygiene practices for personnel?" },
  "8.2": { slug: "security-training", category: "governance_physical", topic: "security training", prompt: "How mature is security training, including role-based content, frequency, and records?" },
  "9.1": { slug: "cryptography-policy", category: "technical_core", topic: "cryptography policy", prompt: "How mature is the cryptography policy, covering adequate use of cryptography for confidentiality, authenticity, and integrity?" },
  "9.2": { slug: "crypto-requirements", category: "technical_core", topic: "cryptographic requirements and key management", prompt: "How mature are the defined cryptographic requirements, including algorithms, key lengths, protocols, and key management?" },
  "9.3": { slug: "crypto-review", category: "technical_core", topic: "cryptography reviews", prompt: "How mature is the periodic review of cryptography in line with the state of the art?" },
  "10.1": { slug: "hr-security", category: "governance_physical", topic: "human resources security", prompt: "How mature is human resources security, including screening at hiring and ongoing responsibilities?" },
  "10.2": { slug: "background-verification", category: "governance_physical", topic: "background verification", prompt: "How mature is verification of background and qualifications, proportionate to role risk?" },
  "10.3": { slug: "termination-procedures", category: "governance_physical", topic: "termination and transfer procedures", prompt: "How mature are termination and change-of-employment procedures, including access revocation and asset return?" },
  "10.4": { slug: "disciplinary-process", category: "governance_physical", topic: "disciplinary process", prompt: "How mature is the disciplinary process for violations of security policies?" },
  "11.1": { slug: "access-policy", category: "governance_physical", topic: "access control policy", prompt: "How mature is the access control policy, including least privilege and periodic review?" },
  "11.2": { slug: "access-rights", category: "technical_core", topic: "management of access rights", prompt: "How mature is management of access rights, including provisioning, review, and removal?" },
  "11.3": { slug: "privileged-accounts", category: "technical_core", topic: "privileged account control", prompt: "How mature is control of privileged and administration accounts, including vaulting and session monitoring?" },
  "11.4": { slug: "admin-systems", category: "technical_core", topic: "administration system protection", prompt: "How mature is the protection of administration systems and dedicated administration workstations?" },
  "11.5": { slug: "identification", category: "technical_core", topic: "identification", prompt: "How mature is identification, including unique identities and inventory of accounts?" },
  "11.6": { slug: "authentication", category: "technical_core", topic: "authentication", prompt: "How mature is authentication, including password rules, lockout, and secure credential storage?" },
  "11.7": { slug: "mfa", category: "technical_core", topic: "multi-factor authentication", prompt: "How mature is multi-factor authentication for privileged, remote, and critical access?" },
  "12.1": { slug: "asset-classification", category: "governance_physical", topic: "asset classification", prompt: "How mature is asset classification, including ownership and handling labels?" },
  "12.2": { slug: "asset-handling", category: "governance_physical", topic: "handling of assets", prompt: "How mature is handling of assets in line with classification, including media and information transfer?" },
  "12.3": { slug: "removable-media", category: "technical_core", topic: "removable media control", prompt: "How mature is the removable media policy, including authorisation and encryption?" },
  "12.4": { slug: "asset-inventory", category: "technical_core", topic: "asset inventory", prompt: "How mature is the asset inventory, including completeness, ownership, and review?" },
  "12.5": { slug: "asset-return", category: "governance_physical", topic: "asset return on termination", prompt: "How mature are procedures for deposit, return, or deletion of assets on termination of employment?" },
  "13.1": { slug: "supporting-utilities", category: "governance_physical", topic: "supporting utility protection", prompt: "How mature is protection of supporting utilities (power, cooling, connectivity) against failure?" },
  "13.2": { slug: "physical-threats", category: "governance_physical", topic: "physical and environmental protection", prompt: "How mature is protection against physical and environmental threats (fire, flood, physical damage)?" },
  "13.3": { slug: "perimeter-access", category: "governance_physical", topic: "perimeter and physical access control", prompt: "How mature are perimeter and physical access controls, including entry logging and visitor supervision?" },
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

function shortenEvidence(text, maxLen) {
  const clean = normalizeSpace(text);
  if (clean.length <= maxLen) {
    return clean;
  }
  const cut = clean.slice(0, maxLen);
  const lastSpace = cut.lastIndexOf(" ");
  return (lastSpace > maxLen * 0.6 ? cut.slice(0, lastSpace) : cut).replace(/[;,.:\s]+$/, "") + ".";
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

      // Collect unique ENISA evidence across the section's requirements, in order.
      const seen = new Set();
      const collected = [];
      for (const req of deref) {
        for (const item of req.evidence || []) {
          const clean = normalizeSpace(item);
          if (!clean || seen.has(clean.toLowerCase())) {
            continue;
          }
          seen.add(clean.toLowerCase());
          collected.push(clean);
        }
      }
      // Sections 7.1 and 9.1 carry a single evidence block in the PDF; the
      // schema requires 2-5 items, so pad with an implementation-record
      // checklist item derived from the requirement to maintain and apply
      // the policy. All other sections use ENISA evidence verbatim (shortened).
      const evidence = collected.slice(0, 3).map((e) => shortenEvidence(e, 220));
      if (evidence.length < 2) {
        evidence.push("Review or approval records showing the policy is maintained and followed.");
      }
      const auditEvidence = evidence.slice(0, 5);

      const id = sectionId.replace(/\./g, "-") + "-" + meta.slug;
      const enisaRef = "Annex " + sectionId;
      const rubric = makeRubric(meta.topic);

      for (const text of [meta.prompt, rubric["0"], rubric["1"], rubric["2"], rubric["3"], rubric["4"], ...auditEvidence]) {
        checkNeutral(text, id);
      }

      return {
        id: id,
        enisaRef: enisaRef,
        controlCategory: meta.category,
        prompt: meta.prompt,
        rubric: rubric,
        auditEvidence: auditEvidence,
      };
    });
    return {
      id: "ch" + num + "-" + DOMAIN_SLUGS[num],
      chapter: num,
      title: DOMAIN_TITLES[num],
      weight: 1.0,
      questions: questions,
    };
  });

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

module.exports = { build, SECTIONS, DOMAIN_TITLES, makeRubric, BANNED_TERMS };
