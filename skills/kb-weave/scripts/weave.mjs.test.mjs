/**
 * Tests for skills/kb-weave/scripts/weave.mjs — the weave CLI.
 * Run: node --test skills/kb-weave/scripts/weave.mjs.test.mjs
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const HERE = dirname(fileURLToPath(import.meta.url));
const WEAVE = join(HERE, "weave.mjs");
const KB = join(HERE, "..", "..", "kb-index", "scripts", "kb.mjs");
const dirs = [];
process.on("exit", () => {
  for (const d of dirs) rmSync(d, { recursive: true, force: true });
});

function project(files = {}) {
  const dir = mkdtempSync(join(tmpdir(), "kb-weave-"));
  dirs.push(dir);
  for (const [rel, content] of Object.entries(files)) {
    const abs = join(dir, ...rel.split("/"));
    mkdirSync(dirname(abs), { recursive: true });
    writeFileSync(abs, content);
  }
  return dir;
}

const doc = (id, body) => ["---", `id: ${id}`, "---", "", "## S", body].join("\n");

function kb(dir, ...args) {
  return execFileSync(process.execPath, [KB, ...args, "--project", dir], { encoding: "utf8" });
}

function weave(dir, ...args) {
  return execFileSync(process.execPath, [WEAVE, ...args, "--project", dir], { encoding: "utf8" });
}

test("plan: without an index it answers not indexed, plans nothing and writes nothing", () => {
  const dir = project({ "docs/a.md": doc("A-1", "pallet dock") });
  const out = weave(dir, "plan");
  assert.match(out, /not indexed/i);
  assert.equal(existsSync(join(dir, ".kbindex")), false);
});

test("plan: batches cover every working-set document exactly once; mirrors and excluded stay out", () => {
  const files = {};
  for (let i = 0; i < 12; i++) files[`docs/topic/doc-${String(i).padStart(2, "0")}.md`] = doc(`D-${i}`, `pallet dock ${i}`);
  const body = doc("M-1", "mirror text");
  files["skills/m.md"] = body;
  files["roles/dev/skills/m.md"] = body;
  files["source-briefs/brief.md"] = doc("S-1", "secret text");
  const dir = project(files);
  writeFileSync(join(dir, ".kbindex.json"), JSON.stringify({ derived: ["roles/**"], exclude: ["**/source-briefs/**"] }));
  kb(dir, "build");
  const before = readFileSync(join(dir, ".kbindex", "index.json"), "utf8");
  const parsed = JSON.parse(weave(dir, "plan", "--json"));
  const paths = parsed.batches.flatMap((batch) => batch.documents.map((entry) => entry.path));
  assert.equal(paths.length, 13); // 12 topic docs + skills/m.md
  assert.equal(new Set(paths).size, 13);
  assert.ok(!paths.some((p) => p.startsWith("roles/") || p.startsWith("source-briefs/")));
  for (const batch of parsed.batches) {
    assert.ok(batch.documents.length >= 10 && batch.documents.length <= 20);
  }
  assert.equal(readFileSync(join(dir, ".kbindex", "index.json"), "utf8"), before); // writes nothing
});

test("plan: --limit bounds the run; a stale index plans nothing and says so", () => {
  const dir = project({ "docs/a.md": doc("A-1", "pallet dock"), "docs/b.md": doc("B-1", "pallet storage"), "docs/c.md": doc("C-1", "invoice") });
  kb(dir, "build");
  const limited = JSON.parse(weave(dir, "plan", "--limit", "2", "--json"));
  assert.equal(limited.documents, 2);
  writeFileSync(join(dir, "docs", "a.md"), doc("A-1", "edited body") + "\n");
  const stale = spawnSync(process.execPath, [WEAVE, "plan", "--project", dir], { encoding: "utf8" });
  assert.equal(stale.status, 0);
  assert.match(stale.stdout, /index is stale/);
  const staleJson = JSON.parse(weave(dir, "plan", "--json"));
  assert.deepEqual(staleJson.batches, []);
  assert.ok(staleJson.stale.changed >= 1);
});

test("plan: the text mode prints the batches and their sizes", () => {
  const dir = project({ "docs/a.md": doc("A-1", "pallet dock"), "docs/b.md": doc("B-1", "pallet storage") });
  kb(dir, "build");
  const out = weave(dir, "plan");
  assert.match(out, /kb-weave plan: 2 documents in 1 batch\(es\)/);
  assert.match(out, /batch 1 \(2 documents\)/);
  assert.match(out, /docs\/a\.md \[orphan\]/);
});

// ---- the decision ledger: accepted, rejected, and why ----

test("record: writes the ledger from a decisions file, hash from the index, document untouched", () => {
  const dir = project({
    "docs/a.md": doc("A-1", "pallet dock warehouse"),
    "docs/b.md": doc("B-1", "pallet dock storage"),
  });
  kb(dir, "build");
  const before = readFileSync(join(dir, "docs", "a.md"), "utf8");
  const decisions = join(dir, "decisions.json");
  writeFileSync(
    decisions,
    JSON.stringify({
      entries: [
        {
          path: "docs/a.md",
          accepted: [{ target: "docs/b.md", type: "related", reason: "shared pallet terms" }],
          rejected: [{ target: "docs/z.md", reason: "unrelated" }],
          metadata: { status: "approved" },
          bodyEdits: [{ kind: "related-block", summary: "add one link" }],
          digests: { authored: true },
        },
      ],
    }),
  );
  const out = weave(dir, "record", decisions);
  assert.match(out, /1 decision\(s\) recorded/);
  const ledger = JSON.parse(readFileSync(join(dir, ".kbindex", "weave-ledger.json"), "utf8"));
  const record = JSON.parse(readFileSync(join(dir, ".kbindex", "index.json"), "utf8")).records.find((r) => r.path === "docs/a.md");
  assert.equal(ledger.entries[0].hash, record.hash); // the index hash, not the caller's
  assert.equal(ledger.entries[0].accepted[0].type, "related");
  assert.equal(readFileSync(join(dir, "docs", "a.md"), "utf8"), before); // never touches a document
});

test("record: a second record at the same hash is byte-identical; decisions reads it back", () => {
  const dir = project({ "docs/a.md": doc("A-1", "pallet dock"), "docs/b.md": doc("B-1", "pallet storage") });
  kb(dir, "build");
  const decisions = join(dir, "decisions.json");
  writeFileSync(
    decisions,
    JSON.stringify({ entries: [{ path: "docs/a.md", rejected: [{ target: "docs/b.md", reason: "only lexical overlap" }] }] }),
  );
  weave(dir, "record", decisions);
  const first = readFileSync(join(dir, ".kbindex", "weave-ledger.json"), "utf8");
  weave(dir, "record", decisions);
  assert.equal(readFileSync(join(dir, ".kbindex", "weave-ledger.json"), "utf8"), first);

  const parsed = JSON.parse(weave(dir, "decisions", "--json"));
  assert.equal(parsed.entries.length, 1);
  assert.deepEqual(parsed.entries[0].rejected, [{ target: "docs/b.md", reason: "only lexical overlap" }]);
  const text = weave(dir, "decisions");
  assert.match(text, /docs\/a\.md — accepted 0, rejected 1/);
  assert.match(text, /- docs\/b\.md — only lexical overlap/);
});

test("record: a rejection removes the document from the plan while the hash is unchanged; a changed hash brings it back", () => {
  const dir = project({ "docs/a.md": doc("A-1", "pallet dock"), "docs/b.md": doc("B-1", "pallet storage") });
  kb(dir, "build");
  const decisions = join(dir, "decisions.json");
  writeFileSync(decisions, JSON.stringify({ entries: [{ path: "docs/a.md", rejected: [{ target: "docs/b.md", reason: "noise" }] }] }));
  weave(dir, "record", decisions);
  const plan = JSON.parse(weave(dir, "plan", "--json"));
  const paths = plan.batches.flatMap((batch) => batch.documents.map((entry) => entry.path));
  assert.ok(!paths.includes("docs/a.md"));
  assert.ok(paths.includes("docs/b.md"));

  writeFileSync(join(dir, "docs", "a.md"), doc("A-1", "pallet dock") + "\nmore text\n");
  kb(dir, "build");
  const again = JSON.parse(weave(dir, "plan", "--json"));
  const back = again.batches.flatMap((batch) => batch.documents.map((entry) => entry.path));
  assert.ok(back.includes("docs/a.md")); // the entry is stale now — back in the working set
});

test("record and decisions: a corrupt ledger reads as empty and is reported; unknown path is skipped", () => {
  const dir = project({ "docs/a.md": doc("A-1", "pallet dock") });
  kb(dir, "build");
  writeFileSync(join(dir, ".kbindex", "weave-ledger.json"), "{broken");
  const text = weave(dir, "decisions");
  assert.match(text, /unreadable/);
  const parsed = JSON.parse(weave(dir, "decisions", "--json"));
  assert.equal(parsed.corrupt, true);
  assert.deepEqual(parsed.entries, []);

  const decisions = join(dir, "decisions.json");
  writeFileSync(
    decisions,
    JSON.stringify({ entries: [{ path: "docs/a.md", accepted: [] }, { path: "docs/gone.md", accepted: [] }] }),
  );
  const out = JSON.parse(weave(dir, "record", decisions, "--json"));
  assert.deepEqual(out.skipped, ["docs/gone.md"]);
  assert.equal(out.previousLedger, "corrupt");
  assert.equal(out.entries, 1);
});

// ---- the frontmatter applier: dry-run by default ----

test("apply: without --write prints the diff and changes nothing; with --write edits frontmatter only", () => {
  const docA = ["---", "id: A-1", "status: draft", "---", "", "## S", "pallet dock warehouse", ""].join("\n");
  const dir = project({ "docs/a.md": docA, "docs/b.md": doc("B-1", "pallet storage") });
  kb(dir, "build");
  const decisions = join(dir, "decisions.json");
  writeFileSync(decisions, JSON.stringify({ entries: [{ path: "docs/a.md", metadata: { "doc-type": "spec" } }] }));
  weave(dir, "record", decisions);

  const dry = weave(dir, "apply");
  assert.match(dry, /\+ doc-type: "spec"/);
  assert.match(dry, /dry-run/);
  assert.equal(readFileSync(join(dir, "docs", "a.md"), "utf8"), docA); // nothing changed

  const parsed = JSON.parse(weave(dir, "apply", "--json"));
  assert.equal(parsed.dryRun, true);
  assert.equal(parsed.written, 0);
  assert.deepEqual(parsed.changes.map((c) => c.path), ["docs/a.md"]);

  weave(dir, "apply", "--write");
  const after = readFileSync(join(dir, "docs", "a.md"), "utf8");
  assert.equal(after, ["---", "id: A-1", "status: draft", "doc-type: spec", "---", "", "## S", "pallet dock warehouse", ""].join("\n"));
  assert.ok(after.endsWith("## S\npallet dock warehouse\n")); // the body did not move

  const second = JSON.parse(weave(dir, "apply", "--write", "--json"));
  assert.equal(second.changes.length, 0); // idempotent
  assert.equal(second.written, 0);
});

test("apply: a conflicting value is a finding, and a plan document is refused for every field", () => {
  const docA = ["---", "id: A-1", "status: draft", "---", "", "## S", "text", ""].join("\n");
  const plan = ["---", "id: PLAN-1", "status: draft", "---", "", "## S", "text", ""].join("\n");
  const dir = project({ "docs/a.md": docA, "docs/plans/p.md": plan });
  kb(dir, "build");
  const decisions = join(dir, "decisions.json");
  writeFileSync(
    decisions,
    JSON.stringify({
      entries: [
        { path: "docs/a.md", metadata: { status: "approved" } },
        { path: "docs/plans/p.md", metadata: { status: "approved", owner: "me" } },
      ],
    }),
  );
  weave(dir, "record", decisions);
  const parsed = JSON.parse(weave(dir, "apply", "--json"));
  assert.deepEqual(parsed.changes, []);
  assert.equal(parsed.findings.filter((f) => f.rule === "conflict").length, 1);
  assert.equal(parsed.findings.filter((f) => f.rule === "gate-document").length, 2);
  assert.equal(readFileSync(join(dir, "docs", "a.md"), "utf8"), docA);
  assert.equal(readFileSync(join(dir, "docs", "plans", "p.md"), "utf8"), plan);
});

test("apply: a document without frontmatter is refused and reported", () => {
  const plain = "# A plain document\n\ntext\n";
  const dir = project({ "docs/a.md": plain });
  kb(dir, "build");
  const decisions = join(dir, "decisions.json");
  writeFileSync(decisions, JSON.stringify({ entries: [{ path: "docs/a.md", metadata: { status: "approved" } }] }));
  weave(dir, "record", decisions);
  const parsed = JSON.parse(weave(dir, "apply", "--json"));
  assert.deepEqual(parsed.changes, []);
  assert.equal(parsed.findings[0].rule, "no-frontmatter");
  assert.equal(readFileSync(join(dir, "docs", "a.md"), "utf8"), plain);
});

// ---- the Related block: one marked region, idempotent ----

test("apply: accepted edges render a Related block with markdown links; dry-run writes nothing, --write appends it once", () => {
  const docA = ["---", "id: A-1", "---", "", "## S", "pallet dock warehouse", ""].join("\n");
  const docB = ["---", "id: B-1", "title: Pallet storage", "---", "", "## S", "pallet storage", ""].join("\n");
  const dir = project({ "docs/a.md": docA, "docs/b.md": docB });
  kb(dir, "build");
  const decisions = join(dir, "decisions.json");
  writeFileSync(
    decisions,
    JSON.stringify({ entries: [{ path: "docs/a.md", accepted: [{ target: "B-1", type: "related", reason: "shared pallet terms" }] }] }),
  );
  weave(dir, "record", decisions);

  const dry = weave(dir, "apply");
  assert.match(dry, /related block \(inserted\)/);
  assert.match(dry, /dry-run/);
  assert.equal(readFileSync(join(dir, "docs", "a.md"), "utf8"), docA);

  weave(dir, "apply", "--write");
  const after = readFileSync(join(dir, "docs", "a.md"), "utf8");
  assert.ok(after.startsWith(docA)); // the existing body is untouched
  assert.match(after, /<!-- kb-weave:related -->/);
  assert.match(after, /## Related/);
  assert.match(after, /- related: \[B-1\]\(b\.md\) — shared pallet terms/); // href relative to docs/
  assert.ok(after.trimEnd().endsWith("<!-- /kb-weave:related -->"));

  const second = JSON.parse(weave(dir, "apply", "--write", "--json"));
  assert.equal(second.changes.length, 0); // idempotent
  assert.equal(readFileSync(join(dir, "docs", "a.md"), "utf8"), after);
});

test("apply: a hand-written Related section is reported and left alone", () => {
  const docA = ["---", "id: A-1", "---", "", "## S", "text", "", "## Related", "", "- hand written", ""].join("\n");
  const docB = ["---", "id: B-1", "---", "", "## S", "pallet", ""].join("\n");
  const dir = project({ "docs/a.md": docA, "docs/b.md": docB });
  kb(dir, "build");
  const decisions = join(dir, "decisions.json");
  writeFileSync(
    decisions,
    JSON.stringify({ entries: [{ path: "docs/a.md", accepted: [{ target: "docs/b.md", type: "related", reason: "same topic" }] }] }),
  );
  weave(dir, "record", decisions);
  const parsed = JSON.parse(weave(dir, "apply", "--json"));
  assert.deepEqual(parsed.changes, []);
  assert.equal(parsed.findings.filter((f) => f.rule === "manual-related").length, 1);
  assert.equal(readFileSync(join(dir, "docs", "a.md"), "utf8"), docA);
});

// ---- verify: the wave report ----

test("verify: runs the deterministic chain, renders the report core and writes no document", () => {
  const docA = ["---", "id: A-1", "---", "", "## S", "pallet dock warehouse", ""].join("\n");
  const docB = ["---", "id: B-1", "---", "", "## S", "pallet storage", ""].join("\n");
  const dir = project({ "docs/a.md": docA, "docs/b.md": docB });
  kb(dir, "build");
  const decisions = join(dir, "decisions.json");
  writeFileSync(
    decisions,
    JSON.stringify({
      entries: [
        {
          path: "docs/a.md",
          accepted: [{ target: "B-1", type: "related", reason: "shared pallet terms" }],
          rejected: [{ target: "docs/z.md", reason: "noise" }],
        },
      ],
    }),
  );
  weave(dir, "record", decisions);
  weave(dir, "apply", "--write", "--json");
  const before = readFileSync(join(dir, "docs", "a.md"), "utf8");
  const report = weave(dir, "verify");
  assert.match(report, /^## Summary/m);
  assert.match(report, /^## Findings/m);
  assert.match(report, /^## Verdict\n\npass/m);
  assert.match(report, /^## Next actions/m);
  assert.match(report, /edges by type: related 1/);
  assert.match(report, /rejections: 1/);
  assert.match(report, /docs\/z\.md — noise/);
  assert.equal(readFileSync(join(dir, "docs", "a.md"), "utf8"), before); // no document touched

  const parsed = JSON.parse(weave(dir, "verify", "--json"));
  assert.equal(parsed.verdict, "pass");
  assert.equal(parsed.ledger.documents, 1);
  assert.equal(parsed.skipped.mirrors, 0);
});

test("verify: a broken edge fails the verdict and names the edge", () => {
  const docA = ["---", "id: A-1", "---", "", "## S", "see [gone](missing.md) and pallet", ""].join("\n");
  const dir = project({ "docs/a.md": docA });
  kb(dir, "build");
  const report = weave(dir, "verify");
  assert.match(report, /^## Verdict\n\nfail/m);
  assert.match(report, /broken link/);
  assert.match(report, /docs\/a\.md → docs\/missing\.md/);
  const parsed = JSON.parse(weave(dir, "verify", "--json"));
  assert.equal(parsed.verdict, "fail");
  assert.match(parsed.reason, /broken link/);
});
