/**
 * Tests for kb-fs.mjs — the file and git layer of the kb-index skill.
 * Run: node --test skills/kb-index/scripts/lib/kb-fs.test.mjs
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, sep } from "node:path";
import { currentBranch, gitChangeDates, listMarkdownFiles, readDoc, computeHash, readConfig, readDigest, digestVerdict, readEntities, readIndex, readIndexMeta, readLinkPass, readSections, writeEntities, writeIndex, writeLinkPass, writeMaps } from "./kb-fs.mjs";

const dirs = [];
process.on("exit", () => {
  for (const d of dirs) rmSync(d, { recursive: true, force: true });
});

/** Temp project dir; files are created by path ("/"-separated keys). */
function project(files = {}) {
  const dir = mkdtempSync(join(tmpdir(), "kb-fs-"));
  dirs.push(dir);
  for (const [rel, content] of Object.entries(files)) {
    const abs = join(dir, ...rel.split("/"));
    mkdirSync(dirname(abs), { recursive: true });
    writeFileSync(abs, content);
  }
  return dir;
}

test("file list: without git — a filesystem walk, service directories are skipped", () => {
  const dir = project({
    "a.md": "# a",
    "docs/b.md": "# b",
    "node_modules/c.md": "# c",
    ".kbindex/d.md": "# d",
    "notes.txt": "text",
  });
  assert.deepEqual(listMarkdownFiles(dir), ["a.md", "docs/b.md"]);
});

test("file list: non-ASCII and spaces in names", () => {
  const dir = project({ "docs/Café notes 2026.md": "# x", "r&d/a.md": "# y" });
  assert.deepEqual(listMarkdownFiles(dir), ["docs/Café notes 2026.md", "r&d/a.md"]);
});

test("file list: the git branch preserves non-ASCII and spaces", () => {
  const dir = project({ "docs/Café notes 2026.md": "# x", "r&d/a.md": "# y", "skip.txt": "t" });
  execFileSync("git", ["init", "-q"], { cwd: dir });
  execFileSync("git", ["add", "-A"], { cwd: dir });
  assert.deepEqual(listMarkdownFiles(dir), ["docs/Café notes 2026.md", "r&d/a.md"]);
});

test("currentBranch: the branch, HEAD when detached, null without git", () => {
  const dir = gitProject({ "docs/a.md": "# A\n" });
  const branch = currentBranch(dir);
  assert.ok(branch && branch !== "HEAD", `a branch name, got ${branch}`);
  execFileSync("git", ["checkout", "-q", "-b", "feat/x"], { cwd: dir });
  assert.equal(currentBranch(dir), "feat/x");
  execFileSync("git", ["checkout", "-q", "--detach"], { cwd: dir });
  assert.equal(currentBranch(dir), "HEAD");
  assert.equal(currentBranch(project({ "docs/a.md": "# A\n" })), null);
});

test("hash: same content — same hash, different content — different hash", () => {
  assert.equal(computeHash("text"), computeHash("text"));
  assert.notEqual(computeHash("text"), computeHash("text2"));
  assert.match(computeHash("x"), /^[0-9a-f]{40}$/);
});

test("doc read: a missing file — an empty string", () => {
  const dir = project({ "a.md": "# a" });
  assert.equal(readDoc(dir, "a.md"), "# a");
  assert.equal(readDoc(dir, "missing.md"), "");
});

test("index: a write/read round-trip, missing — null", () => {
  const dir = project({ "a.md": "# a" });
  assert.equal(readIndex(dir), null);
  writeIndex(dir, [{ path: "a.md", id: "X" }]);
  assert.deepEqual(readIndex(dir), [{ path: "a.md", id: "X" }]);
});

/** console.error captured around a sync thunk — the discard warnings go to stderr. */
function captureWarns(fn) {
  const lines = [];
  const original = console.error;
  console.error = (...args) => lines.push(args.join(" "));
  try {
    return { lines, result: fn() };
  } finally {
    console.error = original;
  }
}

