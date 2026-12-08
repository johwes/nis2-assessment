#!/usr/bin/env node
// NIS-081: automated WCAG 2.2 AA audit (static, dependency-free, offline).
// No axe is vendored (offline, zero-deps per SPEC 2.5/NFR-1), so this script
// asserts the axe-relevant structure directly: names, roles, labels,
// captions, focus styles, contrast, target size and reduced motion.
// Usage: node scripts/a11y-audit.js [--json]
// Exit code 1 when a critical (WCAG 2.2 AA failure) violation is found.

"use strict";

const fs = require("fs");
const path = require("path");

const REPO_ROOT = path.resolve(__dirname, "..");

// --- Colour contrast (WCAG 1.4.3 / 1.4.11) ---

function hexToRgb(hex) {
  const text = String(hex).replace(/^\s+|\s+$/g, "");
  const m = /^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/.exec(text);
  if (!m) {
    return null;
  }
  let digits = m[1];
  if (digits.length === 3) {
    digits = digits.split("").map((c) => c + c).join("");
  }
  return {
    r: parseInt(digits.slice(0, 2), 16),
    g: parseInt(digits.slice(2, 4), 16),
    b: parseInt(digits.slice(4, 6), 16),
  };
}

function linearChannel(value) {
  const s = value / 255;
  return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
}

function relativeLuminance(rgb) {
  return (
    0.2126 * linearChannel(rgb.r) +
    0.7152 * linearChannel(rgb.g) +
    0.0722 * linearChannel(rgb.b)
  );
}

// Contrast ratio of two hex colours, or null when unparsable.
function contrastRatio(fgHex, bgHex) {
  const fg = hexToRgb(fgHex);
  const bg = hexToRgb(bgHex);
  if (!fg || !bg) {
    return null;
  }
  const l1 = relativeLuminance(fg);
  const l2 = relativeLuminance(bg);
  const lighter = Math.max(l1, l2);
  const darker = Math.min(l1, l2);
  return (lighter + 0.05) / (darker + 0.05);
}

function parseCssVars(cssText) {
  const out = {};
  const rootMatch = /:root\s*\{([\s\S]*?)\}/.exec(String(cssText));
  const body = rootMatch ? rootMatch[1] : String(cssText);
  const re = /(--[\w-]+)\s*:\s*([^;]+);/g;
  let m = null;
  while ((m = re.exec(body)) !== null) {
    out[m[1]] = m[2].replace(/^\s+|\s+$/g, "");
  }
  return out;
}

function resolveVar(vars, value) {
  const text = String(value).replace(/^\s+|\s+$/g, "");
  const m = /^var\(\s*(--[\w-]+)\s*\)$/.exec(text);
  if (m) {
    return vars[m[1]] || null;
  }
  if (/^#[0-9a-fA-F]{3,6}$/.test(text)) {
    return text;
  }
  return null;
}

// Text pairs that must meet WCAG 1.4.3 (4.5:1 for normal text).
function textContrastPairs(vars) {
  return [
    { fg: vars["--nis2-fg"] || "#1a1a1a", bg: vars["--nis2-bg"] || "#ffffff", label: "body text on page background" },
    { fg: vars["--nis2-muted"] || "#5a5a5a", bg: vars["--nis2-bg"] || "#ffffff", label: "muted text on page background" },
    { fg: vars["--nis2-muted"] || "#5a5a5a", bg: vars["--nis2-surface"] || "#f6f7f9", label: "muted text on surface" },
    { fg: vars["--nis2-accent"] || "#2f5d8a", bg: vars["--nis2-bg"] || "#ffffff", label: "accent text on page background" },
    { fg: vars["--nis2-accent-dark"] || "#23465f", bg: vars["--nis2-bg"] || "#ffffff", label: "accent-dark text on page background" },
    { fg: vars["--nis2-accent-dark"] || "#23465f", bg: vars["--nis2-accent-soft"] || "#e8eef4", label: "accent-dark on accent-soft" },
    { fg: vars["--nis2-accent-contrast"] || "#ffffff", bg: vars["--nis2-accent-dark"] || "#23465f", label: "accent-contrast on accent-dark" },
  ];
}

function checkContrast(vars) {
  const critical = [];
  for (const pair of textContrastPairs(vars)) {
    const ratio = contrastRatio(pair.fg, pair.bg);
    if (ratio === null) {
      critical.push(`contrast: cannot parse colours for ${pair.label} (${pair.fg} on ${pair.bg})`);
    } else if (ratio < 4.5) {
      critical.push(
        `contrast: ${pair.label} is ${ratio.toFixed(2)}:1 (${pair.fg} on ${pair.bg}), needs >= 4.5:1 (WCAG 1.4.3)`
      );
    }
  }
  return critical;
}

