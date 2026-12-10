/**
 * Tests for kb-gate-core.mjs — the two-stage (stat-gated) index reconcile shared by
 * the Stop gates and git-watch.
 * Run: node --test hooks/lib/kb-gate-core.test.mjs
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, rmSync, statSync, unlinkSync, utimesSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { computeHash, writeIndex } from "../../skills/kb-index/scripts/lib/kb-fs.mjs";
import { digestStaleness, gateMessage, indexStaleness, isStopPayload, stalenessDetail } from "./kb-gate-core.mjs";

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

test("indexStaleness: in sync → null; no index → null", () => {
  const p = project({ "docs/a.md": "# A\n" });
  indexTo(p);
  assert.equal(indexStaleness(p.dir), null);
  assert.equal(indexStaleness(p.dir), null); // second call — the stat gate agrees
  assert.equal(indexStaleness(p.dir), null); // and a third — cheap, no full re-read
});

test("indexStaleness: an edited, an added and a deleted document are named", () => {
  const p = project({ "docs/a.md": "# A\n", "docs/b.md": "# B\n", "docs/gone.md": "# G\n" });
  indexTo(p);

  writeFileSync(join(p.dir, "docs", "a.md"), "# A changed\n");
  const added = join(p.dir, "docs", "new.md");
  writeFileSync(added, "# New\n");
  unlinkSync(join(p.dir, "docs", "gone.md"));

  const verdict = indexStaleness(p.dir);
  assert.ok(verdict, "stale after edits");
  assert.deepEqual(verdict.changed, ["docs/a.md"]);
  assert.deepEqual(verdict.added, ["docs/new.md"]);
  assert.deepEqual(verdict.missing, ["docs/gone.md"]);
});

test("indexStaleness: an mtime-only touch re-hashes and stays honest (content same → null)", () => {
  const p = project({ "docs/a.md": "# A\n" });
  indexTo(p);
  // Same content, same size, bumped mtime — the stat gate misses, the hash catches it.
  const next = Date.now() / 1000 + 60;
  utimesSync(join(p.dir, "docs", "a.md"), next, next);
  assert.equal(indexStaleness(p.dir), null);
});

test("indexStaleness: the excluded files never count — a stub may drift, appear, vanish", () => {
  const p = project({
    "docs/a.md": "# A\n",
    "docs/context/source-briefs/b.md": "# B\n",
  });
  indexTo(p);
  requireIn(p.dir, [], ["**/source-briefs/**"]);
  const listed = () => [
    "docs/a.md",
    "docs/context/source-briefs/b.md",
    "docs/context/source-briefs/new.md",
  ];

  writeFileSync(join(p.dir, "docs", "context", "source-briefs", "b.md"), "# B changed\n");
  writeFileSync(join(p.dir, "docs", "context", "source-briefs", "new.md"), "# New\n");
  assert.equal(indexStaleness(p.dir), null, "a drifted stub is invisible (the fallback corpus)");
  assert.equal(indexStaleness(p.dir, listed()), null, "a drifted stub is invisible (the adapters' ready list)");

  unlinkSync(join(p.dir, "docs", "context", "source-briefs", "b.md"));
  assert.equal(indexStaleness(p.dir, listed()), null, "a vanished stub is not 'removed'");

  writeFileSync(join(p.dir, "docs", "a.md"), "# A changed\n");
  const verdict = indexStaleness(p.dir, listed());
  assert.ok(verdict, "an included change is still named");
  assert.deepEqual(verdict.changed, ["docs/a.md"]);
  assert.deepEqual(verdict.added, []);
  assert.deepEqual(verdict.missing, []);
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
  assert.match(message, /node "CLI" digest "<document>"/);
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
