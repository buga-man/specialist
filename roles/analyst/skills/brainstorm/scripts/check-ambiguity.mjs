#!/usr/bin/env node
/**
 * check-ambiguity.mjs — wording lint for acceptance criteria.
 * Reports vague wording and bare TBDs inside the Acceptance criteria section
 * (or the whole document when the section is absent). Read-only.
 * Usage: node check-ambiguity.mjs <spec.md>
 * Exit codes: 0 — clean, 1 — findings, 2 — usage/IO trouble.
 */
import { readFileSync } from "node:fs";

const out = (text) => process.stdout.write(Buffer.from(text, "utf8"));
const note = (text) => process.stderr.write(Buffer.from(text, "utf8"));

const ACCEPTANCE_RE = /^(?:acceptance\s+criteria\b|критерии\s+при[её]мки)/i;
const VALIDATION_RE = /(?:needs validation via|нужн[ао]\s+проверк[аи]\s+через|требует\s+проверки\s+через)/i;

// Conservative list: only wording a business verifier cannot check without
// guessing. Word boundaries for Latin; explicit alternatives for Russian.
const VAGUE = [
  { re: /\b(?:fast|faster|quick|quickly|slow|slowly)\b/gi, label: "speed without a threshold" },
  { re: /\b(?:user[- ]friendly|convenient|easy|simple|intuitive|seamless|robust|stable|reliable)\b/gi, label: "quality word without a testable definition" },
  { re: /\b(?:properly|correctly|adequately|appropriately|reasonably|efficiently|sufficiently)\b/gi, label: "adverb that hides the criterion" },
  { re: /\b(?:as\s+needed|if\s+necessary|as\s+appropriate|and\s+so\s+on|and\s+more|etc\.?)\b/gi, label: "open-ended list" },
  { re: /\b(?:approximately|roughly|about|several|many|some|significant|sufficient|minimal)\b/gi, label: "unquantified amount" },
  { re: /(?:быстро|быстрый|быстрая|быстрое|медленно|удобно|удобный|удобная|просто|лёгкий|легкий|интуитивно|бесшовно|надёжно|надежно|стабильно|корректно|правильно|адекватно|соответствующе|эффективно|достаточно)/gi, label: "quality word without a testable definition" },
  { re: /(?:при\s+необходимости|по\s+необходимости|по\s+мере\s+надобности|и\s+так\s+далее|и\s+т\.\s*д\.?|и\s+т\.\s*п\.?|и\s+другое|и\s+прочее)/gi, label: "open-ended list" },
  { re: /(?:примерно|около|несколько|многие|некоторые|существенно|минимально|максимально)/gi, label: "unquantified amount" },
];

function section(lines, headingRe) {
  let start = -1;
  let level = 0;
  for (let i = 0; i < lines.length; i++) {
    const m = /^(#{1,6})\s+(.*)$/.exec(lines[i]);
    if (!m) continue;
    const name = m[2].replace(/^\d+[.)]?\s+/, "");
    if (headingRe.test(name)) {
      start = i + 1;
      level = m[1].length;
      break;
    }
  }
  if (start === -1) return null;
  const body = [];
  for (let i = start; i < lines.length; i++) {
    const m = /^(#{1,6})\s/.exec(lines[i]);
    if (m && m[1].length <= level) break;
    body.push(lines[i]);
  }
  return body;
}

function stripFencesAndFrontmatter(lines) {
  const outLines = [];
  let inFence = false;
  let inFrontmatter = (lines[0] ?? "").trim() === "---";
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (inFrontmatter) {
      if (i > 0 && line.trim() === "---") inFrontmatter = false;
      outLines.push("");
      continue;
    }
    if (/^(\x60{3}|~~~)/.test(line.trim())) {
      inFence = !inFence;
      outLines.push("");
      continue;
    }
    outLines.push(inFence ? "" : line);
  }
  return outLines;
}

export function checkAmbiguity(text) {
  const rawLines = String(text ?? "").split(/\r?\n/);
  const lines = stripFencesAndFrontmatter(rawLines);
  const findings = [];
  const criteria = section(lines, ACCEPTANCE_RE);
  const scope = criteria ?? lines;
  const where = criteria ? "Acceptance criteria" : "document";
  for (const line of scope) {
    if (!line || /^\s*\|?\s*:?-{2,}:?/.test(line)) continue;
    for (const { re, label } of VAGUE) {
      re.lastIndex = 0;
      let m;
      while ((m = re.exec(line)) !== null) {
        findings.push(where + ': vague wording "' + m[0] + '" (' + label + ') — replace with a measurable threshold or move the prose out of the criterion');
        if (m.index === re.lastIndex) re.lastIndex++;
      }
    }
    if (/\bTBD\b/i.test(line) && !VALIDATION_RE.test(line)) {
      findings.push(where + ": bare TBD — write TBD — needs validation via <how>");
    }
  }
  return { findings: [...new Set(findings)], scannedSection: criteria ? "acceptance" : "document" };
}

function main(argv) {
  const file = argv[0];
  if (!file || argv.length > 1) {
    note("check-ambiguity: usage: node check-ambiguity.mjs <spec.md>\n");
    process.exit(2);
  }
  let text;
  try {
    text = readFileSync(file, "utf8");
  } catch (error) {
    note("check-ambiguity: cannot read " + file + ": " + (error && error.message ? error.message : error) + "\n");
    process.exit(2);
  }
  const report = checkAmbiguity(text);
  if (!report.findings.length) {
    out("check-ambiguity: " + file + " — clean\n");
    process.exit(0);
  }
  out("check-ambiguity: " + file + " — " + report.findings.length + " finding(s)\n");
  for (const f of report.findings) out("  - " + f + "\n");
  process.exit(1);
}

const isCli = process.argv[1] && process.argv[1].replace(/\\/g, "/").endsWith("check-ambiguity.mjs");
if (isCli) main(process.argv.slice(2));