test("a foreign schema reads as no index — one warning, then writeIndex rebuilds it", () => {
  const dir = project({
    "a.md": "# a",
    ".kbindex/index.json": JSON.stringify({ schema: 2, records: [{ path: "a.md" }] }),
  });
  const first = captureWarns(() => readIndex(dir));
  assert.equal(first.result, null);
  assert.equal(first.lines.filter((l) => l.includes("foreign index schema discarded")).length, 1);

  // once per project per process: the next read of the same index stays silent
  const second = captureWarns(() => readIndex(dir));
  assert.equal(second.result, null);
  assert.deepEqual(second.lines, []);

  // and the rebuild restores trust
  writeIndex(dir, [{ path: "a.md", id: "X" }]);
  assert.deepEqual(readIndex(dir), [{ path: "a.md", id: "X" }]);
});

test("an index without the schema marker is foreign too", () => {
  const dir = project({
    "a.md": "# a",
    ".kbindex/index.json": JSON.stringify({ records: [{ path: "a.md" }] }),
  });
  const { lines, result } = captureWarns(() => readIndex(dir));
  assert.equal(result, null);
  assert.equal(lines.filter((l) => l.includes("foreign index schema discarded")).length, 1);
});

test("a corrupt index.json is discarded with a warning — a rebuildable artifact, not silence", () => {
  const dir = project({ "a.md": "# a", ".kbindex/index.json": "{ not json" });
  const { lines, result } = captureWarns(() => readIndex(dir));
  assert.equal(result, null);
  assert.equal(lines.filter((l) => l.includes("corrupt index discarded")).length, 1);
});

test("an index over the read cap reads as missing and warns; under the cap it is trusted", () => {
  const dir = project({ "a.md": "# a" });
  writeIndex(dir, [{ path: "a.md", id: "X" }]);
  const { lines, result } = captureWarns(() => readIndexMeta(dir, { maxBytes: 8 }));
  assert.equal(result, null);
  assert.equal(lines.filter((l) => l.includes("oversized index discarded")).length, 1);
  // the real (default) cap is untouched — the same file reads fine without the option
  assert.deepEqual(readIndex(dir), [{ path: "a.md", id: "X" }]);
});

test("a document over the read cap reads as missing and warns; the default cap is untouched", () => {
  const body = `# ${"x".repeat(64)}`;
  const dir = project({ "a.md": "# a", "docs/big.md": body });
  const { lines } = captureWarns(() => assert.equal(readDoc(dir, "docs/big.md", { maxBytes: 8 }), ""));
  assert.equal(lines.filter((l) => l.includes("oversized document read as missing")).length, 1);
  assert.equal(readDoc(dir, "docs/big.md"), body);
  assert.equal(readDoc(dir, "missing.md"), "");
});

test("sections.json gets the same verdict as the index — a foreign schema reads as none", () => {
  const dir = project({
    "a.md": "# a",
    ".kbindex/sections.json": JSON.stringify({ schema: 9, docs: [] }),
  });
  const { lines, result } = captureWarns(() => readSections(dir));
  assert.equal(result, null);
  assert.equal(lines.filter((l) => l.includes("foreign sections schema discarded")).length, 1);
});

test("entities.json: a corrupt artifact is discarded with one warning, then stays silent", () => {
  const dir = project({ "a.md": "# a", ".kbindex/entities.json": "{ not json" });
  const first = captureWarns(() => readEntities(dir));
  assert.equal(first.result, null);
  assert.equal(first.lines.filter((l) => l.includes("corrupt entities artifact discarded")).length, 1);
  const second = captureWarns(() => readEntities(dir));
  assert.equal(second.result, null);
  assert.deepEqual(second.lines, []);
});

test("entities.json: a foreign schema reads as none; an oversized artifact is discarded and warns", () => {
  const foreign = project({
    "a.md": "# a",
    ".kbindex/entities.json": JSON.stringify({ schema: 9, entities: [] }),
  });
  const bad = captureWarns(() => readEntities(foreign));
  assert.equal(bad.result, null);
  assert.equal(bad.lines.filter((l) => l.includes("foreign entities schema discarded")).length, 1);

  const dir = project({ "a.md": "# a" });
  const entities = [{ entity: "ADR-001", kind: "code", documents: [{ path: "a.md", line: 2 }] }];
  writeEntities(dir, entities, ["a.md"]);
  const over = captureWarns(() => readEntities(dir, { maxBytes: 8 }));
  assert.equal(over.result, null);
  assert.equal(over.lines.filter((l) => l.includes("oversized entities artifact discarded")).length, 1);
  const ok = readEntities(dir);
  assert.deepEqual(ok.entities, entities);
  assert.deepEqual(ok.scanned, ["a.md"]);
});

