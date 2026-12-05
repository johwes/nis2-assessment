#!/usr/bin/env node
// NIS-006: Parse the ENISA PDF (CC BY 4.0) via `pdftotext` output into our
// intermediate JSON (sections, requirements, guidance, evidence, ref IDs).
//
// Usage:
//   pdftotext -layout ENISA_*.pdf /tmp/enisa.txt
//   node content-src/parse-enisa.js [/tmp/enisa.txt [content-src/enisa-intermediate.json]]
//
// - Node only, zero dependencies.
// - Never copies third-party YAML content: an optional local CISO Assistant
//   YAML may be supplied via --cross-check <file> (or CISO_YAML_PATH) and is
//   used ONLY for count comparison logging. Its text is never written to output.
// - Output is deterministic: pretty-printed JSON with trailing newline.

"use strict";

const fs = require("fs");
const path = require("path");

const REPO_ROOT = path.resolve(__dirname, "..");
const DEFAULT_INPUT_CANDIDATES = [
  path.join(__dirname, "enisa.txt"),
  "/tmp/opencode/enisa.txt",
  "/tmp/enisa.txt",
];
const DEFAULT_OUTPUT = path.join(__dirname, "enisa-intermediate.json");

const CHAPTER_TITLE_RE = /^(\d{1,2})\.\s+(.+?)\s*$/;
const SECTION_RE = /^(\d{1,2}\.\d{1,2})\s+(.+?)\s*\d*\s*$/;
const REQ3_RE = /^(\d{1,2}\.\d{1,2}\.\d{1,2})\.\s*(.*)$/;
const GUIDANCE_RE = /^\s*GUIDANCE(?:\s+[\d,\s]+)?\s*$/;
const EVIDENCE_RE = /^\s*EXAMPLES OF EVIDENCE\s*$/;
const TIPS_RE = /^\s*TIPS\s*$/;
const FOOTNOTE_RE = /^\((\d{1,3})\)\s+(.*)$/;
const PAGE_HEADER_RE = /TECHNICAL IMPLEMENTATION GUIDANCE/;
const PAGE_VERSION_RE = /^\s*June 2025,\s*version 1\.0\s*$/;
const LONE_PAGE_NUM_RE = /^\s*\d{1,3}\s*$/;
const CHAPTER_MARKER_RE = /^\s*Chapter\s+(\d+|[IVXLC]+)\s*$/i;
const ANNEX_RE = /^ANNEX\s+[IVX]+\b/;
const BULLET_RE = /^[•▪‣▪–-]\s+/;
const SUB_BULLET_RE = /^o\s+/;
const SUBPOINT_RE = /^\(([a-z]+|[ivx]+|\d+)\)\s+/i;
const URL_RE = /https?:\/\/[^\s)]+/g;
const POINT_REF_RE = /point\s+\d+\.\d+(?:\.\d+)?(?:\s*\([a-z]\))?/gi;
const FOOTNOTE_REF_RE = /\((\d{1,3})\)/g;

function isMostlyUpper(s) {
  const letters = s.replace(/[^A-Za-z]/g, "");
  if (letters.length < 5) return false;
  const upper = letters.replace(/[^A-Z]/g, "").length;
  return upper / letters.length >= 0.8;
}

function cleanLine(line) {
  return line.replace(/\s+$/u, "");
}

function normalizeSpace(s) {
  return s.replace(/\s+/gu, " ").trim();
}

function extractRefIds(text) {
  const refs = new Set();
  if (!text) return [];
  let m;
  URL_RE.lastIndex = 0;
  while ((m = URL_RE.exec(text)) !== null) {
    refs.add(m[0].replace(/[.,;]+$/, ""));
  }
  POINT_REF_RE.lastIndex = 0;
  while ((m = POINT_REF_RE.exec(text)) !== null) {
    refs.add(normalizeSpace(m[0]));
  }
  // Footnote numbers like (9) — only 1-3 digits, avoid (a)/(i) sub-points by
  // requiring the number to look like a footnote (>=1) and keeping them
  // prefixed so they are distinguishable from sub-points.
  FOOTNOTE_REF_RE.lastIndex = 0;
  while ((m = FOOTNOTE_REF_RE.exec(text)) !== null) {
    const n = Number(m[1]);
    if (n >= 1 && n <= 200) refs.add(`footnote(${n})`);
  }
  return Array.from(refs).sort();
}

