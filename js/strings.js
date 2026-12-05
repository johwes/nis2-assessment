/* strings.js: shared UI/report strings (NIS-009, SPEC 7b + NFR-8). */
/* Classic script (SPEC 2.5): exposes window.NIS2.strings, no fetch, no ES modules. */
(function (root) {
  "use strict";

  var NIS2 = root.NIS2 || (root.NIS2 = {});

  var CC_BY_URL = "https://creativecommons.org/licenses/by/4.0/";

  // Required attribution (SPEC 7b). Keep verbatim; also mirrored in
  // README.md and data/LICENSE-CONTENT.md. Render with textContent only (NFR-6).
  var ENISA_ATTRIBUTION =
    "Requirement, guidance and evidence text is adapted from ENISA, " +
    "Technical Implementation Guidance on Commission Implementing Regulation " +
    "(EU) 2024/2690, version 1.0, June 2025 \u00A9 European Union Agency for " +
    "Cybersecurity (ENISA), 2025, licensed under CC BY 4.0 " +
    "(https://creativecommons.org/licenses/by/4.0/). " +
    "Text has been shortened and reformatted. ENISA does not endorse this tool.";

  var ENISA_ATTRIBUTION_SHORT =
    "Source: ENISA Technical Implementation Guidance v1.0 (June 2025), " +
    "CC BY 4.0. Adapted; ENISA does not endorse this tool.";

  var DISCLAIMER =
    "Indicative self-assessment only \u2014 not legal, audit, or compliance advice. " +
    "This tool may contain errors, omissions, or bugs and does not capture the full scope of national NIS2 transposition laws; a high score does not mean your organisation is NIS2 compliant. " +
    "Under NIS2 (Directive (EU) 2022/2555, Art. 34), administrative fines can reach up to \u20AC10,000,000 or 2% of total worldwide annual turnover for essential entities (and up to \u20AC7,000,000 or 1.4% for important entities), whichever is higher, alongside management-body accountability (Art. 20). " +
    "National law and the competent national authority take precedence \u2014 consult qualified legal and compliance counsel.";

  // Applicability statement (SPEC 1.3a, NIS-062). Keep verbatim; also mirrored
  // in index.html (#applicability fallback) and in every exported report.
  // Render with textContent only (NFR-6).
  var APPLICABILITY_STATEMENT =
    "Applicability: this survey follows the ENISA Technical Implementation Guidance v1.0 " +
    "(June 2025) for Commission Implementing Regulation (EU) 2024/2690. " +
    "That Regulation legally applies to eight entity types \u2014 DNS service providers, " +
    "TLD name registries, cloud computing services, data centre services, " +
    "content delivery networks, managed service and managed security service providers, " +
    "online marketplaces, search engines and social networking platforms, " +
    "and trust service providers. For all other organisations the guidance is " +
    "voluntary good practice, not a legal requirement. " +
    "This tool gives an indicative self-assessment only; " +
    "national law and the competent national authority take precedence.";

  // Independence and trademark notice (SPEC 1.3b, NIS-001b). Keep verbatim;
  // also mirrored in README.md and index.html. Render with textContent only (NFR-6).
  var INDEPENDENCE_NOTICE =
    "This is an independent, community tool. " +
    "It is not an official Red Hat product and is not endorsed by Red Hat or ENISA. " +
    "Product names are trademarks of their respective owners.";

  function evidenceSourceLabel(enisaRef) {
    var ref = enisaRef ? String(enisaRef) : "";
    if (ref) {
      return (
        "Source: ENISA Technical Implementation Guidance v1.0 (June 2025), " +
        "section " + ref + ", CC BY 4.0. Adapted; ENISA does not endorse this tool."
      );
    }
    return ENISA_ATTRIBUTION_SHORT;
  }

  function reportAttribution() {
    return ENISA_ATTRIBUTION + "\n\n" + APPLICABILITY_STATEMENT + "\n\n" + DISCLAIMER + "\n\n" + INDEPENDENCE_NOTICE;
  }

  NIS2.strings = {
    CC_BY_URL: CC_BY_URL,
    ENISA_SOURCE_TITLE:
      "ENISA, Technical Implementation Guidance on Commission Implementing Regulation (EU) 2024/2690",
    ENISA_SOURCE_VERSION: "1.0",
    ENISA_SOURCE_DATE: "June 2025",
    ENISA_LICENCE_NAME: "CC BY 4.0",
    ENISA_LICENCE_URL: CC_BY_URL,
    ENISA_ATTRIBUTION: ENISA_ATTRIBUTION,
    ENISA_ATTRIBUTION_SHORT: ENISA_ATTRIBUTION_SHORT,
    DISCLAIMER: DISCLAIMER,
    APPLICABILITY_STATEMENT: APPLICABILITY_STATEMENT,
    INDEPENDENCE_NOTICE: INDEPENDENCE_NOTICE,
    CONTENT_LICENCE_NOTE:
      "ENISA-derived content: CC BY 4.0, see data/LICENSE-CONTENT.md. Code: Apache-2.0.",
    evidenceSourceLabel: evidenceSourceLabel,
    reportAttribution: reportAttribution
  };
})(typeof window !== "undefined" ? window : globalThis);

if (typeof module !== "undefined") {
  module.exports = (typeof window !== "undefined" ? window : globalThis).NIS2;
}