test("maps: written following the path mirror, the root goes to maps/INDEX.md", () => {
  const dir = project({ "a.md": "# a" });
  const maps = new Map([["", "# .\n"], ["docs/req", "# docs/req\n"]]);
  writeMaps(dir, maps);
  assert.equal(readDoc(dir, ".kbindex/maps/INDEX.md"), "# .\n");
  assert.equal(readDoc(dir, ".kbindex/maps/docs/req/INDEX.md"), "# docs/req\n");
});

test("config: .kbindex.json is read, without it — the defaults", () => {
  const dir = project();
  assert.deepEqual(readConfig(dir), {
    roots: [],
    include: [],
    exclude: [],
    digestRequired: [],
    conventions: [],
    baseBranches: [],
    derived: [],
    gistMaxChars: 120,
    knowledgeMap: "docs/KNOWLEDGE-MAP.md",
    knowledgeGraph: "docs/KNOWLEDGE-MAP.html",
    linkPass: "report",
    docTypes: [],
    statuses: [],
    entityFields: ["source", "origin"],
    bodySearch: true,
  });
  writeFileSync(
    join(dir, ".kbindex.json"),
    JSON.stringify({
      roots: ["docs"],
      exclude: ["**/source-briefs/**"],
      digestRequired: ["docs/*.md"],
      conventions: ["meta/**", "templates/**"],
      gistMaxChars: 80,
    }),
  );
  const config = readConfig(dir);
  assert.deepEqual(config.roots, ["docs"]);
  assert.deepEqual(config.exclude, ["**/source-briefs/**"]);
  assert.deepEqual(config.digestRequired, ["docs/*.md"]);
  assert.deepEqual(config.conventions, ["meta/**", "templates/**"]);
  assert.equal(config.gistMaxChars, 80);
  assert.equal(config.bodySearch, true);

  writeFileSync(join(dir, ".kbindex.json"), JSON.stringify({ baseBranches: ["main", 5] }));
  assert.deepEqual(readConfig(dir).baseBranches, ["main", "5"]);
});

test("index: the directory ignores itself", () => {
  const dir = project({ "a.md": "# a" });
  writeIndex(dir, [{ path: "a.md", id: "X" }]);
  assert.equal(readDoc(dir, ".kbindex/.gitignore").trim(), "*");
});

test("readDigest: the live verdict — fresh over the file, none for a missing file", () => {
  const body = "# Point\n\n## Scope\nVehicles under 3.5 t only.";
  const doc = [
    "---",
    "digest:",
    '  - "Serves light vehicles. [§Scope]"',
    `digest-of: ${computeHash(body)}`,
    "---",
    body,
  ].join("\n");
  const dir = project({ "docs/a.md": doc });
  const fresh = readDigest(dir, "docs/a.md");
  assert.equal(fresh.state, "fresh");
  assert.equal(fresh.bodyHash, computeHash(body));
  assert.deepEqual(fresh.digest, ["Serves light vehicles. [§Scope]"]);
  assert.deepEqual(fresh.issues, []);

  const stale = readDigest(dir, "docs/missing.md");
  assert.equal(stale.state, "none");
  assert.equal(stale.digestOf, "");
  assert.deepEqual(stale.digest, []);
});

