/**
 * CLI tests for codestyle.mjs — the freshness verdict and the readability scan.
 * Run: node --test skills/codestyle/scripts/codestyle.mjs.test.mjs
 *
 * The module is a CLI: importing it would run the command and exit the
 * process, so every case spawns it as a child. stdout and stderr stay raw
 * bytes — the CLI writes UTF-8 itself, and the bytes are the contract.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const scriptPath = fileURLToPath(new URL("./codestyle.mjs", import.meta.url));

const dirs = [];
process.on("exit", () => {
  for (const d of dirs) rmSync(d, { recursive: true, force: true });
});

/** A temp project directory; the files are keyed by their "/"-separated path. */
function project(files = {}) {
  const dir = mkdtempSync(join(tmpdir(), "codestyle-cli-"));
  dirs.push(dir);
  for (const [rel, content] of Object.entries(files)) {
    const abs = join(dir, ...rel.split("/"));
    mkdirSync(dirname(abs), { recursive: true });
    writeFileSync(abs, content);
  }
  return dir;
}

/** Spawn the CLI; stdout and stderr stay raw bytes, so the encoding is checkable. */
function cli(args) {
  return spawnSync(process.execPath, [scriptPath, ...args], {
    encoding: "buffer",
    windowsHide: true,
  });
}

test("help: the usage goes to stdout and the exit code is 0", () => {
  const res = cli(["help"]);
  assert.equal(res.status, 0);
  assert.equal(res.stderr.length, 0);
  const text = res.stdout.toString("utf8");
  assert.ok(text.includes("Usage: node codestyle.mjs <status|scan> [--project <dir>]"));
  // the bytes are written, not logged: exactly one trailing newline
  assert.equal(text.endsWith("\n"), true);
  assert.equal(text.endsWith("\n\n"), false);
});

test("help: the --help flag prints the same usage and exits 0", () => {
  const res = cli(["--help"]);
  assert.equal(res.status, 0);
  assert.equal(res.stderr.length, 0);
  assert.ok(res.stdout.toString("utf8").includes("Usage: node codestyle.mjs"));
});

test("an unknown command is a usage error: exit 2, the message on stderr", () => {
  const res = cli(["rebuild"]);
  assert.equal(res.status, 2);
  assert.equal(res.stdout.length, 0);
  const err = res.stderr.toString("utf8");
  assert.ok(err.includes('codestyle: unknown command "rebuild"'));
  assert.ok(err.includes("Usage: node codestyle.mjs"));
});

test("a bare invocation is a usage error: exit 2", () => {
  const res = cli([]);
  assert.equal(res.status, 2);
  assert.equal(res.stdout.length, 0);
  assert.ok(res.stderr.toString("utf8").includes("codestyle: unknown command (empty)"));
});

test("--project without a directory is a usage error: exit 2", () => {
  const res = cli(["status", "--project"]);
  assert.equal(res.status, 2);
  assert.equal(res.stdout.length, 0);
  assert.ok(res.stderr.toString("utf8").includes("codestyle: --project needs a directory"));
});

test("scan: the readability facts are one line of JSON on stdout", () => {
  const dir = project({
    "src/small.mjs": "export const a = 1;\n",
    "src/big.mjs": Array.from({ length: 601 }, (_, i) => "line " + i).join("\n"),
    "README.md": "# readme\n",
  });
  const res = cli(["scan", "--project", dir]);
  assert.equal(res.status, 0);
  assert.equal(res.stderr.length, 0);
  const text = res.stdout.toString("utf8");
  assert.equal(text.endsWith("\n"), true);
  assert.equal(text.endsWith("\n\n"), false);
  // the markdown file is not code — it is not counted
  assert.deepEqual(JSON.parse(text), {
    files: 2,
    largest: { file: "src/big.mjs", lines: 601 },
    oversized: [{ file: "src/big.mjs", lines: 601 }],
    limit: 500,
  });
});

test("scan: the stdout bytes are UTF-8 — a non-ASCII path is not mangled", () => {
  const dir = project({ "src/файл.mjs": "export const a = 1;\n" });
  const res = cli(["scan", "--project", dir]);
  assert.equal(res.status, 0);
  const expected = '{"files":1,"largest":{"file":"src/файл.mjs","lines":2},"oversized":[],"limit":500}\n';
  assert.deepEqual(res.stdout, Buffer.from(expected, "utf8"));
});

test("scan: a project with no code files reports zero files", () => {
  const res = cli(["scan", "--project", project({ "README.md": "# only docs\n" })]);
  assert.equal(res.status, 0);
  assert.deepEqual(JSON.parse(res.stdout.toString("utf8")), {
    files: 0,
    largest: null,
    oversized: [],
    limit: 500,
  });
});

test("status: a project without CODESTYLE.md is a missing document, exit 0", () => {
  const res = cli(["status", "--project", project({ "src/a.mjs": "export const a = 1;\n" })]);
  assert.equal(res.status, 0);
  assert.equal(res.stderr.length, 0);
  assert.equal(res.stdout.toString("utf8"), '{"doc":"missing"}\n');
});

test("status: a broken frontmatter is a broken document, exit 0", () => {
  const dir = project({ "CODESTYLE.md": "---\ncodestyle: 2\n---\n\nbody\n" });
  const res = cli(["status", "--project", dir]);
  assert.equal(res.status, 0);
  assert.equal(res.stderr.length, 0);
  assert.equal(res.stdout.toString("utf8"), '{"doc":"broken"}\n');
});

test("status: a valid document outside a git repository is an ok verdict, exit 0", () => {
  // the temp project is not a repository, so git cannot answer
  const dir = project({
    "CODESTYLE.md": "---\ncodestyle: 1\ngenerated: 2026-01-01\nbase: abc1234\n---\n\nbody\n",
  });
  const res = cli(["status", "--project", dir]);
  assert.equal(res.status, 0);
  assert.equal(res.stderr.length, 0);
  const verdict = JSON.parse(res.stdout.toString("utf8"));
  assert.equal(verdict.doc, "ok");
  assert.equal(verdict.git, false);
  assert.equal(verdict.stale, false);
  assert.equal(verdict.codeCommits, null);
  assert.equal(verdict.base, "abc1234");
  assert.equal(verdict.generated, "2026-01-01");
  assert.equal(typeof verdict.days, "number");
});
