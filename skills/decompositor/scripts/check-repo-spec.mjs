#!/usr/bin/env node
/**
 * check-repo-spec.mjs — structural validator for repo-spec (decompositor).
 * Checks structure only: required headings present and in order.
 * Usage: node check-repo-spec.mjs <artifact-path>
 * Exit codes: 0 — clean, 1 — findings, 2 — usage/IO.
 */
import { validateDocument, main } from "../../review-code/scripts/report-core.mjs";

export const REQUIRED_HEADINGS = ["Role in the feature", "Changes", "Repo-side contracts", "Tests", "Order and dependencies", "Open questions", "Decisions and rationale", "Amendments"];

export function checkReport(text) {
  return validateDocument(text, REQUIRED_HEADINGS);
}

const isCli = process.argv[1] && process.argv[1].replace(/\\/g, "/").endsWith("check-repo-spec.mjs");
if (isCli) process.exit(main(process.argv.slice(2), { label: "check-repo-spec", check: checkReport }));
