/**
 * Tests for install-omp-agents.sh — the OMP agent-profile installer: initial
 * install, idempotent reinstall, stale-profile cleanup via the install
 * manifest, preservation of user-owned files, and missing/empty sources.
 * The real script is copied into a temp repository layout and run with bash
 * against a temp target directory; no mocks and no source-text assertions.
 * Run: node --test scripts/install-omp-agents.test.mjs
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const SCRIPT = fileURLToPath(new URL("./install-omp-agents.sh", import.meta.url));
const MANIFEST = ".specialist-omp-agents.manifest";
const dirs = [];

process.on("exit", () => {
  for (const dir of dirs) rmSync(dir, { recursive: true, force: true });
});

function tempDir(prefix) {
  const dir = mkdtempSync(join(tmpdir(), prefix));
  dirs.push(dir);
  return dir;
}

/**
 * Builds an isolated repo layout: <root>/scripts/install-omp-agents.sh and
 * <root>/omp/agents/<name>.md for each entry in `profiles`, plus a target
 * directory <root>/target. Omitting `profiles` leaves omp/agents absent;
 * passing {} creates the source directory but no profiles.
 */
function makeLayout(profiles) {
  const root = tempDir("omp-install-repo-");
  const target = join(root, "target");
  const scriptDir = join(root, "scripts");
  const sourceDir = join(root, "omp", "agents");
  mkdirSync(scriptDir, { recursive: true });
  writeFileSync(join(scriptDir, "install-omp-agents.sh"), readFileSync(SCRIPT, "utf8"));
  if (profiles !== undefined) {
    mkdirSync(sourceDir, { recursive: true });
    for (const [name, content] of Object.entries(profiles)) {
      writeFileSync(join(sourceDir, name), content);
    }
  }
  return { root, target, sourceDir };
}

function install(layout) {
  return spawnSync(
    "bash",
    ["scripts/install-omp-agents.sh", "target"],
    { cwd: layout.root, encoding: "utf8", windowsHide: true },
  );
}

function manifestEntries(target) {
  assert.equal(existsSync(join(target, MANIFEST)), true, "install manifest is missing");
  return readFileSync(join(target, MANIFEST), "utf8")
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean)
    .sort();
}

function markdownFiles(target) {
  if (!existsSync(target)) return [];
  return readdirSync(target).filter((name) => name.endsWith(".md")).sort();
}

function assertNoProfilesDiagnosis(result) {
  assert.notEqual(result.status, 0, "installer must fail for a missing/empty source");
  assert.match(
    result.stderr,
    /no .*profile|no agent profiles|source.*(missing|empty|no .*\.md)/i,
    "stderr must explain that no profiles are available",
  );
}

test("install: initial install copies profiles and writes the manifest; rerun is idempotent", () => {
  const layout = makeLayout({
    "alpha.md": "# Alpha\n",
    "beta.md": "# Beta\n",
  });

  const first = install(layout);
  assert.equal(first.status, 0, first.stderr);
  assert.deepEqual(markdownFiles(layout.target), ["alpha.md", "beta.md"]);
  assert.equal(readFileSync(join(layout.target, "alpha.md"), "utf8"), "# Alpha\n");
  assert.equal(readFileSync(join(layout.target, "beta.md"), "utf8"), "# Beta\n");
  assert.deepEqual(manifestEntries(layout.target), ["alpha.md", "beta.md"]);

  const second = install(layout);
  assert.equal(second.status, 0, second.stderr);
  assert.deepEqual(markdownFiles(layout.target), ["alpha.md", "beta.md"]);
  assert.equal(readFileSync(join(layout.target, "alpha.md"), "utf8"), "# Alpha\n");
  assert.equal(readFileSync(join(layout.target, "beta.md"), "utf8"), "# Beta\n");
  assert.deepEqual(manifestEntries(layout.target), ["alpha.md", "beta.md"]);
});

test("install: stale profile from the previous manifest is removed, user files are kept", () => {
  const layout = makeLayout({
    "alpha.md": "# Alpha\n",
    "beta.md": "# Beta\n",
  });
  assert.equal(install(layout).status, 0);
  writeFileSync(join(layout.target, "user-notes.md"), "# Mine\n");
  rmSync(join(layout.sourceDir, "beta.md"));

  const result = install(layout);
  assert.equal(result.status, 0, result.stderr);
  assert.equal(existsSync(join(layout.target, "beta.md")), false);
  assert.equal(readFileSync(join(layout.target, "alpha.md"), "utf8"), "# Alpha\n");
  assert.equal(readFileSync(join(layout.target, "user-notes.md"), "utf8"), "# Mine\n");
  assert.deepEqual(manifestEntries(layout.target), ["alpha.md"]);
});

test("install: missing source directory fails with a diagnosis and installs no bogus *.md", () => {
  const layout = makeLayout(undefined);

  const result = install(layout);

  assertNoProfilesDiagnosis(result);
  assert.deepEqual(markdownFiles(layout.target), []);
});

test("install: empty source directory fails with a diagnosis and installs no bogus *.md", () => {
  const layout = makeLayout({});

  const result = install(layout);

  assertNoProfilesDiagnosis(result);
  assert.deepEqual(markdownFiles(layout.target), []);
});