test("digestVerdict: a matching record is trusted, a suspect file is re-read", () => {
  const body = "# Point\n\n## Scope\nVehicles under 3.5 t only.";
  const doc = [
    "---",
    "digest:",
    '  - "Serves light vehicles. [§Scope]"',
    `digest-of: ${computeHash(body)}`,
    "---",
    body,
  ].join("\n");
  const dir = project({ "docs/a.md": doc });

  // no record at all — the file is read
  assert.equal(digestVerdict(dir, "docs/a.md", null).state, "fresh");

  // a record whose mtime and size match — trusted, its four fields are the verdict
  const stat = statSync(join(dir, "docs", "a.md"));
  const record = {
    path: "docs/a.md",
    digest: ["Serves light vehicles. [§Scope]"],
    digestOf: computeHash(body),
    bodyHash: computeHash(body),
    digestIssues: [],
    mtime: stat.mtimeMs,
    bytes: stat.size,
  };
  assert.equal(digestVerdict(dir, "docs/a.md", record).state, "fresh");

  // a shape-2 record without the digest fields — re-read, not trusted (trusting
  // it would read "none" from the missing fields)
  const shape2 = { mtime: stat.mtimeMs, bytes: stat.size };
  assert.equal(digestVerdict(dir, "docs/a.md", shape2).state, "fresh");

  // the file changed after the build — the record is a suspect
  writeFileSync(join(dir, "docs", "a.md"), `${doc}\nappended`);
  assert.equal(digestVerdict(dir, "docs/a.md", record).state, "stale");
});

/** The local calendar day of a timestamp — the reading the helper itself uses. */
const localDay = (ms) => {
  const d = new Date(ms);
  const pad = (n) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
};

/** One commit of everything in the working tree. Identity and signing are pinned
 *  with `-c` flags; the date rides the commit's environment — no global
 *  configuration is read or changed. */
function commitAll(dir, message, date) {
  execFileSync("git", ["add", "-A"], { cwd: dir });
  const args = [
    "-c", "user.name=test",
    "-c", "user.email=test@example.test",
    "-c", "commit.gpgsign=false",
    "commit", "-q", "-m", message,
  ];
  const env = date ? { GIT_AUTHOR_DATE: date, GIT_COMMITTER_DATE: date } : {};
  execFileSync("git", args, { cwd: dir, env: { ...process.env, ...env } });
}

/** A temp directory with `git init` and one commit dated through the commit's environment. */
function gitProject(files = {}, date = "2026-06-01T10:00:00") {
  const dir = project(files);
  execFileSync("git", ["init", "-q"], { cwd: dir });
  commitAll(dir, "init", date);
  return dir;
}

test("gitChangeDates: a backdated commit and a fresh mtime — the author date wins", () => {
  const dir = gitProject({ "docs/a.md": "# a" }, "2026-06-01T10:00:00");
  const { source, reason, dates } = gitChangeDates(dir, ["docs/a.md"]);
  assert.equal(source, "git");
  assert.equal(reason, "");
  assert.equal(dates.get("docs/a.md"), "2026-06-01");
});

test("gitChangeDates: an amend moves the committer date — the author date stays", () => {
  const dir = gitProject({ "docs/a.md": "# a" }, "2026-06-01T10:00:00");
  execFileSync(
    "git",
    ["-c", "user.name=test", "-c", "user.email=test@example.test", "commit", "-q", "--amend", "--no-edit"],
    { cwd: dir, env: { ...process.env, GIT_COMMITTER_DATE: "2030-01-01T10:00:00" } },
  );
  const { dates } = gitChangeDates(dir, ["docs/a.md"]);
  assert.equal(dates.get("docs/a.md"), "2026-06-01");
});

test("gitChangeDates: the project is a subdirectory of its repository — keys are project-relative", () => {
  const outer = project();
  execFileSync("git", ["init", "-q"], { cwd: outer });
  mkdirSync(join(outer, "sub", "docs"), { recursive: true });
  writeFileSync(join(outer, "sub", "docs", "a.md"), "# a");
  commitAll(outer, "init", "2026-07-15T10:00:00");
  const { source, dates } = gitChangeDates(join(outer, "sub"), ["docs/a.md"]);
  assert.equal(source, "git");
  assert.equal(dates.get("docs/a.md"), "2026-07-15");
});

test("gitChangeDates: a Cyrillic path and a path with a space are found, unquoted", () => {
  const dir = gitProject({ "docs/ру/файл.md": "# ф", "docs/with space/a.md": "# a" }, "2026-05-05T10:00:00");
  const { source, dates } = gitChangeDates(dir, ["docs/ру/файл.md", "docs/with space/a.md"]);
  assert.equal(source, "git");
  assert.equal(dates.get("docs/ру/файл.md"), "2026-05-05");
  assert.equal(dates.get("docs/with space/a.md"), "2026-05-05");
});

