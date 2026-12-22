#!/usr/bin/env node
/**
 * check-brief.mjs — structural validator for brief (project-brief).
 * Checks structure only: required headings present and in order.
 * Usage: node check-brief.mjs <artifact-path>
 * Exit codes: 0 — clean, 1 — findings, 2 — usage/IO.
 */
import { validateDocument, main } from "../../code-review/scripts/report-core.mjs";

export const REQUIRED_HEADINGS = ["Problem or opportunity", "For whom", "Goals and metrics", "Stakeholders", "Constraints", "Sources", "Open questions", "Handoff to product-discovery"];

export function checkReport(text) {
  return validateDocument(text, REQUIRED_HEADINGS);
}

const isCli = process.argv[1] && process.argv[1].replace(/\\/g, "/").endsWith("check-brief.mjs");
if (isCli) process.exit(main(process.argv.slice(2), { label: "check-brief", check: checkReport }));
