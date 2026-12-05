#!/usr/bin/env node
// NIS-090: Role-based profiles + per-question tags (prototype spec sections 2-3).
// Vendor-neutral: labels and descriptions contain no vendor or product names
// (checked by author-assessment.js and scripts/lint.js against
// config/neutrality-terms.json).
// Every one of the 53 question IDs belongs to at least one team profile
// (100% coverage); cross-cutting controls intentionally overlap.
// Node only, zero dependencies.

"use strict";

const PROFILES = [
  {
    id: "technical-controls",
    label: "Technical Controls Only",
    description: "Convenience filter covering all technical questions for a technical discovery workshop.",
    audience: "Technical workshop and architecture reviewers",
    questionIds: [
      "3-2-monitoring-logging",
      "3-5-incident-response",
      "4-2-backup-redundancy",
      "5-1-supply-chain-policy",
      "5-2-supplier-registry",
      "6-1-secure-acquisition",
      "6-2-secure-development",
      "6-3-configuration-management",
      "6-4-change-maintenance",
      "6-5-security-testing",
      "6-6-patch-management",
      "6-7-network-security",
      "6-8-network-segmentation",
      "6-9-malware-protection",
      "6-10-vulnerability-disclosure",
      "9-1-cryptography-policy",
      "9-2-crypto-requirements",
      "9-3-crypto-review",
      "11-2-access-rights",
      "11-3-privileged-accounts",
      "11-4-admin-systems",
      "11-5-identification",
      "11-6-authentication",
      "11-7-mfa",
      "12-3-removable-media",
      "12-4-asset-inventory",
    ],
  },
  {
    id: "app-devsecops",
    label: "Application & DevSecOps Teams",
    description: "Secure development, dependencies, pipelines and application secrets.",
    audience: "Application, product and DevSecOps teams",
    questionIds: [
      "5-1-supply-chain-policy",
      "6-1-secure-acquisition",
      "6-2-secure-development",
      "6-4-change-maintenance",
      "6-5-security-testing",
      "6-6-patch-management",
      "6-10-vulnerability-disclosure",
      "9-2-crypto-requirements",
      "11-6-authentication",
      "11-7-mfa",
    ],
  },
  {
    id: "platform-ops",
    label: "Linux, Cloud & Container Platform Teams",
    description: "Operating systems, clusters, baselines, patching and platform inventory.",
    audience: "Platform, SRE and infrastructure operations",
    questionIds: [
      "2-2-compliance-monitoring",
      "3-2-monitoring-logging",
      "3-5-incident-response",
      "4-2-backup-redundancy",
      "5-1-supply-chain-policy",
      "6-3-configuration-management",
      "6-4-change-maintenance",
      "6-6-patch-management",
      "6-8-network-segmentation",
      "6-9-malware-protection",
      "6-10-vulnerability-disclosure",
      "9-2-crypto-requirements",
      "11-3-privileged-accounts",
      "11-4-admin-systems",
      "12-3-removable-media",
      "12-4-asset-inventory",
    ],
  },
  {
    id: "network-infra",
    label: "Network & Perimeter Security Teams",
    description: "Filtering, segmentation, bastions, logging and appliance patching.",
    audience: "Network, firewall and OT network operations",
    questionIds: [
      "3-2-monitoring-logging",
      "4-2-backup-redundancy",
      "6-3-configuration-management",
      "6-4-change-maintenance",
      "6-6-patch-management",
      "6-7-network-security",
      "6-8-network-segmentation",
      "11-4-admin-systems",
      "12-4-asset-inventory",
    ],
  },
  {
    id: "iam-security",
    label: "Identity & Access Management (IAM) Teams",
    description: "Access lifecycle, privileged accounts, identities and revocation.",
    audience: "IAM, directory and privileged access teams",
    questionIds: [
      "10-3-termination-procedures",
      "11-1-access-policy",
      "11-2-access-rights",
      "11-3-privileged-accounts",
      "11-4-admin-systems",
      "11-5-identification",
      "11-6-authentication",
      "11-7-mfa",
      "12-5-asset-return",
    ],
  },
  {
    id: "secops-csirt",
    label: "Security Operations (SOC / CSIRT)",
    description: "Logging, triage, response playbooks, testing and vulnerability intake.",
    audience: "SOC, incident response and vulnerability operations",
    questionIds: [
      "2-2-compliance-monitoring",
      "3-1-incident-policy",
      "3-2-monitoring-logging",
      "3-3-event-reporting",
      "3-4-event-classification",
      "3-5-incident-response",
      "3-6-post-incident-review",
      "6-5-security-testing",
      "6-9-malware-protection",
      "6-10-vulnerability-disclosure",
      "7-2-effectiveness-measurement",
    ],
  },
  {
    id: "grc-hr-facilities",
    label: "CISO, GRC, Procurement, HR & Facilities",
    description: "Policies, risk, continuity, suppliers, awareness, HR and physical security.",
    audience: "CISO, GRC, legal, HR and facilities",
    questionIds: [
      "1-1-policy-security",
      "1-2-roles-responsibilities",
      "2-1-risk-framework",
      "2-2-compliance-monitoring",
      "2-3-independent-review",
      "3-1-incident-policy",
      "3-3-event-reporting",
      "3-4-event-classification",
      "3-6-post-incident-review",
      "4-1-continuity-recovery-plan",
      "4-3-crisis-management",
      "5-1-supply-chain-policy",
      "5-2-supplier-registry",
      "6-1-secure-acquisition",
      "7-1-effectiveness-policy",
      "7-2-effectiveness-measurement",
      "7-3-effectiveness-review",
      "8-1-awareness-hygiene",
      "8-2-security-training",
      "9-1-cryptography-policy",
      "9-3-crypto-review",
      "10-1-hr-security",
      "10-2-background-verification",
      "10-3-termination-procedures",
      "10-4-disciplinary-process",
      "11-1-access-policy",
      "12-1-asset-classification",
      "12-2-asset-handling",
      "12-5-asset-return",
      "13-1-supporting-utilities",
      "13-2-physical-threats",
      "13-3-perimeter-access",
    ],
  },
];

function tagsForQuestion(questionId) {
  const out = [];
  for (const p of PROFILES) {
    if (p.questionIds.indexOf(questionId) !== -1) {
      out.push(p.id);
    }
  }
  return out;
}

function allQuestionIds() {
  const seen = [];
  const has = new Set();
  for (const p of PROFILES) {
    for (const q of p.questionIds) {
      if (!has.has(q)) {
        has.add(q);
        seen.push(q);
      }
    }
  }
  return seen;
}

if (require.main === module) {
  const ids = allQuestionIds();
  console.log("profiles: profiles=" + PROFILES.length + " union=" + ids.length);
  for (const p of PROFILES) {
    console.log("  " + p.id + ": " + p.questionIds.length);
  }
}

module.exports = { PROFILES, tagsForQuestion, allQuestionIds };
