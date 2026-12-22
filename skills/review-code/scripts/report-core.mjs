#!/usr/bin/env node
/**
 * report-core.mjs — shared structural validator for document artifacts written by
 * the specialist skills (the report contract v2 and the fixed spec/plan/brief/case
 * formats). Pure `validateDocument(text, requiredHeadings)` plus the small CLI
 * helper every wrapper reuses.
 *
 * Checks structure only — required headings present and in order; content,
 * verdicts and findings are never judged. Headings inside code fences never
 * satisfy the check. Heading matching strips a leading `NN.` numbering and
 * compares case-insensitively; order is decided by each heading's first
 * occurrence (a duplicate later in the file cannot rescue an out-of-order one).
 *
 * CLI contract (C3): `node check-<artifact>.mjs <artifact-path>` — exit 0 clean,
 * 1 findings, 2 usage/IO.
 *
 * Pure data and pure functions only except the CLI entry (`main`), which reads
 * the one file it validates.
 */
import { readFileSync } from "node:fs";

const out = (text) => process.stdout.write(Buffer.from(text, "utf8"));
const note = (text) => process.stderr.write(Buffer.from(text, "utf8"));

/** Fenced code blocks cut out of a document — both fence kinds are honored; an
 *  unclosed fence swallows the rest of the file (fail-safe: a heading template
 *  inside a fence never counts as a real heading). */
export function stripFences(text) {
  let openMarker = null;
  const outLines = [];
  for (const line of String(text ?? "").replace(/\r\n/g, "\n").split("\n")) {
    const m = /^(```|~~~)/.exec(line);
    if (m) {
      openMarker = openMarker === m[1] ? null : openMarker ?? m[1];
    } else if (!openMarker) {
      outLines.push(line);
    }
  }
  return outLines.join("\n");
}

/** Normalizes a heading or required label: trim, strip leading `NN.` numbering,
 *  lowercase. */
export function normalizeHeading(text) {
  return String(text ?? "")
    .trim()
    .replace(/^\d+\.\s*/, "")
    .trim()
    .toLowerCase();
}

/** The headings of a document outside fences, in order: [{ raw, norm }]. */
export function headings(text) {
  const found = [];
  for (const line of stripFences(text).split("\n")) {
    const m = /^#{1,6}\s+(.*?)\s*$/.exec(line);
    if (m) found.push({ raw: m[1].trim(), norm: normalizeHeading(m[1]) });
  }
  return found;
}

/** Structural findings for one document: each required heading missing or out of
 *  order produces one string; empty means the structure is valid. */
export function validateDocument(text, requiredHeadings) {
  const scanned = headings(text);
  const findings = [];
  let prevIndex = -1;
  let prevRequired = null;
  for (const req of requiredHeadings ?? []) {
    const want = normalizeHeading(req);
    const idx = scanned.findIndex((h) => h.norm === want);
    if (idx === -1) {
      findings.push(`missing required heading: ## ${String(req).trim()}`);
      continue;
    }
    if (prevIndex !== -1 && idx < prevIndex) {
      findings.push(
        `heading out of order: ## ${String(req).trim()} must appear after ## ${String(prevRequired).trim()}`,
      );
    }
    prevIndex = idx;
    prevRequired = req;
  }
  return findings;
}

/** The one positional file argument (`--flags` are ignored). */
export function parseArgs(argv) {
  const args = Array.isArray(argv) ? argv.map(String) : [];
  return { file: args.find((a) => !a.startsWith("-")) ?? null };
}

/** Prints findings and returns the checker exit code (0 clean, 1 findings). */
export function reportFindings(label, file, findings) {
  out(`${label}: ${file} — ${findings.length} finding(s)\n`);
  for (const finding of findings) out(`  finding: ${finding}\n`);
  out(`Done: ${findings.length} finding(s)\n`);
  return findings.length ? 1 : 0;
}

/** Shared CLI entry: returns 0 clean, 1 findings, 2 usage/IO. */
export function main(argv, { label = "check", check } = {}) {
  const { file } = parseArgs(argv);
  if (!file) {
    note(`${label}: usage: node ${label}.mjs <artifact-path>\n`);
    return 2;
  }
  let text;
  try {
    text = readFileSync(file, "utf8");
  } catch (error) {
    note(`${label}: cannot read ${file}: ${error && error.message ? error.message : error}\n`);
    return 2;
  }
  return reportFindings(label, file, check(text));
}
