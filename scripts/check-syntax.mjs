#!/usr/bin/env node
/**
 * check-syntax.mjs — syntax pass for every tracked `.mjs` file outside the derived
 * `roles/` trees (AC9): `node --check` per file, zero dependencies, no TypeScript.
 * `syntaxTargets(fileList)` is the pure selector over `git ls-files '*.mjs'`;
 * `runSyntaxCheck(targets, checker)` returns 0 clean / 1 parse error and prints the
 * failing files. Run: node scripts/check-syntax.mjs (part of npm test).
 */
import { spawnSync } from "node:child_process";
import { isAbsolute, join } from "node:path";
import { fileURLToPath } from "node:url";

const REPO_ROOT = fileURLToPath(new URL("..", import.meta.url));
const out = (text) => process.stdout.write(Buffer.from(text, "utf8"));

/** Tracked `.mjs` paths outside the derived `roles/` trees, posix-normalized and
 *  sorted. Pure over the injected file list. */
export function syntaxTargets(fileList) {
  return (fileList ?? [])
    .map((file) => String(file ?? "").replace(/\\/g, "/").trim())
    .filter((file) => file && file.endsWith(".mjs") && !file.startsWith("roles/"))
    .sort();
}

/** Runs the checker over every target and returns one finding string per parse
 *  error. `checker` is injected for tests (a fake returning status/stderr). */
export function syntaxFindings(targets, checker = defaultChecker) {
  const findings = [];
  for (const file of targets) {
    const result = checker(file);
    if (!result || result.status !== 0) {
      const detail = `${result?.stderr ?? ""}${result?.stdout ?? ""}`.trim();
      findings.push(`${file}: ${detail || "syntax check failed"}`);
    }
  }
  return findings;
}

function defaultChecker(file) {
  const abs = isAbsolute(file) ? file : join(REPO_ROOT, file);
  return spawnSync(process.execPath, ["--check", abs], {
    encoding: "utf8",
    windowsHide: true,
  });
}

/** The CLI decision: prints the findings and returns the exit code (0/1). */
export function runSyntaxCheck(targets, checker = defaultChecker) {
  const findings = syntaxFindings(targets, checker);
  if (findings.length) {
    out(`${findings.join("\n")}\n${findings.length} syntax error(s)\n`);
    return 1;
  }
  out(`check-syntax: ${targets.length} file(s) OK\n`);
  return 0;
}

function main() {
  const listed = spawnSync("git", ["ls-files", "*.mjs"], {
    cwd: REPO_ROOT,
    encoding: "utf8",
    windowsHide: true,
  });
  if (listed.error || listed.status !== 0) {
    const detail = listed.error?.message ?? listed.stderr?.trim() ?? "git ls-files failed";
    out(`check-syntax: cannot list tracked .mjs files: ${detail}\n`);
    return 1;
  }
  return runSyntaxCheck(syntaxTargets(listed.stdout.split(/\r?\n/)));
}

if (process.argv[1] && process.argv[1].replace(/\\/g, "/").endsWith("check-syntax.mjs")) {
  process.exit(main());
}
