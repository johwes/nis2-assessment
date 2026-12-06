#!/usr/bin/env node
// Runtime-hygiene lint (NIS-002, extended in NIS-004).
// Schema validation lives in scripts/schema-validate.js (`npm run validate`)
// and the generated-files sync check in scripts/check-generated-sync.js
// (`npm run check:sync`). CI (.github/workflows/ci.yml) runs
// lint + validate + build:data + sync check + tests.
// Neutrality lint (NIS-011) is implemented below: the vendor-neutral
// assessment bank must not contain the configurable vendor/product terms in
// config/neutrality-terms.json.
// Branding/assets lint (NIS-001b) is implemented below.
//
// This script guards the SPEC 2.5 basics:
// - no fetch() for data in index.html / js/
// - no ES modules (<script type="module">, import/export syntax)
// - no runtime CDN references (remote src/href in index.html)
// - no Red Hat logos or brand assets anywhere in the repo (SPEC 1.3b, NIS-001b)
// - NIS-071 (NFR-1): strict CSP + no runtime network calls (XHR/WebSocket/
//   EventSource/sendBeacon/importScripts, remote url(), inline code)

"use strict";

const fs = require("fs");
const path = require("path");

const REPO_ROOT = path.resolve(__dirname, "..");

function readFiles() {
  const files = [];
  files.push(path.join(REPO_ROOT, "index.html"));
  for (const dir of ["js", "css"]) {
    const full = path.join(REPO_ROOT, dir);
    if (!fs.existsSync(full)) {
      continue;
    }
    for (const entry of fs.readdirSync(full)) {
      if (entry.endsWith(".js") || entry.endsWith(".css")) {
        files.push(path.join(full, entry));
      }
    }
  }
  return files.filter((f) => fs.existsSync(f));
}

