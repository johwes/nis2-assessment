#!/usr/bin/env node
// NIS-092a: Reality Check litmus checks for the 4 pilot questions.
// Verbatim from docs/scoring-helper-checks-catalog.md (reviewed draft).
// Vendor-neutral, plain text, no product or vendor names.
// Each entry: baseline[3] (Level 3) + optimised[1] (Level 4).
// Node only, zero dependencies.

"use strict";

const SELF_CHECKS = {
  "5-1-supply-chain-policy": {
    baseline: [
      "Do your critical commercial supplier contracts include security requirements and fast incident-notification SLAs aligned with your 24h/72h NIS2 clock?",
      "For every critical open-source or community-supported stack (OS, container platform, libraries), can you show either a commercial support/stewardship contract or a management-signed risk assessment accepting the lack of a vendor SLA?",
      "Do you actively monitor upstream security advisories and end-of-life dates for both commercial suppliers and critical open-source components?",
    ],
    optimised: [
      "Do you continuously verify build-time SBOMs and cryptographic provenance across critical dependencies, backed by a tested exit/migration plan if a supplier or upstream community stalls?",
    ],
  },
  "4-2-backup-redundancy": {
    baseline: [
      "Are backups of critical data, configurations, and infrastructure-as-code stored off-site AND isolated/immutable so compromised production admin credentials cannot encrypt or delete them (both must hold — otherwise No)?",
      "Have you actually restored a critical system from backup in the last 6–12 months and recorded the verified recovery time against your RTO/RPO?",
      "Do critical services have documented redundancy (and supplier restore-test SLAs where hosted externally)?",
    ],
    optimised: [
      "Do automated, immutable, geo-redundant backups undergo scheduled automated restore verification covering infrastructure-as-code and container workloads?",
    ],
  },
  "6-6-patch-management": {
    baseline: [
      "Can you list every host, container image, or appliance affected by a newly disclosed critical CVE within hours (not days of manual spreadsheets) using your asset/software inventory?",
      "Do you enforce risk-based patch SLAs (with pre-rollout testing and deployment logs) across OS fleets, containers, appliances, and open-source libraries—not just office laptops?",
      "Are end-of-life/unsupported OS versions and software tracked and removed on a risk-based schedule (or isolated with documented compensating controls)?",
    ],
    optimised: [
      "Does automated, risk-prioritised patching (including rolling/live updates and backported library fixes) meet strict CVE SLAs with real-time compliance telemetry and verified rollback?",
    ],
  },
  "11-3-privileged-accounts": {
    baseline: [
      "Are privileged accounts (root, sudo, domain/cloud/Kubernetes admin) strictly separated from daily user accounts and restricted to authorised staff?",
      "Are shared root passwords and unmanaged static SSH authorized_keys files eliminated (or vaulted with rotation and periodic review)?",
      "Can you audit who executed privileged commands (e.g. sudo or cluster-admin actions) on a production system last week?",
    ],
    optimised: [
      "Do all privileged sessions use just-in-time elevation, short-lived SSH certificates/ephemeral vaulted credentials, session recording, and automated discovery/quarantine of unauthorised SSH keys?",
    ],
  },
};

if (require.main === module) {
  const ids = Object.keys(SELF_CHECKS);
  const total = ids.reduce(
    (n, id) => n + SELF_CHECKS[id].baseline.length + SELF_CHECKS[id].optimised.length,
    0
  );
  console.log("self-checks: questions=" + ids.length + " checks=" + total);
}

module.exports = { SELF_CHECKS };