test("gitChangeDates: a later commit over another document does not move the first one", () => {
  const dir = gitProject({ "docs/a.md": "# a" }, "2026-06-01T10:00:00");
  writeFileSync(join(dir, "docs", "b.md"), "# b");
  commitAll(dir, "second", "2026-11-15T10:00:00");
  const { dates } = gitChangeDates(dir, ["docs/a.md", "docs/b.md"]);
  assert.equal(dates.get("docs/a.md"), "2026-06-01");
  assert.equal(dates.get("docs/b.md"), "2026-11-15");
});

test("gitChangeDates: an uncommitted change and an untracked file — the local day of the edit", () => {
  const dir = gitProject({ "docs/a.md": "# a" }, "2026-06-01T10:00:00");
  writeFileSync(join(dir, "docs", "a.md"), "# edited");
  writeFileSync(join(dir, "docs", "new.md"), "# new");
  const { source, dates } = gitChangeDates(dir, ["docs/a.md", "docs/new.md"]);
  assert.equal(source, "git");
  assert.equal(dates.get("docs/a.md"), localDay(statSync(join(dir, "docs", "a.md")).mtimeMs));
  assert.equal(dates.get("docs/new.md"), localDay(statSync(join(dir, "docs", "new.md")).mtimeMs));
});

test("gitChangeDates: a plain directory — none, the repository is missing", () => {
  const dir = project({ "docs/a.md": "# a" });
  const { source, reason, dates } = gitChangeDates(dir, ["docs/a.md"]);
  assert.equal(source, "none");
  assert.match(reason, /not a git repository/);
  assert.equal(dates.size, 0);
});

test("gitChangeDates: a repository without commits — none", () => {
  const dir = project({ "docs/a.md": "# a" });
  execFileSync("git", ["init", "-q"], { cwd: dir });
  const { source, dates } = gitChangeDates(dir, ["docs/a.md"]);
  assert.equal(source, "none");
  assert.equal(dates.size, 0);
});

test("gitChangeDates: a shallow clone — none, the history is not there", () => {
  const src = gitProject({ "docs/a.md": "# a" }, "2026-06-01T10:00:00");
  const dst = mkdtempSync(join(tmpdir(), "kb-fs-shallow-"));
  dirs.push(dst);
  execFileSync("git", ["clone", "-q", "--depth", "1", `file:///${src.split(sep).join("/")}`, dst]);
  const { source, reason, dates } = gitChangeDates(dst, ["docs/a.md"]);
  assert.equal(source, "none");
  assert.equal(reason, "shallow history");
  assert.equal(dates.size, 0);
});

test("gitChangeDates: an output over the budget — none; options.maxBuffer is honored", () => {
  const dir = gitProject({ "docs/a.md": "# a" }, "2026-06-01T10:00:00");
  const { source, reason, dates } = gitChangeDates(dir, ["docs/a.md"], { maxBuffer: 16 });
  assert.equal(source, "none");
  assert.match(reason, /history walk failed/);
  assert.equal(dates.size, 0);
});

test("gitChangeDates: an empty path list — an empty map without a spawn", () => {
  const dir = project({ "docs/a.md": "# a" }); // no git — a spawn would answer "not a git repository"
  const { source, reason, dates } = gitChangeDates(dir, []);
  assert.equal(source, "none");
  assert.equal(reason, "no paths to date");
  assert.equal(dates.size, 0);
});

test("config: derived is read as a list; a malformed value reads as empty", () => {
  const dir = project();
  assert.deepEqual(readConfig(dir).derived, []);
  writeFileSync(join(dir, ".kbindex.json"), JSON.stringify({ derived: ["roles/**", 5] }));
  assert.deepEqual(readConfig(dir).derived, ["roles/**", "5"]);
  writeFileSync(join(dir, ".kbindex.json"), JSON.stringify({ derived: "roles/**" }));
  assert.deepEqual(readConfig(dir).derived, []);
});

