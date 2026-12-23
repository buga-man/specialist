#!/usr/bin/env node
/**
 * check-report.mjs — structural validator for review-code reports: the report
 * core (Summary / Findings / Verdict / Next actions) in order. Run before handoff.
 * Usage: node check-report.mjs <report.md>
 * Exit codes: 0 — clean, 1 — findings, 2 — usage/IO.
 */
import { validateDocument, main } from "./report-core.mjs";

export const REQUIRED_HEADINGS = ["Summary", "Findings", "Verdict", "Next actions"];

export function checkReport(text) {
  return validateDocument(text, REQUIRED_HEADINGS);
}

const isCli = process.argv[1] && process.argv[1].replace(/\\/g, "/").endsWith("check-report.mjs");
if (isCli) process.exit(main(process.argv.slice(2), { label: "check-report", check: checkReport }));
