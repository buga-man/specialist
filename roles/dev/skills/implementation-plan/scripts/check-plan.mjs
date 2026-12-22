#!/usr/bin/env node
/**
 * check-plan.mjs — structural validator for plan (implementation-plan).
 * Checks structure only: required headings present and in order.
 * Usage: node check-plan.mjs <artifact-path>
 * Exit codes: 0 — clean, 1 — findings, 2 — usage/IO.
 */
import { validateDocument, main } from "../../code-review/scripts/report-core.mjs";

export const REQUIRED_HEADINGS = ["Constraints", "Tasks"];

export function checkReport(text) {
  return validateDocument(text, REQUIRED_HEADINGS);
}

const isCli = process.argv[1] && process.argv[1].replace(/\\/g, "/").endsWith("check-plan.mjs");
if (isCli) process.exit(main(process.argv.slice(2), { label: "check-plan", check: checkReport }));
