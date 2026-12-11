#!/usr/bin/env node
/**
 * test.mjs — the test run of the repository.
 *
 * The suite is plain `node --test` plus the three gates (check-extensions, skill-size,
 * compliance) — no dependencies, no lockfile, nothing to install. This script exists
 * for ONE reason: the role trees under roles/ are DERIVED ARTIFACTS (byte-identical
 * copies of skills/, rebuilt by `node scripts/compliance.mjs --fix`), and an
 * argumentless `node --test` walks them too — every mirrored test file runs a second
 * time, which doubles the run and inflates the test count in CHANGELOG.md without
 * testing anything new. The mirrors are already checked byte-for-byte by the
 * compliance gate; the behaviour they carry is tested once, at the source.
 *
 * So: find every top-level directory that holds test files, EXCEPT roles/, and hand
 * those to `node --test`. The directories are discovered, not hardcoded — a test file
 * in a new top-level directory is picked up without editing this script, and a
 * directory nobody tests is not passed on. The printed list is the audit trail: what
 * ran, and what did not.
 *
 * Exit code: the test run's own (0 = all green, non-zero = failures).
 * Run: node scripts/test.mjs
 */
import { spawnSync } from "node:child_process";
import { readdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { join } from "node:path";

const REPO_ROOT = fileURLToPath(new URL("..", import.meta.url)); // this file sits in <root>/scripts/

/** The derived trees: the role plugins, rebuilt from skills/ by the compliance gate.
 *  Their test files are copies — they are tested at the source, not here. */
const DERIVED_DIRS = new Set(["roles"]);

/** Never descended into — not ours, and huge. */
const SKIP_DIRS = new Set(["node_modules", ".git", "docs", "prompts", "rules", "pages"]);

/** The test-file naming convention of node's test runner (the .mjs/.js/.cjs forms):
 *  a file named *.test.*, *-test.*, *_test.*, test-*, test.*, or any file inside a
 *  directory named `test`. The convention is node's, so the discovery here and the
 *  run below agree on what a test file is. */
const TEST_FILE_RE = /(^|[\\/])(?:test|[^\\/]*[.\-_]test)\.[cm]?js$/i;

/** True when the path names a file node's test runner would execute. */
export function isTestFile(relPath) {
  const posix = String(relPath).replace(/\\/g, "/");
  if (posix.split("/").includes("test")) return true; // a `test/` directory: every file counts
  return TEST_FILE_RE.test(posix);
}

/** The directories of the repo that hold test files, derived trees excluded.
 *  Pure over the file list — the test injects fixtures instead of reading the disk. */
export function testDirs(fileList, { derived = DERIVED_DIRS } = {}) {
  const dirs = new Set();
  for (const rel of fileList) {
    const posix = String(rel).replace(/\\/g, "/");
    const top = posix.split("/")[0];
    if (!top || top.includes(".")) continue; // a file at the root, not a directory
    if (derived.has(top)) continue; // the derived mirrors — tested at the source
    if (isTestFile(posix)) dirs.add(top);
  }
  return [...dirs].sort();
}

/** Every file under the repo root, relative and posix-separated. */
function repoFiles(root) {
  const out = [];
  const walk = (dir, prefix) => {
    let entries;
    try {
      entries = readdirSync(dir, { withFileTypes: true });
    } catch {
      return;
    }
    for (const entry of entries) {
      if (entry.name === ".git" || entry.name === "node_modules") continue;
      const rel = prefix ? `${prefix}/${entry.name}` : entry.name;
      if (entry.isDirectory()) walk(join(dir, entry.name), rel);
      else out.push(rel);
    }
  };
  walk(root, "");
  return out;
}

function main() {
  const files = repoFiles(REPO_ROOT);
  const dirs = testDirs(files);
  const skipped = [...DERIVED_DIRS].filter((d) =>
    files.some((f) => f.replace(/\\/g, "/").startsWith(`${d}/`) && isTestFile(f)),
  );
  process.stdout.write(
    `test: running ${dirs.length} source director${dirs.length === 1 ? "y" : "ies"} ` +
      `(${dirs.join(", ")})\n`,
  );
  if (skipped.length) {
    process.stdout.write(
      `test: ${skipped.join(", ")}/ skipped — the derived mirrors are tested at their source\n`,
    );
  }
  const res = spawnSync(process.execPath, ["--test", ...dirs], {
    cwd: REPO_ROOT,
    stdio: "inherit",
    windowsHide: true,
  });
  process.exit(res.status ?? 1);
}

if (fileURLToPath(import.meta.url) === process.argv[1]) {
  main();
}