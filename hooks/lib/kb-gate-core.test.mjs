/**
 * Tests for kb-gate-core.mjs — the two-stage (stat-gated) index reconcile shared by
 * the Stop gates and git-watch.
 * Run: node --test hooks/lib/kb-gate-core.test.mjs
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { computeHash, writeIndex, writeLinkPass } from "../../skills/kb-index/scripts/lib/kb-fs.mjs";
import { digestStaleness, gateMessage, gateScope, indexStaleness, isStopPayload, linkPassStaleness, stalenessDetail } from "./kb-gate-core.mjs";

const dirs = [];
process.on("exit", () => {
  for (const d of dirs) rmSync(d, { recursive: true, force: true });
});

/** Temp project with documents and an index built from the real file stats. */
function project(files = {}) {
  const dir = mkdtempSync(join(tmpdir(), "kb-gate-core-"));
  dirs.push(dir);
  const records = [];
  for (const [rel, content] of Object.entries(files)) {
    const abs = join(dir, ...rel.split("/"));
    mkdirSync(dirname(abs), { recursive: true });
    writeFileSync(abs, content);
    const stat = statSync(abs);
    records.push({
      path: rel,
      hash: computeHash(content),
      bytes: stat.size,
      mtime: stat.mtimeMs,
    });
  }
  return { dir, records };
}

function indexTo({ dir, records }) {
  writeIndex(dir, records, { config: "test" });
}

function requireIn(dir, patterns, exclude = []) {
  writeFileSync(join(dir, ".kbindex.json"), JSON.stringify({ digestRequired: patterns, exclude }));
}

/** A temp project that is a git repository with the given branch checked out. */
function gitProject(files = {}, branch = "main") {
  const p = project(files);
  execFileSync("git", ["init", "-q"], { cwd: p.dir });
  execFileSync("git", ["checkout", "-q", "-b", branch], { cwd: p.dir });
  return p;
}

const DIGEST_BODY = "# Point\n\n## Scope\nVehicles under 3.5 t only.";
const digestMd = (stamp) =>
  [
    "---",
    "digest:",
    '  - "Fact. [§Scope]"',
    ...(stamp ? [`digest-of: ${stamp}`] : []),
    "---",
    DIGEST_BODY,
  ].join("\n");

test("kb-gate-core re-exports the skill's divergence probe under its old name", async () => {
  const { indexDivergence } = await import("../../skills/kb-index/scripts/lib/kb-staleness.mjs");
  assert.equal(indexStaleness, indexDivergence);
});

test("stalenessDetail: counts, names, and the tail marker", () => {
  assert.equal(stalenessDetail([]), "0");
  assert.equal(stalenessDetail(["docs/a.md"]), "1 (docs/a.md)");
  assert.equal(stalenessDetail(["docs/a.md", "docs/b.md", "docs/c.md", "docs/d.md"]), "4 (docs/a.md, docs/b.md, docs/c.md, +1 more)");
});

// ---- the Stop-payload check: the hosts name the event differently ----

test("isStopPayload: Claude Code names every event — only the exact Stop name passes", () => {
  assert.equal(isStopPayload({ hook_event_name: "Stop" }, { eventRequired: true }), true);
  assert.equal(isStopPayload({ hook_event_name: "PreToolUse" }, { eventRequired: true }), false);
  assert.equal(isStopPayload({}, { eventRequired: true }), false, "an unnamed payload is a misroute on Claude Code");
  assert.equal(isStopPayload(undefined, { eventRequired: true }), false);
});

test("isStopPayload: Codex omits hook_event_name on Stop — the absent name is ours", () => {
  assert.equal(isStopPayload({}), true);
  assert.equal(isStopPayload({ stop_hook_active: false }), true);
  assert.equal(isStopPayload({ hook_event_name: "Stop" }), true, "a named Stop passes too");
  assert.equal(isStopPayload({ hook_event_name: "PreToolUse" }), false, "a named non-Stop is a misroute");
});

// ---- the digest half of the verdict ----

test("digestStaleness: no digestRequired → null; no index → null", () => {
  const p = project({ "docs/a.md": digestMd(computeHash(DIGEST_BODY)) });
  indexTo(p);
  assert.equal(digestStaleness(p.dir, ["docs/a.md"]), null); // no configuration — untouched

  const q = project({ "docs/a.md": digestMd(computeHash(DIGEST_BODY)) });
  requireIn(q.dir, ["docs/*.md"]);
  assert.equal(digestStaleness(q.dir, ["docs/a.md"]), null); // no index — nothing to trust
});