function lintContent(rel, content) {
  const errors = [];
  if (content.includes('type="module"') || content.includes("type='module'")) {
    errors.push(`${rel}: ES modules are forbidden (SPEC 2.5); use classic <script> tags`);
  }
  if (/(?:^|[^a-zA-Z])fetch\s*\(/.test(content)) {
    errors.push(`${rel}: fetch() is forbidden for data (SPEC 2.5); load data via generated <script> files`);
  }
  // NIS-071 (NFR-1): no runtime network APIs other than same-origin static
  // assets. FileReader/Blob/URL.createObjectURL (local file + download) are
  // allowed; everything that opens a network socket is forbidden.
  if (content.includes("XMLHttpRequest")) {
    errors.push(`${rel}: XMLHttpRequest is forbidden (NFR-1); no runtime network calls`);
  }
  if (/(?:^|[^a-zA-Z])WebSocket\s*\(/.test(content)) {
    errors.push(`${rel}: WebSocket is forbidden (NFR-1); no runtime network calls`);
  }
  if (/(?:^|[^a-zA-Z])EventSource\s*\(/.test(content)) {
    errors.push(`${rel}: EventSource is forbidden (NFR-1); no runtime network calls`);
  }
  if (content.includes("sendBeacon")) {
    errors.push(`${rel}: navigator.sendBeacon is forbidden (NFR-1); no runtime network calls`);
  }
  if (content.includes("importScripts(")) {
    errors.push(`${rel}: importScripts() is forbidden (NFR-1); load data via generated <script> files`);
  }
  // Remote scripts/stylesheets. Plain https:// mentions in comments are OK;
  // only actual remote references are flagged.
  if (/(src|href)\s*=\s*["']https?:\/\//.test(content)) {
    errors.push(`${rel}: remote src/href URL found; runtime must not use CDNs (NFR-1)`);
  }
  if (/(src|href)\s*=\s*["']\/\/[^"'\s]/.test(content)) {
    errors.push(`${rel}: protocol-relative src/href URL found; runtime must use relative paths (NFR-1)`);
  }
  if (/javascript\s*:/i.test(content)) {
    errors.push(`${rel}: javascript: URL found; inline script URLs violate the strict CSP (NFR-1)`);
  }
  if (/@import\s+["']https?:\/\//.test(content)) {
    errors.push(`${rel}: remote @import found; runtime must not use CDNs (NFR-1)`);
  }
  if (/url\s*\(\s*["']?https?:\/\//i.test(content)) {
    errors.push(`${rel}: remote url() found; runtime must not fetch remote assets (NFR-1)`);
  }
  if (/url\s*\(\s*["']?\/\/[^"'\s)]/i.test(content)) {
    errors.push(`${rel}: protocol-relative url() found; runtime must use relative paths (NFR-1)`);
  }
  if (/cdn\.jsdelivr\.net|unpkg\.com|fonts\.googleapis\.com|fonts\.gstatic\.com|ajax\.googleapis\.com/.test(content)) {
    errors.push(`${rel}: CDN host found; vendor dependencies instead (NFR-1)`);
  }
  // HTML-only: no inline scripts/styles/handlers (the strict CSP has no
  // 'unsafe-inline', so any inline code would be blocked at runtime).
  if (rel.endsWith(".html")) {
    if (/<script(?![^>]*\bsrc\s*=)[^>]*>/i.test(content)) {
      errors.push(`${rel}: inline <script> found; all scripts must load via src with the strict CSP (NFR-1)`);
    }
    if (/<style[\s>]/i.test(content)) {
      errors.push(`${rel}: inline <style> found; all styles must load via <link> with the strict CSP (NFR-1)`);
    }
    if (/\son[a-z]+\s*=/i.test(content)) {
      errors.push(`${rel}: inline event handler found; use addEventListener so the strict CSP holds (NFR-1)`);
    }
  }
  // ES module syntax in runtime js (allow CommonJS guard `module.exports`).
  if (rel.endsWith(".js")) {
    const withoutGuard = content
      .split("\n")
      .filter((line) => !line.includes("module.exports"))
      .join("\n");
    if (/^\s*import\s+[^=]/m.test(withoutGuard) || /^\s*export\s+(default|const|let|var|function|class|\{)/m.test(withoutGuard)) {
      errors.push(`${rel}: ES import/export syntax is forbidden (SPEC 2.5); use window.NIS2 namespace`);
    }
  }
  // NIS-082 (NFR-6): no HTML-string sinks with user data. All user-visible
  // text must go through textContent (static attributes via setAttribute).
  // These patterns are matched even inside comments so a reintroduction is
  // caught during review; runtime files must not mention them at all.
  if (/\binnerHTML\b/.test(content)) {
    errors.push(`${rel}: innerHTML is forbidden (NFR-6); render with textContent`);
  }
  if (/\bouterHTML\b/.test(content)) {
    errors.push(`${rel}: outerHTML is forbidden (NFR-6); render with textContent`);
  }
  if (/\binsertAdjacentHTML\b/.test(content)) {
    errors.push(`${rel}: insertAdjacentHTML is forbidden (NFR-6); use createElement + textContent`);
  }
  if (/\bdocument\s*\.\s*write(?:ln)?\s*\(/.test(content)) {
    errors.push(`${rel}: document.write is forbidden (NFR-6); use createElement + textContent`);
  }
  if (/(?:^|[^a-zA-Z0-9_$])eval\s*\(/.test(content)) {
    errors.push(`${rel}: eval is forbidden (NFR-6/CSP); no dynamic code`);
  }
  if (/\bnew\s+Function\s*\(/.test(content)) {
    errors.push(`${rel}: new Function is forbidden (NFR-6/CSP); no dynamic code`);
  }
  return errors;
}

// NIS-071: strict Content-Security-Policy (NFR-1, SPEC 2.5).
// The app must run from file://, GitHub Pages and any static server with no
// network calls other than same-origin static assets. The meta CSP therefore
// defaults to 'self', bans remote/object/frame/worker endpoints and allows
// data: only for images (Chart.js canvas exports).
const REQUIRED_CSP_DIRECTIVES = {
  "default-src": ["'self'"],
  "base-uri": ["'self'"],
  "connect-src": ["'self'"],
  "font-src": ["'self'"],
  "form-action": ["'self'"],
  "frame-src": ["'none'"],
  "img-src": ["'self'", "data:"],
  "object-src": ["'none'"],
  "script-src": ["'self'"],
  "style-src": ["'self'"],
  "worker-src": ["'none'"],
};

function parseCspMeta(html) {
  const match = String(html).match(
    /<meta[^>]*http-equiv\s*=\s*["']Content-Security-Policy["'][^>]*>/i
  );
  if (!match) {
    return { tag: null, content: null };
  }
  const tag = match[0];
  const contentMatch = tag.match(/\bcontent\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/i);
  const content = contentMatch ? contentMatch[1] || contentMatch[2] || contentMatch[3] : null;
  return { tag, content };
}

function parseCspDirectives(content) {
  const out = new Map();
  for (const part of String(content || "").split(";")) {
    const tokens = part.trim().split(/\s+/).filter(Boolean);
    if (tokens.length === 0) {
      continue;
    }
    out.set(tokens[0].toLowerCase(), tokens.slice(1));
  }
  return out;
}

function lintCsp(html, rel) {
  const label = rel || "index.html";
  const errors = [];
  const { content } = parseCspMeta(html);
  if (!content) {
    return [`${label}: missing Content-Security-Policy meta tag (SPEC 2.5, NFR-1)`];
  }
  const directives = parseCspDirectives(content);
  for (const [name, expected] of Object.entries(REQUIRED_CSP_DIRECTIVES)) {
    if (!directives.has(name)) {
      errors.push(`${label}: CSP must include "${name} ${expected.join(" ")}" (NFR-1)`);
      continue;
    }
    const actual = directives.get(name);
    for (const token of expected) {
      if (!actual.includes(token)) {
        errors.push(`${label}: CSP directive "${name}" must include ${token} (got "${actual.join(" ")}")`);
      }
    }
  }
  const raw = String(content);
  for (const banned of ["'unsafe-inline'", "'unsafe-eval'", "*", "http:", "https:", "ws:", "wss:", "blob:"]) {
    // data: is allowed only inside img-src (handled above).
    if (banned === "*" ? /(^|[\s;])\*(?=$|[\s;])/.test(raw) : raw.includes(banned)) {
      if (banned === "blob:" && /blob:/.test(raw)) {
        errors.push(`${label}: CSP must not allow ${banned} (NFR-1)`);
      } else if (banned !== "blob:") {
        // data: is checked separately so canvas-safe img data: does not trip.
        if (banned !== "data:") {
          errors.push(`${label}: CSP must not contain ${banned} (NFR-1)`);
        }
      }
    }
  }
  if (/data:/.test(raw)) {
    const img = (directives.get("img-src") || []).join(" ");
    const withoutImg = raw.replace(/img-src[^;]*/i, "");
    if (/data:/.test(withoutImg)) {
      errors.push(`${label}: CSP data: is allowed only in img-src (NFR-1)`);
    } else if (!/data:/.test(img)) {
      errors.push(`${label}: unexpected CSP data: handling (NFR-1)`);
    }
  }
  for (const [name, values] of directives) {
    for (const value of values) {
      if (/^https?:\/\//i.test(value) || /^\/\//.test(value)) {
        errors.push(`${label}: CSP directive "${name}" must not contain remote source ${value} (NFR-1)`);
      }
    }
  }
  return errors;
}

// NIS-001b: no Red Hat logos or brand assets (SPEC 1.3b). Product names in
// text (nominative use) are allowed; only image/font brand-asset files with
// Red Hat branding names are rejected. Text mentions of "Red Hat" in .md,
// .json or .js are never flagged here.
const BRAND_ASSET_EXTENSIONS = new Set([
  ".svg",
  ".png",
  ".jpg",
  ".jpeg",
  ".gif",
  ".ico",
  ".webp",
  ".bmp",
  ".avif",
  ".woff",
  ".woff2",
  ".ttf",
  ".otf",
  ".eot",
]);

// Basename patterns for Red Hat brand assets: official logo/file names,
// the Red Hat Display/Text webfonts, and the Red Hat / PatternFly design
// systems. Plain product-name mentions in code or docs do not match because
// an asset extension is also required (see isBrandAssetPath).
const BRAND_BASENAME_PATTERNS = [
  /red[ -_]?hat/i,
  /\brhds\b/i,
  /patternfly/i,
  /redhatdisplay/i,
  /redhattext/i,
  /red-hat-display/i,
  /red-hat-text/i,
];

function isBrandAssetPath(filePath) {
  const base = path.basename(String(filePath));
  const ext = path.extname(base).toLowerCase();
  if (!BRAND_ASSET_EXTENSIONS.has(ext)) {
    return false;
  }
  return BRAND_BASENAME_PATTERNS.some((re) => re.test(base));
}

function lintBrandAssets(rootDir) {
  const root = rootDir || REPO_ROOT;
  const errors = [];
  const skipDirs = new Set([".git", "node_modules", ".opencode"]);
  const stack = [root];
  while (stack.length > 0) {
    const dir = stack.pop();
    let entries;
    try {
      entries = fs.readdirSync(dir, { withFileTypes: true });
    } catch (err) {
      continue;
    }
    for (const entry of entries) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        if (skipDirs.has(entry.name)) {
          continue;
        }
        stack.push(full);
      } else if (entry.isFile() && isBrandAssetPath(full)) {
        const rel = path.relative(root, full);
        errors.push(
          `${rel}: Red Hat logo/brand asset found; repo must not contain Red Hat logos or brand assets (SPEC 1.3b)`
        );
      }
    }
  }
  return errors;
}

// NIS-011: neutrality lint. The vendor-neutral assessment bank
// (data/nis2-assessment.json) must not contain vendor or product terms.
// The term list is configurable in config/neutrality-terms.json so SAs can
// extend it without code changes. Scope is the assessment bank only:
// nominative product-name use in Tab 3, reports and the independence notice
// (SPEC 1.3b) is allowed and never flagged here.
const NEUTRALITY_TERMS_FILE = path.join(REPO_ROOT, "config", "neutrality-terms.json");
const NEUTRALITY_BANK_FILE = path.join(REPO_ROOT, "data", "nis2-assessment.json");

function escapeRegExp(text) {
  return String(text).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function loadNeutralityTerms(termsFile) {
  const file = termsFile || NEUTRALITY_TERMS_FILE;
  const data = JSON.parse(fs.readFileSync(file, "utf8"));
  const terms = Array.isArray(data) ? data : data.terms;
  if (!Array.isArray(terms) || terms.length === 0 || !terms.every((t) => typeof t === "string" && t.trim().length > 0)) {
    throw new Error(`neutrality terms file must hold a non-empty string array: ${file}`);
  }
  const seen = new Set();
  const unique = [];
  for (const term of terms) {
    const key = term.toLowerCase();
    if (!seen.has(key)) {
      seen.add(key);
      unique.push(term);
    }
  }
  return unique;
}

// Collect every user-visible string in the bank with its location, so a
// violation points at the exact domain/question/field to fix.
function collectBankStrings(bank) {
  const out = [];
  if (typeof bank.framework === "string") {
    out.push({ location: "framework", text: bank.framework });
  }
  for (const level of bank.maturityLevels || []) {
    if (typeof level.label === "string") {
      out.push({ location: `maturityLevels[${level.level}].label`, text: level.label });
    }
    if (typeof level.summary === "string") {
      out.push({ location: `maturityLevels[${level.level}].summary`, text: level.summary });
    }
  }
  for (const domain of bank.domains || []) {
    if (typeof domain.title === "string") {
      out.push({ location: `domain "${domain.id}".title`, text: domain.title });
    }
    for (const question of domain.questions || []) {
      const qid = question.id || "(missing id)";
      if (typeof question.prompt === "string") {
        out.push({ location: `question "${qid}".prompt`, text: question.prompt });
      }
      for (const [level, text] of Object.entries(question.rubric || {})) {
        if (typeof text === "string") {
          out.push({ location: `question "${qid}".rubric[${level}]`, text });
        }
      }
      for (let i = 0; i < (question.guidance || []).length; i++) {
        if (typeof question.guidance[i] === "string") {
          out.push({ location: `question "${qid}".guidance[${i}]`, text: question.guidance[i] });
        }
      }
      for (let i = 0; i < (question.auditEvidence || []).length; i++) {
        if (typeof question.auditEvidence[i] === "string") {
          out.push({ location: `question "${qid}".auditEvidence[${i}]`, text: question.auditEvidence[i] });
        }
      }
      // NIS-092a: Reality Check strings stay vendor-neutral in Tab 1.
      if (question.selfCheck && typeof question.selfCheck === "object") {
        for (let i = 0; i < (question.selfCheck.baseline || []).length; i++) {
          if (typeof question.selfCheck.baseline[i] === "string") {
            out.push({ location: `question "${qid}".selfCheck.baseline[${i}]`, text: question.selfCheck.baseline[i] });
          }
        }
        for (let i = 0; i < (question.selfCheck.optimised || []).length; i++) {
          if (typeof question.selfCheck.optimised[i] === "string") {
            out.push({ location: `question "${qid}".selfCheck.optimised[${i}]`, text: question.selfCheck.optimised[i] });
          }
        }
      }
    }
  }
  // NIS-090: profile labels and descriptions stay vendor-neutral in Tabs 1-2.
  for (const profile of bank.profiles || []) {
    const pid = profile.id || "(missing profile id)";
    if (typeof profile.label === "string") {
      out.push({ location: `profile "${pid}".label`, text: profile.label });
    }
    if (typeof profile.description === "string") {
      out.push({ location: `profile "${pid}".description`, text: profile.description });
    }
    if (typeof profile.audience === "string") {
      out.push({ location: `profile "${pid}".audience`, text: profile.audience });
    }
  }
  return out;
}

function snippetAround(text, index, length, radius) {
  const start = Math.max(0, index - radius);
  const end = Math.min(text.length, index + length + radius);
  return (start > 0 ? "..." : "") + text.slice(start, end).replace(/\s+/g, " ") + (end < text.length ? "..." : "");
}

// Returns [{ term, location, snippet }]; empty means the bank is neutral.
// Matching is case-insensitive on word boundaries, so "medal" does not trip
// the "EDA" term but "Red Hat" and "red hat" both trip "Red Hat".
function findNeutralityViolations(bank, terms) {
  const violations = [];
  const patterns = terms.map((term) => ({
    term,
    re: new RegExp(`\\b${escapeRegExp(term)}\\b`, "gi"),
  }));
  for (const { location, text } of collectBankStrings(bank)) {
    for (const { term, re } of patterns) {
      re.lastIndex = 0;
      const match = re.exec(text);
      if (match) {
        violations.push({
          term,
          location,
          snippet: snippetAround(text, match.index, match[0].length, 40),
        });
      }
    }
  }
  return violations;
}

function lintNeutrality(options) {
  const opts = options || {};
  const bankFile = opts.bankPath || NEUTRALITY_BANK_FILE;
  const termsFile = opts.termsPath || NEUTRALITY_TERMS_FILE;
  const rel = (f) => path.relative(REPO_ROOT, f);
  let terms;
  try {
    terms = loadNeutralityTerms(termsFile);
  } catch (err) {
    return [`${rel(termsFile)}: cannot load neutrality terms: ${err.message}`];
  }
  let bank;
  try {
    bank = JSON.parse(fs.readFileSync(bankFile, "utf8"));
  } catch (err) {
    return [`${rel(bankFile)}: cannot read assessment bank: ${err.message}`];
  }
  return findNeutralityViolations(bank, terms).map(
    (v) => `${rel(bankFile)}: ${v.location} contains banned vendor/product term "${v.term}": "${v.snippet}"`
  );
}

function main() {
  const errors = [];
  for (const file of readFiles()) {
    const rel = path.relative(REPO_ROOT, file);
    const content = fs.readFileSync(file, "utf8");
    errors.push(...lintContent(rel, content));
    // NIS-071: strict CSP is part of runtime hygiene (NFR-1).
    if (rel === "index.html") {
      errors.push(...lintCsp(content, rel));
    }
  }
  errors.push(...lintBrandAssets(REPO_ROOT));
  errors.push(...lintNeutrality());
  if (errors.length > 0) {
    for (const err of errors) {
      console.error(`lint: ${err}`);
    }
    process.exit(1);
  }
  console.log("lint: ok");
}

if (require.main === module) {
  main();
}

module.exports = {
  lintContent,
  lintCsp,
  parseCspMeta,
  parseCspDirectives,
  REQUIRED_CSP_DIRECTIVES,
  lintBrandAssets,
  isBrandAssetPath,
  loadNeutralityTerms,
  collectBankStrings,
  findNeutralityViolations,
  lintNeutrality,
};
