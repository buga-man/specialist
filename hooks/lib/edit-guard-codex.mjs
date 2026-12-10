#!/usr/bin/env node
/**
 * Codex PostToolUse hook (Edit/Write/apply_patch): the edit-guard twin for Codex —
 * everything that follows an edit, in one process and one deterministic order: the
 * boundary-visibility notes, the formatter, the linter (auto-fixing what they can),
 * and (opt-in, `.vuln-guard = always`) one semgrep scan over every file the payload
 * touches. One adapter instead of three registrations: no concurrent formatter/linter
 * writes on one file, and a guaranteed format-then-lint order. Every check runs even
 * when a previous one failed — the findings arrive together.
 *
 * Deadline-aware: the manifest gives this hook 240 s, after which the host kills it —
 * historically mid-file, silently. The per-file loop now tracks the elapsed time
 * against that fixed budget (edit-guard-core.mjs owns the arithmetic) and, when the
 * remaining time cannot cover the next per-file pass, stops and appends ONE loud
 * summary line ("skipped N file(s): hook time budget exhausted") instead of dying
 * mid-file. The per-tool timeouts stay with format-core/lint-core/vuln-core.
 *
 * Codex PostToolUse is record-only, so everything is delivered as ONE
 * `additionalContext` JSON line on stdout (multiple stdout JSON lines are not reliably
 * parsed). No formatter/linter/scanner or nothing to say / any internal error →
 * silent exit 0 (fail-safe).
 */
import { resolve } from "node:path";
import { formatFile } from "./format-core.mjs";
import { lintFile } from "./lint-core.mjs";
import { readVulnMode, scanEditedFiles } from "./vuln-core.mjs";
import { editedFilePaths, scopeChangeNotes } from "./spec-core.mjs";
import {
  budgetSkipMessage,
  createBudgetTracker,
  formatFailureMessage,
  lintFailureMessage,
} from "./edit-guard-core.mjs";
import { codexContext, readHookPayload, resolveProjectDir, run } from "./hook-kit.mjs";

const payload = readHookPayload();

try {
  const projectDir = resolveProjectDir(payload);
  const cwd = String(payload?.cwd || process.cwd()); // patch paths are relative to the session cwd
  const rels = editedFilePaths(payload?.tool_input || {});
  const messages = scopeChangeNotes(payload?.tool_input || {}, projectDir);
  const vulnAlways = rels.length > 0 && readVulnMode(projectDir) === "always";

  const budget = createBudgetTracker({ vulnAlways });
  for (const rel of rels) {
    if (!budget.canProcessNext()) break; // the loud summary below covers the rest
    const abs = resolve(cwd, rel);
    const formatted = await formatFile({ projectDir, filePath: abs, run });
    if (formatted && !formatted.ok) {
      messages.push(formatFailureMessage(formatted.tool, rel, formatted.output));
    }
    const linted = await lintFile({ projectDir, filePath: abs, run });
    if (linted && !linted.ok) {
      messages.push(lintFailureMessage(linted.tool, rel, linted.output));
    }
    budget.markProcessed();
  }
  const skippedFiles = budget.skippedFiles(rels.length);

  let scanSkipped = false;
  if (vulnAlways) {
    if (budget.canScan()) {
      const scanned = await scanEditedFiles({ projectDir, files: rels.map((rel) => resolve(cwd, rel)), run });
      if (scanned) messages.push(scanned.reason);
    } else {
      scanSkipped = true;
    }
  }

  if (skippedFiles > 0 || scanSkipped) {
    messages.push(budgetSkipMessage(skippedFiles, scanSkipped));
  }

  if (messages.length) console.log(codexContext("PostToolUse", messages.join("\n\n")));
} catch {
  /* fail-safe: never break the workflow on hook errors */
}
process.exit(0);