test("digestStaleness: a stale digest is named, an all-fresh corpus is null", () => {
  const p = project({
    "docs/fresh.md": digestMd(computeHash(DIGEST_BODY)),
    "docs/stale.md": digestMd("0".repeat(40)),
  });
  requireIn(p.dir, ["docs/*.md"]);
  indexTo(p); // records predate the digest fields — the files are re-read live

  const verdict = digestStaleness(p.dir, ["docs/fresh.md", "docs/stale.md"]);
  assert.deepEqual(verdict, [{ path: "docs/stale.md", state: "stale", issues: [] }]);

  const q = project({ "docs/a.md": digestMd(computeHash(DIGEST_BODY)) });
  requireIn(q.dir, ["docs/*.md"]);
  indexTo(q);
  assert.equal(digestStaleness(q.dir, ["docs/a.md"]), null);
});

test("digestStaleness: an excluded required path counts as below the contract", () => {
  const p = project({
    "docs/a.md": digestMd(computeHash(DIGEST_BODY)),
    "docs/source-briefs/b.md": "# B\n",
  });
  requireIn(p.dir, ["docs/*.md", "**/source-briefs/**"], ["**/source-briefs/**"]);
  indexTo(p);
  const verdict = digestStaleness(p.dir, ["docs/a.md", "docs/source-briefs/b.md"]);
  assert.deepEqual(verdict, [{ path: "docs/source-briefs/b.md", state: "excluded", issues: [] }]);
});

// ---- the one block ----

test("gateScope: no baseBranches — enforce, whatever the branch", () => {
  const p = gitProject({ "docs/a.md": "# A\n" }, "feat/x");
  assert.equal(gateScope(p.dir).enforce, true);
});

test("gateScope: a named base branch enforces, another branch does not", () => {
  const p = gitProject({ "docs/a.md": "# A\n" }, "feat/x");
  writeFileSync(join(p.dir, ".kbindex.json"), JSON.stringify({ baseBranches: ["main", "dev"] }));
  assert.deepEqual(gateScope(p.dir), { enforce: false, branch: "feat/x", baseBranches: ["main", "dev"] });
  execFileSync("git", ["checkout", "-q", "-b", "main"], { cwd: p.dir });
  assert.equal(gateScope(p.dir).enforce, true);
});

test("gateScope: no git and a detached HEAD enforce (fail-safe)", () => {
  const plain = project({ "docs/a.md": "# A\n" });
  writeFileSync(join(plain.dir, ".kbindex.json"), JSON.stringify({ baseBranches: ["main"] }));
  assert.equal(gateScope(plain.dir).enforce, true); // git cannot answer
  const p = gitProject({ "docs/a.md": "# A\n" }, "feat/x");
  writeFileSync(join(p.dir, ".kbindex.json"), JSON.stringify({ baseBranches: ["main"] }));
  execFileSync("git", ["add", "-A"], { cwd: p.dir });
  execFileSync("git", ["-c", "user.email=t@t", "-c", "user.name=t", "commit", "-q", "-m", "init"], { cwd: p.dir });
  execFileSync("git", ["checkout", "-q", "--detach"], { cwd: p.dir });
  assert.equal(gateScope(p.dir).enforce, true);
});

test("gateMessage: the index sentence stays byte-for-byte", () => {
  const staleness = { changed: ["docs/a.md"], added: [], missing: [] };
  const message = gateMessage({ staleness, digests: null }, "CLI", "DIR");
  assert.equal(
    message,
    'kb-index: documentation index is stale (changed: 1 (docs/a.md)). Rebuild it: node "CLI" build --project "DIR"',
  );
});

test("gateMessage: only digests — the message starts at the digest sentence", () => {
  const digests = [{ path: "docs/b.md", state: "stale", issues: [] }];
  const message = gateMessage({ staleness: null, digests }, "CLI", "DIR");
  assert.match(message, /^kb-index: digests below the contract: 1\n/);
  assert.match(message, /^ {2}docs\/b\.md — stale$/m);
  assert.match(message, /node "CLI" digest "<document>" --project "DIR"/);
  assert.match(message, /then rebuild once: node "CLI" build --project "DIR"/);
  assert.doesNotMatch(message, /documentation index is stale/);
});

test("gateMessage: both halves — the digest sentence before the rebuild command", () => {
  const staleness = { changed: ["docs/a.md"], added: [], missing: [] };
  const digests = [{ path: "docs/b.md", state: "unverified", issues: ["fact 1: no [§heading] anchor at the end"] }];
  const message = gateMessage({ staleness, digests }, "CLI", "DIR");
  const indexAt = message.indexOf("documentation index is stale");
  const digestAt = message.indexOf("digests below the contract: 1");
  const rebuildAt = message.indexOf("then rebuild once");
  assert.ok(indexAt !== -1);
  assert.ok(digestAt !== -1);
  assert.ok(rebuildAt !== -1);
  assert.ok(digestAt < rebuildAt);
  assert.match(message, /^ {2}docs\/b\.md — unverified$/m);
});

