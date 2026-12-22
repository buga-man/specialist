#!/usr/bin/env node
/**
 * check-case.mjs — structural validator for qa-manual-test-designer artifacts,
 * dispatched on the H1: "Test Case" (templates/test-case-template.md) and
 * "Exploratory Testing Session Charter" (templates/exploratory-charter-template.md).
 * Checks required headings/fields and the Test Steps table header only — never
 * the content of the case or charter.
 * Usage: node check-case.mjs <case-or-charter.md>
 * Exit codes: 0 — clean, 1 — findings, 2 — usage/IO.
 */
import { headings, main, stripFences } from "../../code-review/scripts/report-core.mjs";

const CASE_HEADINGS = [
  "Preconditions",
  "Test Steps",
  "Postconditions",
  "Test Data",
  "Traceability",
  "Automation Status",
];
const CHARTER_HEADINGS = ["Mission", "Areas to Explore", "Setup", "Session Notes", "Debrief"];
const CHARTER_FIELDS = ["Charter", "Date", "Tester", "Time-box"];
const TABLE_HEADER_RE = /^\|\s*#\s*\|\s*Action\s*\|\s*Expected Result\s*\|/im;

function h1Of(text) {
  const m = /^#\s+(.*?)\s*$/m.exec(stripFences(text));
  return m ? m[1].trim() : null;
}

function orderedHeadings(scanned, names, firstRequired) {
  const findings = [];
  let prevIdx = -1;
  let prevName = null;
  if (firstRequired) {
    const idx = scanned.findIndex((h) => firstRequired.test(h.raw));
    if (idx === -1) {
      findings.push("missing required heading: ## [TC-{ID}]");
    } else {
      prevIdx = idx;
      prevName = "## [TC-{ID}]";
    }
  }
  for (const name of names) {
    const idx = scanned.findIndex((h) => h.norm === name.toLowerCase());
    if (idx === -1) {
      findings.push(`missing required heading: ## ${name}`);
      continue;
    }
    if (prevIdx !== -1 && idx < prevIdx) {
      findings.push(`heading out of order: ## ${name} must appear after ${prevName}`);
    }
    prevIdx = idx;
    prevName = `## ${name}`;
  }
  return findings;
}

function checkTestCase(text, scanned) {
  const findings = orderedHeadings(scanned, CASE_HEADINGS, /^\[TC-[^\]]+\]/i);
  if (!TABLE_HEADER_RE.test(stripFences(text))) {
    findings.push("missing Test Steps table header: | # | Action | Expected Result |");
  }
  return findings;
}

function checkCharter(text, scanned) {
  const findings = [];
  const body = stripFences(text);
  for (const field of CHARTER_FIELDS) {
    const m = new RegExp(`\\*\\*${field}:\\*\\*\\s*(.*)$`, "m").exec(body);
    if (!m) findings.push(`missing charter field: **${field}:**`);
    else if (!m[1].trim()) findings.push(`empty charter field: **${field}:**`);
  }
  findings.push(...orderedHeadings(scanned, CHARTER_HEADINGS, null));
  return findings;
}

export function checkCase(text) {
  const scanned = headings(text);
  const h1 = h1Of(text);
  if (h1 === "Test Case") return checkTestCase(text, scanned);
  if (/^exploratory testing session charter$/i.test(h1 ?? "")) return checkCharter(text, scanned);
  return [
    `unrecognized H1: ${h1 ? JSON.stringify(h1) : "(missing)"} — expected "Test Case" or "Exploratory Testing Session Charter"`,
  ];
}

const isCli = process.argv[1] && process.argv[1].replace(/\\/g, "/").endsWith("check-case.mjs");
if (isCli) process.exit(main(process.argv.slice(2), { label: "check-case", check: checkCase }));