function parseText(rawText) {
  const rawLines = rawText.split(/\r?\n/);
  const lines = [];
  for (const raw of rawLines) {
    const line = cleanLine(raw);
    if (PAGE_HEADER_RE.test(line)) continue;
    if (PAGE_VERSION_RE.test(line)) continue;
    // Keep Chapter markers: they delimit the body start (TOC repeats titles).
    if (LONE_PAGE_NUM_RE.test(line) && !CHAPTER_MARKER_RE.test(line)) continue;
    if (line === "\u000c" || line === "\f") continue;
    lines.push(line);
  }

  // Restrict to body: first "Chapter I/2/..." marker .. "ANNEX I".
  // (The TOC repeats chapter/section titles; starting at the Chapter marker
  // skips the frontmatter so counts reflect the real guidance body.)
  let start = 0;
  for (let i = 0; i < lines.length; i++) {
    if (/^\s*Chapter\s+(\d+|[IVXLC]+)\s*$/i.test(lines[i])) {
      start = i;
      break;
    }
  }
  if (start === 0) {
    for (let i = 0; i < lines.length; i++) {
      if (/^1\.1\s+POLICY ON THE SECURITY/.test(lines[i])) {
        start = i;
        break;
      }
    }
  }
  let end = lines.length;
  for (let i = start; i < lines.length; i++) {
    if (ANNEX_RE.test(lines[i].trim())) {
      end = i;
      break;
    }
  }
  const body = lines.slice(start, end);

  const chapters = new Map(); // number -> { number, title, sections: [] }
  const sections = new Map(); // "1.1" -> { id, chapter, title, requirementIds: [] }
  const requirements = []; // ordered
  let currentChapter = null;
  let currentSectionId = null;
  let currentReq = null;
  let mode = "text"; // text | guidance | evidence
  let inTips = false;
  let guidanceBlocks = 0;
  let evidenceBlocks = 0;
  let tipsBlocks = 0;
  const footnotes = [];

  function ensureChapter(num, titlePart) {
    if (!chapters.has(num)) {
      chapters.set(num, { number: num, title: titlePart, sections: [] });
    }
    return chapters.get(num);
  }

  function ensureSection(id, title) {
    const chapNum = Number(id.split(".")[0]);
    if (!sections.has(id)) {
      sections.set(id, { id, chapter: chapNum, title, requirementIds: [] });
      const ch = ensureChapter(chapNum, "");
      if (!ch.sections.includes(id)) ch.sections.push(id);
    }
    return sections.get(id);
  }

  function startRequirement(id, sectionId, firstText) {
    const chapNum = Number(id.split(".")[0]);
    const req = {
      id,
      sectionId,
      chapter: chapNum,
      text: firstText ? normalizeSpace(firstText) : "",
      guidance: [],
      evidence: [],
      tipsGuidance: [],
      tipsEvidence: [],
      refIds: [],
      _guidanceCurrent: null,
      _evidenceCurrent: null,
    };
    requirements.push(req);
    currentReq = req;
    if (sectionId && sections.has(sectionId)) {
      sections.get(sectionId).requirementIds.push(id);
    }
    return req;
  }

  function flushBullets() {
    for (const req of requirements) {
      delete req._guidanceCurrent;
      delete req._evidenceCurrent;
    }
    if (currentReq) {
      currentReq._guidanceCurrent = null;
      currentReq._evidenceCurrent = null;
    }
  }

  function appendToCurrentText(line) {
    if (!currentReq) {
      // Unnumbered requirement text directly under a section (e.g. 5.2).
      // Only start one if the line looks like substantive prose.
      const t = normalizeSpace(line);
      if (currentSectionId && t.length > 20 && /[a-z]/.test(t)) {
        startRequirement(currentSectionId, currentSectionId, t);
      }
      return;
    }
    const t = normalizeSpace(line);
    if (!t) return;
    currentReq.text = currentReq.text ? `${currentReq.text} ${t}` : t;
  }

  function pushBullet(listName, tipsListName, line) {
    if (!currentReq) return;
    const t = normalizeSpace(line.replace(BULLET_RE, "").replace(SUB_BULLET_RE, "").replace(SUBPOINT_RE, "").trim() || line);
    // Strip leading bullet chars (•, o) and sub-point markers for storage,
    // but keep the readable text.
    let text = normalizeSpace(
      line
        .replace(/^\s*[•▪‣–-]\s*/u, "")
        .replace(/^\s*o\s+/u, "")
        .trim()
    );
    if (!text) return;
    // Remove a leading "(x)" sub-point marker for bullet storage.
    text = text.replace(/^\([a-z\d]+\)\s+/i, "");
    if (inTips) {
      currentReq[tipsListName].push(text);
    } else {
      currentReq[listName].push(text);
    }
    void t;
  }

  function appendToLastBullet(listName, tipsListName, line) {
    if (!currentReq) return;
    const t = normalizeSpace(line);
    if (!t) return;
    const target = inTips ? currentReq[tipsListName] : currentReq[listName];
    if (target.length === 0) {
      target.push(t);
    } else {
      target[target.length - 1] = normalizeSpace(`${target[target.length - 1]} ${t}`);
    }
  }

  let pendingChapterTitle = null;
  let inFootnote = false;

  for (let i = 0; i < body.length; i++) {
    const line = body[i];
    const trimmed = line.trim();
    if (!trimmed) {
      inFootnote = false;
      continue;
    }
    // Skip form-feed remnants.
    if (trimmed === "\f") continue;
    // Skip "Chapter I / 2 / ..." divider pages (kept to find the body start).
    if (CHAPTER_MARKER_RE.test(line)) {
      pendingChapterTitle = null;
      mode = "text";
      inTips = false;
      currentReq = null;
      inFootnote = false;
      continue;
    }

    // Footnotes: "(9) The occurrence..." — record, do not treat as content.
    // Continuation lines of a footnote paragraph are also skipped until a
    // blank line or a recognised header/bullet/requirement appears.
    const foot = trimmed.match(FOOTNOTE_RE);
    if (foot && /^\((\d{1,3})\)\s+/.test(trimmed) && trimmed.length > 10 && !/^\([a-z]\)\s/i.test(trimmed)) {
      // Distinguish real footnotes (long prose or URL) from requirement
      // sub-points (a)/(b): footnotes are numbered and usually longer.
      const n = Number(foot[1]);
      if (n >= 1 && n <= 200 && foot[2].length > 15) {
        footnotes.push({ n, text: normalizeSpace(trimmed).slice(0, 500) });
        inFootnote = true;
        continue;
      }
    }
    if (inFootnote) {
      // End the footnote block on structural lines; otherwise skip.
      if (
        TIPS_RE.test(line) ||
        GUIDANCE_RE.test(line) ||
        EVIDENCE_RE.test(line) ||
        REQ3_RE.test(trimmed) ||
        /^(\d{1,2}\.\d{1,2})\.\s+.+$/.test(trimmed) ||
        SECTION_RE.test(trimmed) ||
        CHAPTER_TITLE_RE.test(trimmed) ||
        CHAPTER_MARKER_RE.test(line) ||
        /^\s*[•▪‣–-]\s*/u.test(line) ||
        /^\s*o\s+/.test(line) ||
        ANNEX_RE.test(trimmed)
      ) {
        inFootnote = false;
        // fall through to normal handling
      } else {
        continue;
      }
    }

    if (TIPS_RE.test(line)) {
      inTips = true;
      tipsBlocks += 1;
      mode = "text";
      continue;
    }
    if (GUIDANCE_RE.test(line)) {
      guidanceBlocks += 1;
      mode = "guidance";
      continue;
    }
    if (EVIDENCE_RE.test(line)) {
      evidenceBlocks += 1;
      mode = "evidence";
      continue;
    }

    // Three-level requirement: "1.1.1. For the purpose...".
    // Guard against wrapped point references like the split
    // "3.5.4. ... point" / "3.2.1. and record evidence." continuation:
    // continuations start lowercase and are short — append, don't fork.
    let m3 = trimmed.match(REQ3_RE);
    if (m3) {
      const id = m3[1];
      const rest = m3[2] || "";
      const restTrim = rest.trim();
      if (
        currentReq &&
        (restTrim.length < 15 ||
          /^[a-z]/.test(restTrim) ||
          requirements.some((r) => r.id === id))
      ) {
        // Wrapped continuation of the previous requirement (e.g. a split
        // "point 3.2.1." reference). Keep the reference text inline.
        const keep = restTrim.length > 0 ? `${id}. ${restTrim}` : `${id}.`;
        currentReq.text = currentReq.text ? `${currentReq.text} ${keep}` : keep;
        mode = "text";
        continue;
      }
      const sectionId = id.split(".").slice(0, 2).join(".");
      if (sections.has(sectionId)) currentSectionId = sectionId;
      else if (currentSectionId && currentSectionId.split(".")[0] === id.split(".")[0]) {
        // keep current section
      } else {
        // Create a placeholder section if the header was missed (robustness).
        ensureSection(sectionId, sectionId);
        currentSectionId = sectionId;
      }
      mode = "text";
      inTips = false;
      startRequirement(id, currentSectionId, rest);
      continue;
    }

    // Two-level requirement: "7.1. For the purpose..." / "9.1. ..." (chapters
    // 7 and 9 have no X.Y subsections; their requirements are X.Y with a dot).
    let m2 = trimmed.match(/^(\d{1,2}\.\d{1,2})\.\s+(.+)$/);
    if (m2) {
      const id = m2[1];
      const rest = m2[2] || "";
      const chap = Number(id.split(".")[0]);
      if ((chap === 7 || chap === 9) && rest.length > 10 && /[a-z]/.test(rest)) {
        if (!sections.has(id)) {
          ensureSection(id, `${id} requirement group`);
        }
        currentSectionId = id;
        mode = "text";
        inTips = false;
        startRequirement(id, currentSectionId, rest);
        continue;
      }
      // Otherwise fall through (e.g. wrapped "3.2.1. and ..." is handled
      // above as REQ3; other X.Y. lines are section titles without dot).
    }

    // Chapter or section header.
    let mSec = trimmed.match(SECTION_RE);
    // Avoid matching requirement continuations like "3.2.1. and record evidence."
    // which are lowercase continuations: they match REQ3 above, but if they
    // appear here (two-level), require the title to be present.
    if (mSec && !REQ3_RE.test(trimmed)) {
      const id = mSec[1];
      let title = normalizeSpace(mSec[2]);
      // Chapter headings: single number ("10. HUMAN RESOURCES").
      if (/^\d{1,2}$/.test(id.split(".")[0]) && id.split(".").length === 1) {
        // handled below (chapter pattern includes dot); keep generic
      }
      if (id.split(".").length === 2 && !id.includes(".") === false) {
        // X.Y candidate: section if mostly-upper title, else two-level requirement.
        if (isMostlyUpper(title) || title === title.toUpperCase()) {
          ensureSection(id, title);
          currentSectionId = id;
          currentChapter = Number(id.split(".")[0]);
          ensureChapter(currentChapter, "");
          mode = "text";
          inTips = false;
          currentReq = null;
          // Multi-line section titles are single-line in the body; nothing more.
          continue;
        } else {
          // Two-level requirement (7.1, 9.1, ...). Only accept known ranges
          // to avoid false positives from wrapped references.
          const chap = Number(id.split(".")[0]);
          if ((chap === 7 || chap === 9) && title.length > 10) {
            const sectionId = id;
            // Treat the X.Y itself as its section for grouping.
            if (!sections.has(sectionId)) {
              ensureSection(sectionId, `${sectionId} requirement group`);
            }
            currentSectionId = sectionId;
            mode = "text";
            inTips = false;
            startRequirement(`${id}`, sectionId, title);
            continue;
          }
          // Otherwise fall through to body text (e.g. wrapped "3.2.1. and ...").
        }
      }
    }

    let mChap = trimmed.match(CHAPTER_TITLE_RE);
    if (mChap && mChap[1] && !mChap[1].includes(".")) {
      const num = Number(mChap[1]);
      if (num >= 1 && num <= 13) {
        const titlePart = normalizeSpace(mChap[2]);
        // Chapter titles in the body are ALL-CAPS and longer than a few chars;
        // TOC page numbers may trail — already stripped. Guard against
        // matching numbered list items ("1. Risk management policy...").
        if (isMostlyUpper(titlePart) && titlePart.length >= 8) {
          currentChapter = num;
          const ch = ensureChapter(num, titlePart);
          if (!ch.title) ch.title = titlePart;
          else if (!ch.title.includes(titlePart.slice(0, 10))) ch.title = normalizeSpace(`${ch.title} ${titlePart}`);
          pendingChapterTitle = ch;
          mode = "text";
          inTips = false;
          currentReq = null;
          currentSectionId = null;
          continue;
        }
      }
    }

    // All-caps continuation of a chapter/section title spread over lines.
    if (/^[A-Z][A-Z \-\/&,;']{3,}$/.test(trimmed) && trimmed.length <= 80) {
      if (pendingChapterTitle && !currentSectionId && !currentReq) {
        pendingChapterTitle.title = normalizeSpace(`${pendingChapterTitle.title} ${trimmed}`);
        continue;
      }
      if (currentSectionId && !currentReq && mode === "text") {
        const sec = sections.get(currentSectionId);
        if (sec && isMostlyUpper(trimmed)) {
          sec.title = normalizeSpace(`${sec.title} ${trimmed}`);
          continue;
        }
      }
    }
    pendingChapterTitle = null;

    // Body text routing.
    if (mode === "guidance") {
      if (/^\s*[•▪‣–-]\s*/u.test(line) || /^\s*o\s+/.test(line) || SUBPOINT_RE.test(trimmed)) {
        pushBullet("guidance", "tipsGuidance", trimmed);
      } else {
        // Continuation of the previous bullet (wrapped line).
        if (currentReq && ((inTips ? currentReq.tipsGuidance : currentReq.guidance).length > 0)) {
          appendToLastBullet("guidance", "tipsGuidance", trimmed);
        } else {
          pushBullet("guidance", "tipsGuidance", trimmed);
        }
      }
    } else if (mode === "evidence") {
      if (/^\s*[•▪‣–-]\s*/u.test(line) || /^\s*o\s+/.test(line) || SUBPOINT_RE.test(trimmed)) {
        pushBullet("evidence", "tipsEvidence", trimmed);
      } else {
        if (currentReq && ((inTips ? currentReq.tipsEvidence : currentReq.evidence).length > 0)) {
          appendToLastBullet("evidence", "tipsEvidence", trimmed);
        } else {
          pushBullet("evidence", "tipsEvidence", trimmed);
        }
      }
    } else {
      appendToCurrentText(trimmed);
    }
  }

  // Merge tips into guidance/evidence for consumers, keep separate too.
  for (const req of requirements) {
    req.guidance = req.guidance.concat(req.tipsGuidance);
    req.evidence = req.evidence.concat(req.tipsEvidence);
    const combined = `${req.text} ${req.guidance.join(" ")} ${req.evidence.join(" ")}`;
    req.refIds = extractRefIds(combined);
    delete req._guidanceCurrent;
    delete req._evidenceCurrent;
  }

  // Handle the unnumbered 5.2 registry paragraph if it was captured as a
  // requirement with id "5.2": keep it, it is informative.
  const chaptersArr = Array.from(chapters.values())
    .filter((c) => c.number >= 1 && c.number <= 13)
    .sort((a, b) => a.number - b.number)
    .map((c) => ({ number: c.number, title: normalizeSpace(c.title), sections: c.sections.slice().sort() }));

  const sectionsArr = Array.from(sections.values())
    .sort((a, b) => a.id.localeCompare(b.id, undefined, { numeric: true }))
    .map((s) => ({ id: s.id, chapter: s.chapter, title: s.title, requirementIds: s.requirementIds.slice() }));

  const reqsArr = requirements.map((r) => ({
    id: r.id,
    sectionId: r.sectionId,
    chapter: r.chapter,
    text: r.text,
    guidance: r.guidance,
    evidence: r.evidence,
    tipsGuidance: r.tipsGuidance,
    tipsEvidence: r.tipsEvidence,
    refIds: r.refIds,
  }));

  // X.Y identifiers (sections + two-level requirement groups like 7.1/9.1).
  const xyIds = new Set([...sections.keys()]);
  for (const r of requirements) {
    if (/^\d{1,2}\.\d{1,2}$/.test(r.id)) xyIds.add(r.id);
  }

  return {
    chapters: chaptersArr,
    sections: sectionsArr,
    requirements: reqsArr,
    counts: {
      chapters: chaptersArr.length,
      sections: sections.size,
      xyIdentifiers: xyIds.size,
      requirements: reqsArr.length,
      numbered3Level: reqsArr.filter((r) => /^\d{1,2}\.\d{1,2}\.\d{1,2}$/.test(r.id)).length,
      guidanceBlocks,
      evidenceBlocks,
      tipsBlocks,
      footnotes: footnotes.length,
    },
    footnotes: footnotes.slice(0, 300),
  };
}

function buildIntermediate(parsed, inputName) {
  return {
    meta: {
      sourceTitle: "ENISA Technical Implementation Guidance on Cybersecurity Risk-Management Measures",
      sourceVersion: "1.0",
      sourceDate: "June 2025",
      regulation: "Commission Implementing Regulation (EU) 2024/2690",
      sourceUrl: "https://www.enisa.europa.eu/publications/nis2-technical-implementation-guidance",
      licence: "CC BY 4.0",
      licenceUrl: "https://creativecommons.org/licenses/by/4.0/",
      copyrightHolder: "European Union Agency for Cybersecurity (ENISA)",
      attribution:
        "Requirement, guidance and evidence text is adapted from ENISA, Technical Implementation Guidance on Commission Implementing Regulation (EU) 2024/2690, version 1.0, June 2025 © European Union Agency for Cybersecurity (ENISA), 2025, licensed under CC BY 4.0 (https://creativecommons.org/licenses/by/4.0/). Text has been shortened and reformatted. ENISA does not endorse this tool.",
      changes: "Converted from pdftotext output into structured JSON; whitespace normalised; headers/footers removed; guidance and evidence grouped per requirement.",
      parser: "content-src/parse-enisa.js",
      input: inputName || "pdftotext output (not committed)",
      generatedAt: new Date().toISOString(),
    },
    counts: parsed.counts,
    chapters: parsed.chapters,
    sections: parsed.sections,
    requirements: parsed.requirements,
  };
}

function maybeCrossCheck(crossCheckPath) {
  const explicit = crossCheckPath || process.env.CISO_YAML_PATH || path.join(__dirname, "cross-check.yaml");
  if (!explicit || !fs.existsSync(explicit)) {
    return null;
  }
  // Uncommitted cross-check only: count structural markers without copying text.
  const text = fs.readFileSync(explicit, "utf8");
  const refIds = (text.match(/ref_id\s*:/g) || []).length;
  const lines = text.split(/\n/).length;
    console.log(
      `parse-enisa: cross-check found at ${explicit} (lines=${lines}, ref_id markers=${refIds}); used for count comparison only, content not copied.`
    );
  return { file: explicit, lines, refIdMarkers: refIds };
}

function main(argv) {
  const args = argv.slice(2).filter((a) => !a.startsWith("--cross-check"));
  let crossCheck = null;
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === "--cross-check" && argv[i + 1]) crossCheck = argv[i + 1];
    if (argv[i].startsWith("--cross-check=")) crossCheck = argv[i].split("=").slice(1).join("=");
  }
  let inputFile = args[0];
  let outputFile = args[1];
  if (!inputFile) {
    inputFile = DEFAULT_INPUT_CANDIDATES.find((p) => fs.existsSync(p)) || null;
  }
  if (!inputFile) {
    console.error(
      "parse-enisa: no input found. Run: pdftotext -layout ENISA_*.pdf /tmp/enisa.txt && node content-src/parse-enisa.js /tmp/enisa.txt"
    );
    process.exit(2);
  }
  if (!outputFile) outputFile = DEFAULT_OUTPUT;
  let raw;
  try {
    raw = fs.readFileSync(inputFile, "utf8");
  } catch (err) {
    console.error(
      `parse-enisa: cannot read input ${inputFile}: ${err.message}. Run: pdftotext -layout ENISA_*.pdf /tmp/enisa.txt && node content-src/parse-enisa.js /tmp/enisa.txt`
    );
    process.exit(2);
  }
  const parsed = parseText(raw);
  const intermediate = buildIntermediate(parsed, path.basename(inputFile));
  // Optional uncommitted cross-check (counts only, never copied).
  const check = maybeCrossCheck(crossCheck);
  if (check) {
    intermediate.meta.crossCheck = {
      note: "Local CISO Assistant YAML compared for structure only; its text was not copied (AGPL uncertainty, see SPEC 7b).",
      lines: check.lines,
      refIdMarkers: check.refIdMarkers,
    };
  }
  fs.mkdirSync(path.dirname(outputFile), { recursive: true });
  fs.writeFileSync(outputFile, `${JSON.stringify(intermediate, null, 2)}\n`, "utf8");
  console.log(`parse-enisa: chapters=${parsed.counts.chapters} sections=${parsed.counts.sections} xy=${parsed.counts.xyIdentifiers} requirements=${parsed.counts.requirements} (3-level=${parsed.counts.numbered3Level}) guidance=${parsed.counts.guidanceBlocks} evidence=${parsed.counts.evidenceBlocks} tips=${parsed.counts.tipsBlocks}`);
  console.log(`parse-enisa: wrote ${path.relative(REPO_ROOT, outputFile)}`);
}

if (require.main === module) {
  main(process.argv);
}

module.exports = { parseText, buildIntermediate, extractRefIds };