// ---- the gate's third half: an incomplete link pass on base branches ----

const passDoc = (id, body) => ["---", `id: ${id}`, "---", "", "## S", body].join("\n");

function passProject() {
  const p = project({
    "docs/a.md": passDoc("A-1", "pallet dock warehouse"),
    "docs/b.md": passDoc("B-1", "pallet dock storage"),
  });
  writeFileSync(join(p.dir, ".kbindex.json"), JSON.stringify({ linkPass: "enforce" }));
  indexTo(p); // an index built from the real file stats — the divergence probe trusts it
  return p;
}

test("link pass: linkPass enforce with a missing ledger entry names the count and the command", () => {
  const p = passProject();
  writeLinkPass(p.dir, [{ path: "docs/a.md", hash: p.records[0].hash, proposals: ["docs/b.md"] }]);
  const verdict = linkPassStaleness(p.dir);
  assert.equal(verdict.incomplete, 1);
  assert.deepEqual(verdict.unprocessed, ["docs/b.md"]);
  const message = gateMessage({ staleness: null, digests: null, linkPass: verdict }, "CLI", "DIR");
  assert.match(message, /link pass incomplete/i);
  assert.match(message, /node "CLI" pass --project "DIR"/);
});

test("link pass: a stale hash is incomplete; a fresh ledger with pending proposals is not", () => {
  const p = passProject();
  const [a, b] = p.records;
  writeLinkPass(p.dir, [
    { path: "docs/a.md", hash: "old", proposals: [] },
    { path: "docs/b.md", hash: b.hash, proposals: ["docs/a.md"] },
  ]);
  const verdict = linkPassStaleness(p.dir);
  assert.deepEqual(verdict.stale, ["docs/a.md"]);
  assert.equal(verdict.incomplete, 1);

  writeLinkPass(p.dir, [
    { path: "docs/a.md", hash: a.hash, proposals: [] },
    { path: "docs/b.md", hash: b.hash, proposals: ["docs/a.md"] },
  ]);
  assert.equal(linkPassStaleness(p.dir), null); // pending never fails
});

test("link pass: report, malformed, no ledger, broken ledger and a diverging index are all silence", () => {
  const p = passProject();
  const { dir } = p;
  writeLinkPass(dir, [{ path: "docs/a.md", hash: p.records[0].hash, proposals: [] }]);

  writeFileSync(join(dir, ".kbindex.json"), JSON.stringify({ linkPass: "report" }));
  assert.equal(linkPassStaleness(dir), null);
  writeFileSync(join(dir, ".kbindex.json"), JSON.stringify({ linkPass: "on" }));
  assert.equal(linkPassStaleness(dir), null);
  writeFileSync(join(dir, ".kbindex.json"), JSON.stringify({ linkPass: "enforce" }));

  rmSync(join(dir, ".kbindex", "link-pass.json"));
  assert.equal(linkPassStaleness(dir), null);
  writeFileSync(join(dir, ".kbindex", "link-pass.json"), "{broken");
  assert.equal(linkPassStaleness(dir), null);

  writeLinkPass(dir, [{ path: "docs/a.md", hash: p.records[0].hash, proposals: [] }]);
  writeFileSync(join(dir, "docs", "a.md"), passDoc("A-1", "edited body") + "\nmore\n");
  assert.equal(linkPassStaleness(dir), null); // stale index — the first half asks for a build
});
test("link pass: an already-computed staleness is reused — non-null short-circuits, null skips the recompute", () => {
  const p = passProject();
  writeLinkPass(p.dir, [
    { path: "docs/a.md", hash: p.records[0].hash, proposals: [] },
    { path: "docs/b.md", hash: "old", proposals: [] },
  ]);
  assert.equal(linkPassStaleness(p.dir).incomplete, 1); // omitted: computes as before

  // The adapter computed a diverging index: the link-pass half yields at once.
  assert.equal(
    linkPassStaleness(p.dir, undefined, { changed: ["docs/a.md"], added: [], missing: [] }),
    null,
  );

  // A null staleness (a fresh index per the adapter) is trusted — the divergence probe
  // does not run a second time even if the index would now diverge.
  const q = passProject();
  writeLinkPass(q.dir, [
    { path: "docs/a.md", hash: "old", proposals: [] },
    { path: "docs/b.md", hash: q.records[1].hash, proposals: [] },
  ]);
  writeFileSync(join(q.dir, "docs", "a.md"), passDoc("A-1", "edited body") + "\nmore\n");
  assert.equal(linkPassStaleness(q.dir), null); // self-computed divergence vetoes the verdict
  const trusted = linkPassStaleness(q.dir, undefined, null);
  assert.equal(trusted.incomplete, 1);
  assert.deepEqual(trusted.stale, ["docs/a.md"]);
});