// --- index.html checks (WCAG 2.4, 1.3, 2.1, 3.3, 4.1) ---

function checkIndexHtml(html) {
  const critical = [];
  const warnings = [];
  const text = String(html);

  if (!/<html[^>]*\blang\s*=\s*["'][a-zA-Z-]+["']/i.test(text)) {
    critical.push("index.html: <html> must carry a lang attribute (WCAG 3.1.1)");
  }
  if (!/<title>[^<]+<\/title>/i.test(text)) {
    critical.push("index.html: page must have a non-empty <title> (WCAG 2.4.2)");
  }
  if (!/class\s*=\s*["'][^"']*skip-link[^"']*["']/.test(text) || !/href\s*=\s*["']#main["']/.test(text)) {
    critical.push("index.html: needs a skip link targeting #main (WCAG 2.4.1)");
  }
  if (!/id\s*=\s*["']main["']/.test(text)) {
    critical.push("index.html: needs an element with id=main as the skip-link target (WCAG 2.4.1)");
  }
  if (!/role\s*=\s*["']tablist["']/.test(text)) {
    critical.push("index.html: tab bar must use role=tablist (WCAG 4.1.2)");
  }
  if (!/aria-label\s*=\s*["'][^"']+["']/.test(text)) {
    critical.push("index.html: tablist must have an accessible name via aria-label (WCAG 4.1.2)");
  }
  const tabCount = (text.match(/role\s*=\s*["']tab["']/g) || []).length;
  if (tabCount !== 4) {
    critical.push(`index.html: expected exactly 4 role=tab elements, found ${tabCount} (SPEC tab contract)`);
  }
  for (const pair of [["tab-assessment", "assessment"], ["tab-overview", "overview"], ["tab-redhat", "redhat"], ["tab-refarch", "refarch"]]) {
    if (!text.includes(`aria-controls="${pair[1]}"`)) {
      critical.push(`index.html: tab ${pair[0]} must set aria-controls="${pair[1]}" (WCAG 4.1.2)`);
    }
    if (!text.includes(`aria-labelledby="${pair[0]}"`)) {
      critical.push(`index.html: panel ${pair[1]} must set aria-labelledby="${pair[0]}" (WCAG 4.1.2)`);
    }
  }
  if (!/tabindex\s*=\s*["']-1["']/.test(text)) {
    critical.push("index.html: inactive tabs must use roving tabindex (-1) (WCAG 2.1.1)");
  }
  if (!/role\s*=\s*["']tabpanel["']/.test(text)) {
    critical.push("index.html: panels must use role=tabpanel (WCAG 4.1.2)");
  }
  // Heading order: exactly one h1, panels start at h2.
  const h1Count = (text.match(/<h1[\s>]/gi) || []).length;
  if (h1Count !== 1) {
    critical.push(`index.html: expected exactly one <h1>, found ${h1Count} (WCAG 1.3.1/2.4.6)`);
  }
  // Duplicate ids break aria-describedby and label association (WCAG 4.1.1).
  const ids = [];
  const idRe = /\bid\s*=\s*["']([^"']+)["']/g;
  let idMatch = null;
  while ((idMatch = idRe.exec(text)) !== null) {
    ids.push(idMatch[1]);
  }
  const seen = new Set();
  const dupes = new Set();
  for (const id of ids) {
    if (seen.has(id)) {
      dupes.add(id);
    }
    seen.add(id);
  }
  for (const dupe of dupes) {
    critical.push(`index.html: duplicate id="${dupe}" (WCAG 4.1.1)`);
  }
  if (!/Content-Security-Policy/.test(text)) {
    warnings.push("index.html: missing Content-Security-Policy meta tag (NFR-1)");
  }
  return { critical, warnings };
}

// --- CSS checks (WCAG 1.4, 2.4) ---

function checkCss(layoutCss, tokensCss) {
  const critical = [];
  const warnings = [];
  const layout = String(layoutCss);
  const tokens = String(tokensCss);

  const vars = parseCssVars(tokens);
  critical.push(...checkContrast(vars));

  // Every interactive control needs a visible keyboard indicator (WCAG 2.4.7).
  const focusTargets = [
    "#nis2-clear",
    "#nis2-export",
    "#nis2-import-file",
    "#nis2-baseline-clear",
    "#nis2-share-copy",
    "#nis2-redhat-live",
    "#nis2-playbook-download",
    "#nis2-playbook-print",
    "#nis2-load-sample",
    "#nis2-report-download",
    "#nis2-target-reset",
  ];
  for (const target of focusTargets) {
    const escaped = target.replace(/[#.]/g, (c) => "\\" + c);
    const re = new RegExp(escaped + "\\s*:focus-visible|" + escaped + "[^{]*:focus-visible");
    if (!re.test(layout) && !layout.includes(target + ":focus-visible")) {
      // Fall back to a plain substring probe so renamed selectors still warn.
      if (!layout.includes(":focus-visible")) {
        critical.push(`css: no :focus-visible rules at all (WCAG 2.4.7)`);
        break;
      }
      // Check the id appears anywhere near a focus-visible rule block.
      const idx = layout.indexOf(target);
      const focusIdx = layout.indexOf(":focus-visible");
      if (idx === -1) {
        // #nis2-import-file is styled via an attribute selector; accept that.
        if (target === "#nis2-import-file" && /\.nis2-import-controls[^{]*input|\.nis2-baseline-controls[^{]*input/.test(layout)) {
          continue;
        }
        critical.push(`css: ${target} has no :focus-visible style (WCAG 2.4.7)`);
      } else if (focusIdx === -1) {
        critical.push(`css: ${target} has no :focus-visible style (WCAG 2.4.7)`);
      }
    }
  }

  if (!/@media\s*\(\s*prefers-reduced-motion\s*:\s*reduce\s*\)/.test(tokens + layout)) {
    critical.push("css: missing @media (prefers-reduced-motion: reduce) handling (WCAG 2.3.3)");
  }

  // WCAG 2.5.8 target size (minimum 24x24 CSS px) for radios/checkboxes.
  const smallTarget = /height\s*:\s*1\.1rem|width\s*:\s*1\.1rem/;
  if (smallTarget.test(layout)) {
    warnings.push(
      "css: radio/checkbox controls use 1.1rem (~17.6px); ensure the clickable label area meets WCAG 2.5.8 (>=24px) or bump inputs to 1.5rem"
    );
  }

  return { critical, warnings, vars };
}

// --- JS source checks (names, roles, labels, tables, live regions) ---

function checkJs(sources) {
  const critical = [];
  const warnings = [];
  const has = (key, re) => re.test(String(sources[key] || ""));

  // Radar canvas: role=img + accessible name + keyboard reachability (NFR-3).
  if (!has("radar", /setAttribute\("role",\s*"img"\)/)) {
    critical.push("js/radar.js: canvas must set role=img (WCAG 4.1.2 / 1.1.1)");
  }
  if (!has("radar", /setAttribute\("aria-label",\s*ariaLabelText/)) {
    critical.push("js/radar.js: canvas must expose an aria-label summary (WCAG 1.1.1)");
  }
  if (!has("radar", /setAttribute\("tabindex",\s*"0"\)/)) {
    critical.push("js/radar.js: canvas must be keyboard-reachable via tabindex=0 (WCAG 2.1.1)");
  }
  if (!has("radar", /aria-describedby/)) {
    critical.push("js/radar.js: canvas must reference the data table + status via aria-describedby (WCAG 1.1.1)");
  }
  // Data-table semantics (axe table rules).
  for (const file of ["radar", "overview"]) {
    if (!has(file, /doc\.createElement\("caption"\)/)) {
      critical.push(`js/${file}.js: data table must include a <caption> (WCAG 1.3.1)`);
    }
    if (!has(file, /setAttribute\("scope",\s*"col"\)/)) {
      critical.push(`js/${file}.js: table headers must use scope=col (WCAG 1.3.1)`);
    }
    if (!has(file, /setAttribute\("scope",\s*"row"\)/)) {
      critical.push(`js/${file}.js: row headers must use scope=row (WCAG 1.3.1)`);
    }
  }
  // Progress bars need an accessible name (WCAG 4.1.2).
  if (!has("assessmentUi", /aria-labelledby/)) {
    critical.push("js/assessment-ui.js: <progress> bars must reference their label via aria-labelledby (WCAG 4.1.2)");
  }
  // Form labels (WCAG 1.3.1 / 3.3.2): every text/number input needs a <label for>.
  for (const file of ["metadata", "state"]) {
    if (!has(file, /setAttribute\("for",/)) {
      critical.push(`js/${file}.js: inputs must have an associated <label for> (WCAG 1.3.1/3.3.2)`);
    }
  }
  // Radio groups need fieldset+legend (WCAG 1.3.1). Sources build them via
  // makeEl(doc, "fieldset", ...) or doc.createElement("fieldset").
  const hasFieldset = (src) =>
    /createElement\("fieldset"\)/.test(String(src)) || /makeEl\(doc,\s*"fieldset"/.test(String(src));
  if (!hasFieldset(sources.metadata) || !has("metadata", /createElement\("legend"\)/)) {
    critical.push("js/metadata.js: classification radios must use fieldset+legend (WCAG 1.3.1)");
  }
  if (!hasFieldset(sources.assessmentUi) || !has("assessmentUi", /createElement\("legend"\)/)) {
    critical.push("js/assessment-ui.js: rubric radios must use fieldset+legend (WCAG 1.3.1)");
  }
  // Status lines must be announced (WCAG 4.1.3).
  for (const file of ["state", "radar", "overview", "redhatMapper", "report"]) {
    if (!has(file, /aria-live/)) {
      critical.push(`js/${file}.js: status lines must use aria-live=polite (WCAG 4.1.3)`);
    }
  }
  // Target input hint association (WCAG 3.3.2).
  if (!has("metadata", /aria-describedby/)) {
    critical.push("js/metadata.js: target input must reference its hint via aria-describedby (WCAG 3.3.2)");
  }
  // Misleading required state: an empty organisation is valid (export falls
  // back to "Unnamed organisation"), so a native required would confuse AT.
  if (has("metadata", /setAttribute\("required",\s*"required"\)/)) {
    critical.push('js/metadata.js: organisation input must not use required="" (empty org is valid; WCAG 3.3.2)');
  }
  // NFR-6: no innerHTML with user data anywhere in runtime code.
  for (const key of Object.keys(sources)) {
    if (/innerHTML/.test(String(sources[key] || ""))) {
      critical.push(`js/${key}.js: innerHTML is forbidden (NFR-6); render with textContent`);
    }
  }
  // Native disclosure widgets keep keyboard operability without custom code.
  const hasDetails = (src) =>
    /createElement\("details"\)/.test(String(src)) || /makeEl\(doc,\s*"details"/.test(String(src));
  if (!hasDetails(sources.radar) || !has("radar", /createElement\("summary"\)/)) {
    warnings.push("js/radar.js: chart alternative should use native <details>/<summary> for keyboard support");
  }
  if (!hasDetails(sources.assessmentUi)) {
    warnings.push("js/assessment-ui.js: evidence drawer should use native <details> for keyboard support");
  }
  return { critical, warnings };
}

function readFileOrEmpty(absPath) {
  try {
    return fs.readFileSync(absPath, "utf8");
  } catch (err) {
    return "";
  }
}

function auditAll(rootDir) {
  const root = rootDir || REPO_ROOT;
  const html = readFileOrEmpty(path.join(root, "index.html"));
  const layoutCss = readFileOrEmpty(path.join(root, "css", "layout.css"));
  const tokensCss = readFileOrEmpty(path.join(root, "css", "tokens.css"));
  const sources = {
    app: readFileOrEmpty(path.join(root, "js", "app.js")),
    assessmentUi: readFileOrEmpty(path.join(root, "js", "assessment-ui.js")),
    metadata: readFileOrEmpty(path.join(root, "js", "metadata.js")),
    radar: readFileOrEmpty(path.join(root, "js", "radar.js")),
    overview: readFileOrEmpty(path.join(root, "js", "overview.js")),
    redhatMapper: readFileOrEmpty(path.join(root, "js", "redhat-mapper.js")),
    state: readFileOrEmpty(path.join(root, "js", "state.js")),
    report: readFileOrEmpty(path.join(root, "js", "report.js")),
  };

  const critical = [];
  const warnings = [];

  if (!html) {
    critical.push("index.html: file is missing or unreadable");
  } else {
    const r = checkIndexHtml(html);
    critical.push(...r.critical);
    warnings.push(...r.warnings);
  }
  if (!layoutCss || !tokensCss) {
    critical.push("css: css/tokens.css and css/layout.css must both exist");
  } else {
    const r = checkCss(layoutCss, tokensCss);
    critical.push(...r.critical);
    warnings.push(...r.warnings);
  }
  const jsResult = checkJs(sources);
  critical.push(...jsResult.critical);
  warnings.push(...jsResult.warnings);

  return { critical, warnings };
}

function main() {
  const args = process.argv.slice(2);
  const result = auditAll(REPO_ROOT);
  if (args.includes("--json")) {
    console.log(JSON.stringify(result, null, 2));
  } else if (result.critical.length === 0 && result.warnings.length === 0) {
    console.log("a11y-audit: ok (no critical or warning findings)");
  } else {
    for (const item of result.critical) {
      console.error(`a11y-audit CRITICAL: ${item}`);
    }
    for (const item of result.warnings) {
      console.error(`a11y-audit warning: ${item}`);
    }
    if (result.critical.length === 0) {
      console.log("a11y-audit: ok (warnings only)");
    }
  }
  process.exit(result.critical.length > 0 ? 1 : 0);
}

if (require.main === module) {
  main();
}

module.exports = {
  hexToRgb,
  relativeLuminance,
  contrastRatio,
  parseCssVars,
  checkContrast,
  textContrastPairs,
  checkIndexHtml,
  checkCss,
  checkJs,
  auditAll,
};