test("config: an unknown key warns once per project, a known one does not", () => {
  const dir = project();
  writeFileSync(join(dir, ".kbindex.json"), JSON.stringify({ derived: ["roles/**"], linkPassh: "enforce" }));
  const warnings = [];
  const original = console.error;
  console.error = (line) => warnings.push(String(line));
  try {
    readConfig(dir);
    readConfig(dir); // the second read stays silent — one line per project
  } finally {
    console.error = original;
  }
  assert.equal(warnings.length, 1);
  assert.match(warnings[0], /linkPassh/);
});

test("config: knowledgeMap defaults to docs/KNOWLEDGE-MAP.md; a malformed value keeps the default", () => {
  const dir = project();
  assert.equal(readConfig(dir).knowledgeMap, "docs/KNOWLEDGE-MAP.md");
  writeFileSync(join(dir, ".kbindex.json"), JSON.stringify({ knowledgeMap: "docs/MAP.md" }));
  assert.equal(readConfig(dir).knowledgeMap, "docs/MAP.md");
  writeFileSync(join(dir, ".kbindex.json"), JSON.stringify({ knowledgeMap: 42 }));
  assert.equal(readConfig(dir).knowledgeMap, "docs/KNOWLEDGE-MAP.md");
  writeFileSync(join(dir, ".kbindex.json"), JSON.stringify({ knowledgeMap: "" }));
  assert.equal(readConfig(dir).knowledgeMap, "docs/KNOWLEDGE-MAP.md");
});

test("link-pass ledger: written deterministically and read back; a missing or corrupt one reads as absent/corrupt", () => {
  const dir = project({ "docs/a.md": "# A" });
  writeLinkPass(dir, [
    { path: "docs/b.md", hash: "hb", proposals: ["docs/z.md", "docs/a.md"] },
    { path: "docs/a.md", hash: "ha", proposals: [] },
  ]);
  const file = join(dir, ".kbindex", "link-pass.json");
  const first = readFileSync(file, "utf8");
  assert.deepEqual(JSON.parse(first).entries.map((e) => e.path), ["docs/a.md", "docs/b.md"]);
  assert.deepEqual(JSON.parse(first).entries[1].proposals, ["docs/a.md", "docs/z.md"]);
  const read = readLinkPass(dir);
  assert.equal(read.corrupt, false);
  assert.equal(read.entries.get("docs/a.md").hash, "ha");

  writeLinkPass(dir, [
    { path: "docs/a.md", hash: "ha", proposals: [] },
    { path: "docs/b.md", hash: "hb", proposals: ["docs/z.md", "docs/a.md"] },
  ]);
  assert.equal(readFileSync(file, "utf8"), first); // byte-identical whatever the input order

  writeFileSync(file, "{not json");
  const broken = readLinkPass(dir);
  assert.equal(broken.corrupt, true);
  assert.equal(broken.entries.size, 0);

  const emptyDir = project();
  assert.equal(readLinkPass(emptyDir), null);
});

test("config: linkPass reads report or enforce; a malformed value keeps report", () => {
  const dir = project();
  assert.equal(readConfig(dir).linkPass, "report");
  writeFileSync(join(dir, ".kbindex.json"), JSON.stringify({ linkPass: "enforce" }));
  assert.equal(readConfig(dir).linkPass, "enforce");
  writeFileSync(join(dir, ".kbindex.json"), JSON.stringify({ linkPass: true }));
  assert.equal(readConfig(dir).linkPass, "report");
  writeFileSync(join(dir, ".kbindex.json"), JSON.stringify({ linkPass: "on" }));
  assert.equal(readConfig(dir).linkPass, "report");
});

test("config: docTypes and statuses read as lists; a malformed value reads as empty", () => {
  const dir = project();
  assert.deepEqual(readConfig(dir).docTypes, []);
  assert.deepEqual(readConfig(dir).statuses, []);
  writeFileSync(
    join(dir, ".kbindex.json"),
    JSON.stringify({ docTypes: ["spec", "design"], statuses: ["draft", "approved"] }),
  );
  assert.deepEqual(readConfig(dir).docTypes, ["spec", "design"]);
  assert.deepEqual(readConfig(dir).statuses, ["draft", "approved"]);
  writeFileSync(join(dir, ".kbindex.json"), JSON.stringify({ docTypes: "spec", statuses: 42 }));
  assert.deepEqual(readConfig(dir).docTypes, []);
  assert.deepEqual(readConfig(dir).statuses, []);
});
