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
 * So: find every test file outside the derived trees and hand those to
 * `node --test`. The files are discovered, not hardcoded — a test file in a new
 * top-level directory is picked up without editing this script, and a directory
 * nobody tests is not passed on. The printed list is the audit trail: what ran,
 * and what did not.
 *
 * The files are passed EXPLICITLY, not as directories: a directory argument is
 * version-dependent — Node 18 and 22 read a bare "hooks" as a file and fail with
 * "Cannot find module", and only a path with a trailing separator is searched.
 * An explicit file list is the one form every supported Node version runs.
 *
 * The runner is not in that list: node's convention makes a file named `test.mjs` a
 * test file, so the runner would run itself — and the runner runs `node --test`
 * again. Node 22+ skips the nested run with a warning; Node 18 has no such guard
 * and forks a new run per level until the job times out. The runner excludes itself,
 * and the child it spawns carries a marker, so even a manual `node --test
 * scripts/test.mjs` stays one level deep.
 *
 * Exit code: the test run's own (0 = all green, non-zero = failures).
 * Run: node scripts/test.mjs
 */
import { spawnSync } from "node:child_process";
import { readdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { join, relative } from "node:path";

const REPO_ROOT = fileURLToPath(new URL("..", import.meta.url)); // this file sits in <root>/scripts/

/** This file, relative to the repo root — the runner never runs itself. */
const SELF_REL = relative(REPO_ROOT, fileURLToPath(import.meta.url)).replace(/\\/g, "/");

/** The derived trees: the role plugins, rebuilt from skills/ by the compliance gate.
 *  Their test files are copies — they are tested at the source, not here. */
const DERIVED_DIRS = new Set(["roles"]);

/**
 * The test-file naming convention of node's test runner (the .mjs/.js/.cjs forms):
 * a file named `test`, a file named `test-*`, a file whose name ends with
 * `.test`/`-test`/`_test`, and any file inside a directory named `test`.
 * The convention is node's, so the discovery here and the run below agree on what
 * a test file is.
 */
const TEST_FILE_RE = /(^|[\\/])(?:test(?:-[^\\/]*)?|[^\\/]*[.\-_](?:test|spec))\.[cm]?js$/i;

/** True when the path names a file node's test runner would execute. */
export function isTestFile(relPath) {
  const posix = String(relPath).replace(/\\/g, "/");
  if (posix.split("/").includes("test")) return true; // a `test/` directory: every file counts
  // Checker CLI wrappers are `check-<artifact>.mjs`; one whose artifact name ends in
  // `-spec` (check-repo-spec.mjs) accidentally matches node's `-spec.mjs` test-file
  // convention. A non-`.test.mjs` checker is a tool, never a test file.
  if (/(^|\/)check-[^/]*\.mjs$/i.test(posix) && !/\.test\.mjs$/i.test(posix)) return false;
  return TEST_FILE_RE.test(posix);
}

/**
 * The test files of the repository — the arguments of `node --test`. The derived
 * trees are excluded. Pure over the file list — the test injects fixtures instead
 * of reading the disk.
 * @param {string[]} fileList every file of the repository, relative
 * @param {{derived?: Set<string>}} [options]
 * @returns {string[]} the posix paths of the test files, sorted
 */
export function testFiles(fileList, { derived = DERIVED_DIRS, self = SELF_REL } = {}) {
  const out = [];
  for (const rel of fileList) {
    const posix = String(rel).replace(/\\/g, "/");
    if (!posix) continue;
    const top = posix.split("/")[0];
    if (derived.has(top)) continue; // the derived mirrors — tested at the source
    if (self && posix === self) continue; // the runner never runs itself
    if (isTestFile(posix)) out.push(posix);
  }
  return out.sort();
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
      const rel = prefix ? prefix + "/" + entry.name : entry.name;
      if (entry.isDirectory()) walk(join(dir, entry.name), rel);
      else out.push(rel);
    }
  };
  walk(root, "");
  return out;
}

function main() {
  const files = repoFiles(REPO_ROOT);
  const targets = testFiles(files);
  const skipped = [...DERIVED_DIRS].filter((d) =>
    files.some((f) => f.replace(/\\/g, "/").startsWith(d + "/") && isTestFile(f)),
  );
  const dirs = [...new Set(targets.map((t) => t.split("/")[0]))];
  process.stdout.write(
    "test: running " +
      targets.length +
      " test files from " +
      dirs.length +
      " source director" +
      (dirs.length === 1 ? "y" : "ies") +
      " (" +
      dirs.join(", ") +
      ")\n",
  );
  if (skipped.length) {
    process.stdout.write(
      "test: " + skipped.join(", ") + "/ skipped — the derived mirrors are tested at their source\n",
    );
  }
  process.stdout.write("test: " + SELF_REL + " skipped — the runner does not run itself\n");
  const res = spawnSync(process.execPath, ["--test", ...targets], {
    cwd: REPO_ROOT,
    stdio: "inherit",
    windowsHide: true,
    // The marker stops the nesting at the first level: even a manual
    // `node --test scripts/test.mjs` spawns one run, not one run per level.
    env: { ...process.env, SPECIALIST_TEST_RUNNER_CHILD: "1" },
  });
  process.exit(res.status ?? 1);
}

// The marker means this module was loaded by a run the runner itself started (or by
// `node --test` on this very file): the run has already happened — start no second.
if (fileURLToPath(import.meta.url) === process.argv[1] && !process.env.SPECIALIST_TEST_RUNNER_CHILD) {
  main();
}
