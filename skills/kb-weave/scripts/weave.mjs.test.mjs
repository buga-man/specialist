/**
 * Tests for skills/kb-weave/scripts/weave.mjs — the weave CLI.
 * Run: node --test skills/kb-weave/scripts/weave.mjs.test.mjs
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { basename, dirname, join, resolve } from "node:path";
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
  writeFileSync(join(dir, ".kbindex.json"), JSON.stringify({ statuses: ["approved"] })); // the entry's status is approved
  kb(dir, "build");
  const before = readFileSync(join(dir, "docs", "a.md"), "utf8");
  const decisions = join(dir, "decisions.json");
  writeFileSync(
    decisions,
    JSON.stringify({
      entries: [
        {
          path: "docs/a.md",
          accepted: [{ target: "docs/b.md", type: "related", reason: "shared pallet terms", evidence: { path: "docs/a.md", line: 1 } }],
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
  writeFileSync(join(dir, ".kbindex.json"), JSON.stringify({ docTypes: ["spec"], statuses: ["draft", "approved"] }));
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
  writeFileSync(join(dir, ".kbindex.json"), JSON.stringify({ docTypes: ["spec"], statuses: ["draft", "approved"] }));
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
  writeFileSync(join(dir, ".kbindex.json"), JSON.stringify({ docTypes: ["spec"], statuses: ["draft", "approved"] }));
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
    JSON.stringify({ entries: [{ path: "docs/a.md", accepted: [{ target: "B-1", type: "related", reason: "shared pallet terms", evidence: { path: "docs/a.md", line: 1 } }] }] }),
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
  assert.match(after, /- related: \[Pallet storage\]\(b\.md\) — shared pallet terms/); // the target's title as the link text, href relative to docs/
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
    JSON.stringify({ entries: [{ path: "docs/a.md", accepted: [{ target: "docs/b.md", type: "related", reason: "same topic", evidence: { path: "docs/a.md", line: 1 } }] }] }),
  );
  weave(dir, "record", decisions);
  const parsed = JSON.parse(weave(dir, "apply", "--json"));
  assert.deepEqual(parsed.changes, []);
  assert.equal(parsed.findings.filter((f) => f.rule === "manual-related").length, 1);
  assert.equal(readFileSync(join(dir, "docs", "a.md"), "utf8"), docA);
});

// ---- the review fixes: the decisions file, the write path, the taxonomy, the flags ----

test("apply: a decisions file is the source — the documented flow writes without recording first", () => {
  const docA = ["---", "id: A-1", "---", "", "## S", "pallet dock warehouse", ""].join("\n");
  const dir = project({ "docs/a.md": docA, "docs/b.md": doc("B-1", "pallet storage") });
  kb(dir, "build");
  const decisions = join(dir, "decisions.json");
  writeFileSync(
    decisions,
    JSON.stringify({ entries: [{ path: "docs/a.md", accepted: [{ target: "B-1", type: "related", reason: "shared pallet terms", evidence: { path: "docs/a.md", line: 1 } }] }] }),
  );
  // No record before apply: the ledger is empty, the file carries the decisions.
  const dry = weave(dir, "apply", decisions);
  assert.match(dry, /related block \(inserted\)/);
  assert.match(dry, /dry-run/);
  assert.equal(readFileSync(join(dir, "docs", "a.md"), "utf8"), docA);

  weave(dir, "apply", decisions, "--write");
  const after = readFileSync(join(dir, "docs", "a.md"), "utf8");
  assert.match(after, /- related: \[S\]\(b\.md\) — shared pallet terms/); // the target's first heading is its title
});

test("apply: only a canonical document of the index is written — unknown, mirror, excluded and missing are findings", () => {
  const body = doc("M-1", "mirror text");
  const brief = doc("S-1", "secret text");
  const dir = project({
    "skills/m.md": body,
    "roles/dev/skills/m.md": body,
    "source-briefs/brief.md": brief,
    "docs/a.md": doc("A-1", "pallet"),
    "docs/gone.md": doc("G-1", "indexed, then removed"),
  });
  writeFileSync(join(dir, ".kbindex.json"), JSON.stringify({ derived: ["roles/**"], exclude: ["**/source-briefs/**"] }));
  kb(dir, "build");
  rmSync(join(dir, "docs", "gone.md"), { force: true }); // still in the index, no longer on disk
  const decisions = join(dir, "decisions.json");
  writeFileSync(
    decisions,
    JSON.stringify({
      entries: [
        { path: "../outside.md", accepted: [{ target: "A-1", type: "related", reason: "escapes" }] },
        { path: "roles/dev/skills/m.md", accepted: [{ target: "A-1", type: "related", reason: "a mirror" }] },
        { path: "source-briefs/brief.md", accepted: [{ target: "A-1", type: "related", reason: "excluded" }] },
        { path: "docs/gone.md", accepted: [{ target: "A-1", type: "related", reason: "missing" }] },
      ],
    }),
  );
  const parsed = JSON.parse(weave(dir, "apply", decisions, "--write", "--json"));
  const rules = parsed.findings.map((f) => f.rule);
  assert.equal(rules.filter((rule) => rule === "not-canonical").length, 3); // the escape, the mirror, the excluded
  assert.equal(rules.filter((rule) => rule === "missing-document").length, 1);
  assert.deepEqual(parsed.changes, []);
  assert.equal(existsSync(join(dir, "docs", "gone.md")), false); // never recreated
  assert.equal(readFileSync(join(dir, "source-briefs", "brief.md"), "utf8"), brief);
  assert.equal(readFileSync(join(dir, "roles", "dev", "skills", "m.md"), "utf8"), body);
});

test("record: a mirror and an excluded document are never judged", () => {
  const body = doc("M-1", "mirror text");
  const dir = project({
    "skills/m.md": body,
    "roles/dev/skills/m.md": body,
    "source-briefs/brief.md": doc("S-1", "secret text"),
  });
  writeFileSync(join(dir, ".kbindex.json"), JSON.stringify({ derived: ["roles/**"], exclude: ["**/source-briefs/**"] }));
  kb(dir, "build");
  const decisions = join(dir, "decisions.json");
  writeFileSync(
    decisions,
    JSON.stringify({ entries: [{ path: "roles/dev/skills/m.md" }, { path: "source-briefs/brief.md" }, { path: "skills/m.md" }] }),
  );
  const parsed = JSON.parse(weave(dir, "record", decisions, "--json"));
  assert.equal(parsed.entries, 1);
  assert.deepEqual(parsed.skipped, ["roles/dev/skills/m.md", "source-briefs/brief.md"]);
});

test("apply: the taxonomy is the owner's — nothing outside the approved lists is written, docType is written as doc-type", () => {
  const docA = ["---", "id: A-1", "---", "", "## S", "text", ""].join("\n");
  const dir = project({ "docs/a.md": docA });
  kb(dir, "build");
  const decisions = join(dir, "decisions.json");
  writeFileSync(decisions, JSON.stringify({ entries: [{ path: "docs/a.md", metadata: { docType: "spec", status: "approved" } }] }));

  const unapproved = JSON.parse(weave(dir, "apply", decisions, "--write", "--json"));
  assert.deepEqual(unapproved.changes, []);
  assert.deepEqual(unapproved.findings.map((f) => f.rule).sort(), ["unapproved-taxonomy", "unapproved-taxonomy"]);
  assert.equal(readFileSync(join(dir, "docs", "a.md"), "utf8"), docA);

  writeFileSync(join(dir, ".kbindex.json"), JSON.stringify({ docTypes: ["spec"], statuses: ["draft"] }));
  const outside = JSON.parse(weave(dir, "apply", decisions, "--write", "--json"));
  assert.deepEqual(outside.findings.map((f) => f.rule), ["unknown-status"]);
  const partial = readFileSync(join(dir, "docs", "a.md"), "utf8");
  assert.match(partial, /doc-type: spec/); // the approved field is written
  assert.ok(!partial.includes("status:")); // the refused one is not

  writeFileSync(join(dir, ".kbindex.json"), JSON.stringify({ docTypes: ["spec"], statuses: ["approved"] }));
  const written = JSON.parse(weave(dir, "apply", decisions, "--write", "--json"));
  assert.deepEqual(written.findings, []);
  const after = readFileSync(join(dir, "docs", "a.md"), "utf8");
  assert.match(after, /doc-type: spec/);
  assert.match(after, /status: approved/);
});

test("apply: a closed-vocabulary edge type and an unresolved target are findings, not rendered lines", () => {
  const dir = project({ "docs/a.md": doc("A-1", "pallet"), "docs/b.md": doc("B-1", "storage") });
  kb(dir, "build");
  const decisions = join(dir, "decisions.json");
  writeFileSync(
    decisions,
    JSON.stringify({
      entries: [
        {
          path: "docs/a.md",
          accepted: [
            { target: "B-1", type: "depends-on", reason: "bad spelling", evidence: { path: "docs/a.md", line: 1 } },
            { target: "NOPE-9", type: "related", reason: "unknown target", evidence: { path: "docs/a.md", line: 1 } },
            { target: "B-1", type: "related", reason: "the one good edge", evidence: { path: "docs/a.md", line: 1 } },
          ],
        },
      ],
    }),
  );
  const parsed = JSON.parse(weave(dir, "apply", decisions, "--write", "--json"));
  assert.deepEqual(parsed.findings.map((f) => f.rule).sort(), ["edge-type", "unresolved-target"]);
  const after = readFileSync(join(dir, "docs", "a.md"), "utf8");
  assert.match(after, /- related: \[S\]\(b\.md\) — the one good edge/);
  assert.ok(!after.includes("depends-on"));
  assert.ok(!after.includes("NOPE-9"));
});

test("cli: an unknown flag is a usage error, not a silent default", () => {
  const dir = project({ "docs/a.md": doc("A-1", "pallet") });
  kb(dir, "build");
  const r = spawnSync(process.execPath, [WEAVE, "plan", "--limt", "2", "--project", dir], { encoding: "utf8" });
  assert.equal(r.status, 2);
  assert.match(r.stderr, /unknown flag/);
});

test("plan: the working set survives a fresh link pass, and --prefix confines it", () => {
  const dir = project({
    "docs/specs/a.md": doc("A-1", "pallet dock"),
    "docs/plans/p.md": doc("P-1", "pallet storage"),
  });
  kb(dir, "build");
  kb(dir, "pass"); // the documented prepare step — it must not empty the plan
  const all = JSON.parse(weave(dir, "plan", "--json"));
  assert.deepEqual(all.batches.flatMap((b) => b.documents.map((d) => d.path)).sort(), ["docs/plans/p.md", "docs/specs/a.md"]);
  const scoped = JSON.parse(weave(dir, "plan", "--prefix", "docs/specs", "--json"));
  assert.deepEqual(scoped.batches.flatMap((b) => b.documents.map((d) => d.path)), ["docs/specs/a.md"]);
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
          accepted: [{ target: "B-1", type: "related", reason: "shared pallet terms", evidence: { path: "docs/a.md", line: 1 } }],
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

test("record --wave stamps the wave; verify --wave scopes the report; apply without a file applies the last wave", () => {
  const dir = project({
    "docs/a.md": doc("A-1", "pallet dock warehouse"),
    "docs/b.md": doc("B-1", "pallet storage"),
  });
  kb(dir, "build");
  const first = join(dir, "first.json");
  writeFileSync(
    first,
    JSON.stringify({ entries: [{ path: "docs/a.md", accepted: [{ target: "B-1", type: "related", reason: "shared pallet terms", evidence: { path: "docs/a.md", line: 1 } }] }] }),
  );
  const second = join(dir, "second.json");
  writeFileSync(
    second,
    JSON.stringify({ entries: [{ path: "docs/b.md", accepted: [{ target: "A-1", type: "related", reason: "the storage side", evidence: { path: "docs/b.md", line: 1 } }] }] }),
  );

  const one = JSON.parse(weave(dir, "record", first, "--json"));
  assert.equal(one.wave, 1);
  const two = JSON.parse(weave(dir, "record", second, "--json"));
  assert.equal(two.wave, 2); // the highest existing wave plus one

  const stored = JSON.parse(readFileSync(join(dir, ".kbindex", "weave-ledger.json"), "utf8"));
  assert.equal(stored.schema, 2);
  assert.deepEqual(stored.entries.map((entry) => [entry.path, entry.wave]), [["docs/a.md", 1], ["docs/b.md", 2]]);

  const last = JSON.parse(weave(dir, "verify", "--json"));
  assert.equal(last.wave.current, 2);
  assert.equal(last.ledger.documents, 1);
  assert.equal(last.ledger.total, 2);
  const firstWave = JSON.parse(weave(dir, "verify", "--wave", "1", "--json"));
  assert.equal(firstWave.wave.current, 1);
  assert.equal(firstWave.ledger.documents, 1);

  // Without a decisions file apply takes the ledger's last wave only.
  const applied = JSON.parse(weave(dir, "apply", "--write", "--json"));
  assert.equal(applied.wave, 2);
  // docs/b.md's own block, plus the reciprocal side of its symmetric edge in docs/a.md.
  assert.deepEqual(applied.changes.map((change) => change.path), ["docs/b.md", "docs/a.md"]);
  assert.match(readFileSync(join(dir, "docs", "a.md"), "utf8"), /kb-weave:related/); // the reciprocal side of b.md's edge
  assert.match(readFileSync(join(dir, "docs", "b.md"), "utf8"), /kb-weave:related/);
});

test("record: an entry that carries a finding is not recorded — the document stays in the plan", () => {
  const dir = project({ "docs/a.md": doc("A-1", "pallet dock"), "docs/b.md": doc("B-1", "pallet storage") });
  kb(dir, "build");
  const decisions = join(dir, "decisions.json");
  writeFileSync(decisions, JSON.stringify({ entries: [{ path: "docs/a.md", accepted: [{ target: "B-1", type: "related", reason: "  " }] }] }));
  const out = JSON.parse(weave(dir, "record", decisions, "--json"));
  assert.equal(out.recorded, 0);
  assert.deepEqual(out.refused, [{ path: "docs/a.md", rules: ["empty-reason", "missing-evidence"] }]);
  assert.match(weave(dir, "record", decisions), /refused \(a finding — not recorded\): docs\/a\.md — empty-reason/);
  const plan = JSON.parse(weave(dir, "plan", "--json"));
  const paths = plan.batches.flatMap((batch) => batch.documents.map((entry) => entry.path));
  assert.ok(paths.includes("docs/a.md")); // still in the working set
});

test("apply: a block that would drop a committed edge is reported and nothing is written", () => {
  const docA = ["---", "id: A-1", "---", "", "## S", "pallet", ""].join("\n");
  const dir = project({ "docs/a.md": docA, "docs/b.md": doc("B-1", "storage"), "docs/c.md": doc("C-1", "invoices") });
  kb(dir, "build");
  const first = join(dir, "first.json");
  writeFileSync(
    first,
    JSON.stringify({
      entries: [
        {
          path: "docs/a.md",
          accepted: [
            { target: "B-1", type: "related", reason: "the pallet side", evidence: { path: "docs/a.md", line: 1 } },
            { target: "C-1", type: "related", reason: "the invoice side", evidence: { path: "docs/b.md", line: 1 } },
          ],
        },
      ],
    }),
  );
  weave(dir, "apply", first, "--write");
  const written = readFileSync(join(dir, "docs", "a.md"), "utf8");
  assert.match(written, /- related: \[S\]\(c\.md\) — the invoice side/);

  const second = join(dir, "second.json");
  writeFileSync(second, JSON.stringify({ entries: [{ path: "docs/a.md", accepted: [{ target: "B-1", type: "related", reason: "the pallet side", evidence: { path: "docs/a.md", line: 1 } }] }] }));
  const parsed = JSON.parse(weave(dir, "apply", second, "--write", "--json"));
  assert.deepEqual(parsed.changes, []);
  const removed = parsed.findings.filter((finding) => finding.rule === "removed-edge");
  assert.equal(removed.length, 1);
  assert.match(removed[0].field, /\[S\]\(c\.md\)/);
  assert.equal(readFileSync(join(dir, "docs", "a.md"), "utf8"), written); // untouched
});

test("apply: dry-run prints the block it would write; an open fence and an unapproved taxonomy are named", () => {
  const open = ["---", "id: A-1", "---", "", "## S", "text", "", "```md", "code"].join("\n");
  const dir = project({ "docs/a.md": open, "docs/b.md": doc("B-1", "pallet storage") });
  kb(dir, "build");
  const decisions = join(dir, "decisions.json");
  writeFileSync(
    decisions,
    JSON.stringify({ entries: [{ path: "docs/a.md", accepted: [{ target: "B-1", type: "related", reason: "shared pallet terms", evidence: { path: "docs/a.md", line: 1 } }], metadata: { status: "approved" } }] }),
  );
  const parsed = JSON.parse(weave(dir, "apply", decisions, "--json"));
  assert.deepEqual(parsed.changes, []); // the open fence stops it
  assert.equal(parsed.findings.filter((finding) => finding.rule === "open-fence").length, 1);
  assert.equal(parsed.taxonomy, "not configured");
  const text = weave(dir, "apply", decisions);
  assert.match(text, /open-fence/);
  assert.match(text, /taxonomy not configured — no doc-type\/status written/);
  assert.equal(readFileSync(join(dir, "docs", "a.md"), "utf8"), open);

  const closed = ["---", "id: C-1", "---", "", "## S", "text", ""].join("\n");
  const other = project({ "docs/c.md": closed, "docs/b.md": doc("B-1", "pallet storage") });
  kb(other, "build");
  const second = join(other, "decisions.json");
  writeFileSync(second, JSON.stringify({ entries: [{ path: "docs/c.md", accepted: [{ target: "B-1", type: "related", reason: "shared pallet terms", evidence: { path: "docs/a.md", line: 1 } }] }] }));
  const dry = JSON.parse(weave(other, "apply", second, "--json"));
  assert.equal(dry.dryRun, true);
  assert.ok(dry.changes[0].block.some((line) => line.includes("- related: [S](b.md) — shared pallet terms")));
  assert.match(weave(other, "apply", second), /- related: \[S\]\(b\.md\) — shared pallet terms/);
  assert.equal(readFileSync(join(other, "docs", "c.md"), "utf8"), closed); // nothing written
});

test("apply: an edge never points at a mirror or an excluded document", () => {
  const body = doc("M-1", "mirror text");
  const brief = doc("S-1", "secret text");
  const dir = project({
    "skills/m.md": body,
    "roles/dev/skills/m.md": body,
    "source-briefs/brief.md": brief,
    "docs/a.md": doc("A-1", "pallet"),
  });
  writeFileSync(join(dir, ".kbindex.json"), JSON.stringify({ derived: ["roles/**"], exclude: ["**/source-briefs/**"] }));
  kb(dir, "build");
  const decisions = join(dir, "decisions.json");
  writeFileSync(
    decisions,
    JSON.stringify({
      entries: [
        {
          path: "docs/a.md",
          accepted: [
            { target: "roles/dev/skills/m.md", type: "related", reason: "names the mirror", evidence: { path: "docs/a.md", line: 1 } },
            { target: "S-1", type: "related", reason: "names the excluded document", evidence: { path: "docs/a.md", line: 1 } },
          ],
        },
      ],
    }),
  );
  const parsed = JSON.parse(weave(dir, "apply", decisions, "--write", "--json"));
  const rules = parsed.findings.map((finding) => finding.rule);
  assert.equal(rules.filter((rule) => rule === "excluded-target").length, 1);
  assert.equal(rules.filter((rule) => rule === "unresolved-target").length, 0);
  const after = readFileSync(join(dir, "docs", "a.md"), "utf8");
  assert.match(after, /- related: \[S\]\(\.\.\/skills\/m\.md\) — names the mirror/); // the mirror resolved to its source, titled by its first heading
  assert.ok(!after.includes("S-1"));
  assert.equal(readFileSync(join(dir, "source-briefs", "brief.md"), "utf8"), brief);
});

test("apply: a decision judged at another hash is refused unless --force", () => {
  const dir = project({ "docs/a.md": doc("A-1", "pallet dock"), "docs/b.md": doc("B-1", "pallet storage") });
  kb(dir, "build");
  const planned = JSON.parse(weave(dir, "plan", "--json")).batches.flatMap((batch) => batch.documents);
  const current = planned.find((entry) => entry.path === "docs/a.md").hash;
  assert.ok(current);

  const stale = join(dir, "stale.json");
  writeFileSync(stale, JSON.stringify({ entries: [{ path: "docs/a.md", judgedHash: "deadbeef", accepted: [{ target: "B-1", type: "related", reason: "shared pallet terms", evidence: { path: "docs/a.md", line: 1 } }] }] }));
  const refused = JSON.parse(weave(dir, "apply", stale, "--json"));
  assert.deepEqual(refused.changes, []);
  assert.equal(refused.findings.filter((finding) => finding.rule === "stale-decision").length, 1);

  const good = join(dir, "good.json");
  writeFileSync(good, JSON.stringify({ entries: [{ path: "docs/a.md", judgedHash: current, accepted: [{ target: "B-1", type: "related", reason: "shared pallet terms", evidence: { path: "docs/a.md", line: 1 } }] }] }));
  const accepted = JSON.parse(weave(dir, "apply", good, "--json"));
  assert.deepEqual(accepted.changes.map((change) => change.path), ["docs/a.md", "docs/b.md"]); // and the reciprocal side
  assert.equal(accepted.findings.filter((finding) => finding.rule === "stale-decision").length, 0);

  const forced = JSON.parse(weave(dir, "apply", stale, "--write", "--force", "--json"));
  assert.deepEqual(forced.changes.map((change) => change.path), ["docs/a.md", "docs/b.md"]); // and the reciprocal side
});

test("record: a diverging index is refused; --rebuild builds and records", () => {
  const dir = project({ "docs/a.md": doc("A-1", "pallet dock"), "docs/b.md": doc("B-1", "pallet storage") });
  kb(dir, "build");
  const decisions = join(dir, "decisions.json");
  writeFileSync(decisions, JSON.stringify({ entries: [{ path: "docs/a.md", accepted: [{ target: "B-1", type: "related", reason: "shared pallet terms", evidence: { path: "docs/a.md", line: 1 } }] }] }));
  weave(dir, "apply", decisions, "--write"); // the document changed — the index now lags

  const refused = JSON.parse(weave(dir, "record", decisions, "--json"));
  assert.equal(refused.refused, "index-diverged");
  assert.ok(refused.index.changed >= 1);
  assert.match(weave(dir, "record", decisions), /the index diverges from the files/);

  const recorded = JSON.parse(weave(dir, "record", decisions, "--rebuild", "--json"));
  assert.equal(recorded.recorded, 1);
  assert.equal(recorded.wave, 1);
});

test("verify: a wave with no recorded decisions is a finding, not a silent empty report", () => {
  const dir = project({ "docs/a.md": doc("A-1", "pallet") });
  kb(dir, "build");
  assert.match(weave(dir, "verify"), /no decisions recorded for wave 0/);
});

test("record --from-apply keeps the body edits; verify quotes them from HEAD and says so without a diff", () => {
  const dir = project({ "docs/a.md": doc("A-1", "pallet dock warehouse"), "docs/b.md": doc("B-1", "pallet storage") });
  const git = (...args) => execFileSync("git", ["-c", "user.email=t@example.com", "-c", "user.name=t", ...args], { cwd: dir, encoding: "utf8" });
  git("init");
  git("add", "-A");
  git("commit", "-m", "fixture");
  kb(dir, "build");
  const decisions = join(dir, "decisions.json");
  writeFileSync(decisions, JSON.stringify({ entries: [{ path: "docs/a.md", accepted: [{ target: "B-1", type: "related", reason: "shared pallet terms", evidence: { path: "docs/a.md", line: 1 } }] }] }));
  const applied = join(dir, "apply.json");
  writeFileSync(applied, weave(dir, "apply", decisions, "--write", "--json"));

  // apply wrote the document, so the index lags — record needs --rebuild (Task 4).
  const recorded = JSON.parse(weave(dir, "record", decisions, "--from-apply", applied, "--rebuild", "--json"));
  assert.equal(recorded.recorded, 1);
  const ledger = JSON.parse(readFileSync(join(dir, ".kbindex", "weave-ledger.json"), "utf8"));
  assert.deepEqual(ledger.entries[0].bodyEdits.map((edit) => edit.kind), ["related-block"]);

  assert.match(weave(dir, "verify"), /body edits: 1/);
  assert.match(weave(dir, "verify"), /after: <!-- kb-weave:related -->/); // the inserted block is quoted

  git("add", "-A"); // staged — the quotes must survive
  assert.match(weave(dir, "verify"), /after: <!-- kb-weave:related -->/);

  git("commit", "-m", "the wave");
  assert.match(weave(dir, "verify"), /body edits: 1 \(no diff available — quotes omitted\)/);
});

test("verify: a pre-existing broken link is the baseline — a clean wave reads pass", () => {
  const docA = ["---", "id: A-1", "---", "", "## S", "see [gone](missing.md) and pallet", ""].join("\n");
  const dir = project({ "docs/a.md": docA, "docs/b.md": doc("B-1", "pallet storage") });
  kb(dir, "build");
  const decisions = join(dir, "decisions.json");
  writeFileSync(decisions, JSON.stringify({ entries: [{ path: "docs/b.md", accepted: [{ target: "A-1", type: "related", reason: "the storage side", evidence: { path: "docs/b.md", line: 1 } }] }] }));
  weave(dir, "apply", decisions, "--write");
  const report = weave(dir, "verify");
  assert.match(report, /^## Verdict\n\npass/m);
  assert.match(report, /- wave edges: 0 broken/);
  assert.match(report, /- baseline: 1 pre-existing broken link\(s\) outside the wave/);
});

test("plan: a judged document re-enters when its candidates change; plan --json carries its own cost", () => {
  const dir = project({ "docs/a.md": doc("A-1", "pallet dock") });
  kb(dir, "build");
  const planned = JSON.parse(weave(dir, "plan", "--json"));
  const entry = planned.batches.flatMap((batch) => batch.documents).find((document) => document.path === "docs/a.md");
  assert.ok(planned.cost.planBytes > 0);

  const decisions = join(dir, "decisions.json");
  writeFileSync(
    decisions,
    JSON.stringify({
      entries: [
        {
          path: "docs/a.md",
          candidateDigest: entry.candidateDigest,
          planBytes: planned.cost.planBytes,
          rejected: [{ target: "docs/b.md", reason: "the index page mentions the host", class: "index-page" }],
        },
      ],
    }),
  );
  assert.equal(JSON.parse(weave(dir, "record", decisions, "--json")).recorded, 1);
  const steady = JSON.parse(weave(dir, "plan", "--json"));
  assert.ok(!steady.batches.flatMap((batch) => batch.documents).some((document) => document.path === "docs/a.md"));

  writeFileSync(join(dir, "docs", "b.md"), doc("B-1", "pallet dock storage")); // a new candidate appears
  kb(dir, "build");
  const reopened = JSON.parse(weave(dir, "plan", "--json"));
  const back = reopened.batches.flatMap((batch) => batch.documents).find((document) => document.path === "docs/a.md");
  assert.equal(back.reopen, "candidates-changed");
  assert.match(weave(dir, "plan"), /docs\/a\.md \[orphan\].*\(candidates-changed\)/);
});

test("apply: a symmetric edge is written to both sides; neighbors, explain and context read the web", () => {
  const dir = project({
    "docs/signal.md": doc("SIG-1", "pallet dock signal"),
    "docs/checklist.md": doc("CHK-1", "pallet dock checklist"),
    "docs/cutover.md": doc("CUT-1", "pallet dock cutover"),
  });
  kb(dir, "build");
  const first = join(dir, "first.json");
  writeFileSync(first, JSON.stringify({ entries: [{ path: "docs/signal.md", accepted: [{ target: "CHK-1", type: "related", reason: "the signal names the card", evidence: { path: "docs/signal.md", line: 1 } }] }] }));
  const applied = JSON.parse(weave(dir, "apply", first, "--write", "--json"));
  assert.deepEqual(applied.reciprocal.map((item) => item.path), ["docs/checklist.md"]); // written outside the batch
  assert.match(readFileSync(join(dir, "docs", "signal.md"), "utf8"), /- related: \[S\]\(checklist\.md\) — the signal names the card/);
  assert.match(readFileSync(join(dir, "docs", "checklist.md"), "utf8"), /- related: \[S\]\(signal\.md\) — the signal names the card/);

  // The target's own wave must carry the line the other side wrote, or the removal guard stops it.
  const second = join(dir, "second.json");
  writeFileSync(
    second,
    JSON.stringify({
      entries: [
        {
          path: "docs/checklist.md",
          accepted: [
            { target: "CUT-1", type: "related", reason: "phase 0.4 answers it", evidence: { path: "docs/a.md", line: 1 } },
            { target: "SIG-1", type: "related", reason: "the signal names the card", evidence: { path: "docs/a.md", line: 1 } },
          ],
        },
      ],
    }),
  );
  const secondApplied = JSON.parse(weave(dir, "apply", second, "--write", "--json"));
  assert.deepEqual(secondApplied.changes.map((change) => change.path), ["docs/checklist.md", "docs/cutover.md"]); // signal.md already carries its line
  const checklist = readFileSync(join(dir, "docs", "checklist.md"), "utf8");
  assert.match(checklist, /- related: \[S\]\(cutover\.md\) — phase 0\.4 answers it/);
  assert.match(checklist, /- related: \[S\]\(signal\.md\) — the signal names the card/);

  kb(dir, "build"); // the queries read the stored index — it lags the documents apply just wrote
  const neighbors = JSON.parse(weave(dir, "neighbors", "CHK-1", "--json"));
  const pairs = neighbors.neighbors.map((edge) => `${edge.dir}:${edge.type}:${edge.dir === "out" ? edge.to : edge.from}`);
  assert.ok(pairs.includes("out:related:docs/cutover.md"));
  assert.ok(pairs.includes("in:related:docs/signal.md"));
  assert.match(weave(dir, "neighbors", "CHK-1", "--type", "related"), /typed edge\(s\)/);

  const chain = JSON.parse(weave(dir, "explain", "SIG-1", "CUT-1", "--json"));
  assert.equal(chain.hops, 2);
  // Both directions of a reciprocal pair exist, so the walk may take either arrow.
  assert.match(weave(dir, "explain", "SIG-1", "CUT-1"), /related: docs\/checklist\.md — the signal names the card/);
  assert.match(weave(dir, "explain", "SIG-1", "CUT-1"), /2 hop\(s\)/);

  const tree = JSON.parse(weave(dir, "context", "SIG-1", "--json"));
  assert.equal(tree.path, "docs/signal.md");
  assert.deepEqual(tree.edges.map((edge) => edge.path), ["docs/checklist.md"]);
});

test("ledger: export, clean and import restore it; sync rebuilds the accepted edges from the blocks", () => {
  const dir = project({ "docs/a.md": doc("A-1", "pallet dock"), "docs/b.md": doc("B-1", "pallet storage") });
  kb(dir, "build");
  const decisions = join(dir, "decisions.json");
  writeFileSync(
    decisions,
    JSON.stringify({
      entries: [
        {
          path: "docs/a.md",
          accepted: [{ target: "B-1", type: "related", reason: "shared pallet terms", evidence: { path: "docs/a.md", line: 1 } }],
          rejected: [{ target: "docs/z.md", reason: "noise", class: "index-page" }],
        },
      ],
    }),
  );
  const applied = join(dir, "apply.json");
  writeFileSync(applied, weave(dir, "apply", decisions, "--write", "--json"));
  weave(dir, "record", decisions, "--from-apply", applied, "--rebuild", "--json");
  const before = readFileSync(join(dir, ".kbindex", "weave-ledger.json"), "utf8");

  const exported = join(dir, "weave-ledger.json");
  assert.match(weave(dir, "ledger", "export", exported), /1 entr\(ies\) written/);
  assert.equal(readFileSync(exported, "utf8"), before); // the same bytes

  kb(dir, "clean");
  assert.equal(existsSync(join(dir, ".kbindex", "weave-ledger.json")), false);
  kb(dir, "build");
  assert.match(weave(dir, "ledger", "import", exported), /1 entr\(ies\) imported/);
  assert.equal(readFileSync(join(dir, ".kbindex", "weave-ledger.json"), "utf8"), before);

  // A clone without a ledger: sync rebuilds the accepted edges from the Related blocks.
  kb(dir, "clean");
  kb(dir, "build");
  assert.match(weave(dir, "ledger", "sync"), /2 entr\(ies\) rebuilt/);
  const synced = JSON.parse(readFileSync(join(dir, ".kbindex", "weave-ledger.json"), "utf8"));
  assert.deepEqual(
    synced.entries.map((entry) => [entry.path, entry.accepted.map((edge) => [edge.type, edge.target, edge.reason])]),
    [
      ["docs/a.md", [["related", "docs/b.md", "shared pallet terms"]]],
      ["docs/b.md", [["related", "docs/a.md", "shared pallet terms"]]], // the reciprocal side
    ],
  );
  assert.deepEqual(synced.entries[0].rejected, []); // the rejections survive only through the export
});

test("apply: a section-anchored edge is written, an unknown anchor refused; verify quotes the evidence", () => {
  const docA = ["---", "id: A-1", "---", "", "## S", "see the phase", ""].join("\n");
  const docB = ["---", "id: B-1", "---", "", "## 0.4 Phase", "the answer", ""].join("\n");
  const dir = project({ "docs/a.md": docA, "docs/b.md": docB });
  kb(dir, "build");
  const decisions = join(dir, "decisions.json");
  writeFileSync(
    decisions,
    JSON.stringify({
      entries: [
        {
          path: "docs/a.md",
          accepted: [
            { target: "docs/b.md#04-phase", type: "addresses", reason: "phase 0.4 answers the signal", provenance: "explicit", evidence: { path: "docs/a.md", line: 6 } },
            { target: "docs/b.md#nope", type: "addresses", reason: "no such heading", provenance: "explicit", evidence: { path: "docs/a.md", line: 6 } },
          ],
        },
      ],
    }),
  );
  const parsed = JSON.parse(weave(dir, "apply", decisions, "--write", "--json"));
  assert.equal(parsed.findings.filter((finding) => finding.rule === "unknown-anchor").length, 1);
  const after = readFileSync(join(dir, "docs", "a.md"), "utf8");
  assert.match(after, /- addresses: \[0\.4 Phase\]\(b\.md#04-phase\) — phase 0\.4 answers the signal/);
  assert.match(after, /\n {2}- evidence: docs\/a\.md:6/);
  assert.ok(!after.includes("no such heading"));

  // The judge records the decision it kept — the refused anchor is not in the ledger.
  writeFileSync(
    decisions,
    JSON.stringify({
      entries: [
        {
          path: "docs/a.md",
          accepted: [
            { target: "docs/b.md#04-phase", type: "addresses", reason: "phase 0.4 answers the signal", provenance: "explicit", evidence: { path: "docs/a.md", line: 6 } },
          ],
        },
      ],
    }),
  );
  weave(dir, "record", decisions, "--rebuild", "--json");
  const report = weave(dir, "verify");
  assert.match(report, /- evidence: 1 reference\(s\)/);
  assert.match(report, /docs\/a\.md:6: see the phase/);
});

test("verify --out writes the wave report to a named file", () => {
  const dir = project({ "docs/a.md": doc("A-1", "pallet dock") });
  kb(dir, "build");
  const target = join(dir, "wave.md");
  assert.match(weave(dir, "verify", "--out", target), /the wave report written to/);
  assert.match(readFileSync(target, "utf8"), /^## Summary/m);
});

test("graph: --html writes a deterministic page; --json answers the model", () => {
  const dir = project({ "docs/a.md": doc("A-1", "pallet dock"), "docs/b.md": doc("B-1", "pallet storage") });
  kb(dir, "build");
  const decisions = join(dir, "decisions.json");
  writeFileSync(
    decisions,
    JSON.stringify({
      entries: [
        {
          path: "docs/a.md",
          accepted: [
            { target: "B-1", type: "related", reason: "shared pallet terms", provenance: "explicit", evidence: { path: "docs/a.md", line: 6 } },
          ],
        },
      ],
    }),
  );
  weave(dir, "apply", decisions, "--write");
  kb(dir, "build"); // the queries and the graph read the stored index
  const page = join(dir, "docs", "web.html");
  assert.match(weave(dir, "graph", "--ego", "A-1", "--html", "--out", page), /written to/);
  const first = readFileSync(page, "utf8");
  assert.match(first, /id="kb-weave-graph"/);
  assert.match(first, /shared pallet terms/);
  weave(dir, "graph", "--ego", "A-1", "--html", "--out", page);
  assert.equal(readFileSync(page, "utf8"), first); // a second render is byte-identical
  const model = JSON.parse(weave(dir, "graph", "--json"));
  assert.equal(model.mode, "corpus");
  assert.equal(model.edges.length, 2); // the edge and its reciprocal side
});

test("verify: a link the wave wrote that no longer resolves fails the verdict", () => {
  const dir = project({ "docs/a.md": doc("A-1", "pallet dock"), "docs/b.md": doc("B-1", "pallet storage") });
  kb(dir, "build");
  const decisions = join(dir, "decisions.json");
  writeFileSync(decisions, JSON.stringify({ entries: [{ path: "docs/a.md", accepted: [{ target: "B-1", type: "related", reason: "shared pallet terms", evidence: { path: "docs/a.md", line: 1 } }] }] }));
  weave(dir, "apply", decisions, "--write");
  weave(dir, "record", decisions, "--rebuild", "--json");
  rmSync(join(dir, "docs", "b.md"), { force: true }); // the target disappears after the wave
  const report = weave(dir, "verify");
  assert.match(report, /^## Verdict\n\nfail/m);
  assert.match(report, /- wave edges: 1 broken/);
  assert.match(report, /docs\/a\.md → docs\/b\.md/);
  const parsed = JSON.parse(weave(dir, "verify", "--json"));
  assert.equal(parsed.verdict, "fail");
  assert.match(parsed.reason, /broken link/);
});

// ---- Task 18: the write gate refuses what it reports, the pair stays whole, the ledger keeps anchors ----

test("apply: an accepted edge with a reason or provenance finding is not written; record refuses the entry", () => {
  const docA = ["---", "id: A-1", "---", "", "## S", "pallet", ""].join("\n");
  const dir = project({ "docs/a.md": docA, "docs/b.md": doc("B-1", "storage"), "docs/c.md": doc("C-1", "invoices") });
  kb(dir, "build");
  const decisions = join(dir, "decisions.json");
  writeFileSync(
    decisions,
    JSON.stringify({
      entries: [
        {
          path: "docs/a.md",
          accepted: [
            { target: "B-1", type: "related", reason: "  ", evidence: { path: "docs/a.md", line: 1 } },
            { target: "C-1", type: "related", reason: "x".repeat(241), evidence: { path: "docs/a.md", line: 1 } },
            { target: "B-1", type: "depends_on", reason: "shared pallet terms", provenance: "because", evidence: { path: "docs/a.md", line: 1 } },
            { target: "C-1", type: "depends_on", reason: "the one good edge", evidence: { path: "docs/a.md", line: 1 } },
          ],
        },
      ],
    }),
  );
  const parsed = JSON.parse(weave(dir, "apply", decisions, "--write", "--json"));
  assert.deepEqual(parsed.findings.map((f) => f.rule).sort(), ["empty-reason", "long-reason", "unknown-provenance"]);
  const after = readFileSync(join(dir, "docs", "a.md"), "utf8");
  assert.match(after, /- depends_on: \[S\]\(c\.md\) — the one good edge/);
  assert.ok(!after.includes("shared pallet terms")); // the unknown-provenance edge is not written
  assert.equal((after.match(/^- /gm) || []).length, 1); // only the good edge

  const recorded = JSON.parse(weave(dir, "record", decisions, "--rebuild", "--json"));
  assert.equal(recorded.recorded, 0);
  assert.equal(recorded.refused[0].path, "docs/a.md");
  assert.deepEqual(recorded.refused[0].rules.slice().sort(), ["empty-reason", "long-reason", "unknown-provenance"]);
});

test("apply: the reciprocal write appends one line to the target's region, keeping evidence and anchored edges", () => {
  const docA = ["---", "id: A-1", "---", "", "## S", "pallet dock warehouse", ""].join("\n");
  const docB = [
    "---", "id: B-1", "---", "", "## S", "pallet storage", "",
    "<!-- kb-weave:related -->", "## Related", "",
    "- addresses: [C-1](c.md#04-phase) — anchored edge",
    "  - evidence: docs/c.md:9",
    "<!-- /kb-weave:related -->", "",
  ].join("\n");
  const dir = project({ "docs/a.md": docA, "docs/b.md": docB, "docs/c.md": doc("C-1", "invoices") });
  kb(dir, "build");
  const decisions = join(dir, "decisions.json");
  writeFileSync(decisions, JSON.stringify({ entries: [{ path: "docs/a.md", accepted: [{ target: "B-1", type: "related", reason: "shared pallet terms", evidence: { path: "docs/a.md", line: 1 } }] }] }));
  const parsed = JSON.parse(weave(dir, "apply", decisions, "--write", "--json"));
  assert.deepEqual(parsed.changes.map((change) => change.path), ["docs/a.md", "docs/b.md"]);
  const b = readFileSync(join(dir, "docs", "b.md"), "utf8");
  assert.match(b, /- addresses: \[C-1\]\(c\.md#04-phase\) — anchored edge/);
  assert.match(b, /\n {2}- evidence: docs\/c\.md:9/);
  assert.match(b, /- related: \[S\]\(a\.md\) — shared pallet terms\n {2}- evidence: docs\/a\.md:1/); // the reciprocal line carries its evidence too
  assert.ok(b.indexOf("shared pallet terms") < b.indexOf("<!-- /kb-weave:related -->"));

  const again = JSON.parse(weave(dir, "apply", decisions, "--write", "--json"));
  assert.deepEqual(again.changes, []); // idempotent on both sides
  assert.equal(readFileSync(join(dir, "docs", "b.md"), "utf8"), b);
});

test("apply: a refused reciprocal target leaves the source unwritten too", () => {
  const docA = ["---", "id: A-1", "---", "", "## S", "pallet dock warehouse", ""].join("\n");
  const docB = [
    "---", "id: B-1", "---", "", "## S", "pallet storage", "",
    "<!-- kb-weave:related -->", "## Related", "", "- addresses: [C-1](c.md) — stray", "",
  ].join("\n");
  const dir = project({ "docs/a.md": docA, "docs/b.md": docB, "docs/c.md": doc("C-1", "invoices") });
  kb(dir, "build");
  const decisions = join(dir, "decisions.json");
  writeFileSync(decisions, JSON.stringify({ entries: [{ path: "docs/a.md", accepted: [{ target: "B-1", type: "related", reason: "shared pallet terms", evidence: { path: "docs/a.md", line: 1 } }] }] }));
  const parsed = JSON.parse(weave(dir, "apply", decisions, "--write", "--json"));
  assert.deepEqual(parsed.changes, []);
  assert.equal(parsed.written, 0);
  const rules = parsed.findings.map((f) => f.rule);
  assert.ok(rules.includes("unbalanced-markers"));
  assert.ok(rules.includes("reciprocal-refused"));
  assert.equal(readFileSync(join(dir, "docs", "a.md"), "utf8"), docA);
  assert.equal(readFileSync(join(dir, "docs", "b.md"), "utf8"), docB);
});

test("apply and record refuse an unsafe evidence path; verify reads only a canonical non-mirror record", () => {
  const docA = ["---", "id: A-1", "---", "", "## S", "pallet dock", ""].join("\n");
  const mirror = doc("M-1", "mirror text");
  const dir = project({ "docs/a.md": docA, "docs/b.md": doc("B-1", "pallet storage"), "skills/m.md": mirror, "roles/dev/skills/m.md": mirror });
  writeFileSync(join(dir, ".kbindex.json"), JSON.stringify({ derived: ["roles/**"] }));
  kb(dir, "build");
  const bad = join(dir, "bad.json");
  writeFileSync(
    bad,
    JSON.stringify({
      entries: [
        {
          path: "docs/a.md",
          accepted: [
            { target: "B-1", type: "related", reason: "newline path", evidence: { path: "docs/a.md\n<!-- /kb-weave:related -->", line: 1 } },
            { target: "B-1", type: "depends_on", reason: "relative escape", evidence: { path: "../secret.md", line: 1 } },
          ],
        },
      ],
    }),
  );
  const applied = JSON.parse(weave(dir, "apply", bad, "--write", "--json"));
  assert.deepEqual(applied.changes, []);
  assert.equal(applied.findings.filter((f) => f.rule === "unsafe-evidence").length, 2);
  assert.equal(readFileSync(join(dir, "docs", "a.md"), "utf8"), docA);
  const refused = JSON.parse(weave(dir, "record", bad, "--json"));
  assert.equal(refused.recorded, 0);
  assert.equal(refused.refused[0].rules.filter((rule) => rule === "unsafe-evidence").length, 2);

  // A safe path to a mirror record is recorded but verify must not read it.
  const mirrorEvidence = join(dir, "mirror.json");
  writeFileSync(
    mirrorEvidence,
    JSON.stringify({
      entries: [{ path: "docs/a.md", accepted: [{ target: "B-1", type: "related", reason: "points at a mirror line", evidence: { path: "roles/dev/skills/m.md", line: 1 } }] }],
    }),
  );
  weave(dir, "record", mirrorEvidence, "--json");
  const verified = JSON.parse(weave(dir, "verify", "--json"));
  assert.equal(verified.audit.evidence.length, 0);
  assert.ok(verified.audit.verifyFindings.some((f) => f.rule === "unsafe-evidence" && f.path === "docs/a.md"));
  assert.match(weave(dir, "verify"), /unsafe-evidence/);
});

test("anchors survive the ledger: record canonicalizes, apply writes, sync keeps the anchor and clears a gone block", () => {
  const docA = ["---", "id: A-1", "---", "", "## S", "see the phase", ""].join("\n");
  const docB = ["---", "id: B-1", "---", "", "## 0.4 Phase", "the answer", ""].join("\n");
  const dir = project({ "docs/a.md": docA, "docs/b.md": docB, "docs/c.md": doc("C-1", "pallet") });
  kb(dir, "build");
  const decisions = join(dir, "decisions.json");
  writeFileSync(decisions, JSON.stringify({ entries: [{ path: "docs/a.md", accepted: [{ target: "docs/b.md#04-phase", type: "addresses", reason: "phase 0.4 answers it", evidence: { path: "docs/a.md", line: 1 } }] }] }));
  assert.equal(JSON.parse(weave(dir, "record", decisions, "--json")).recorded, 1);
  const ledger = JSON.parse(readFileSync(join(dir, ".kbindex", "weave-ledger.json"), "utf8"));
  assert.deepEqual(ledger.entries[0].accepted[0], { target: "docs/b.md", type: "addresses", reason: "phase 0.4 answers it", anchor: "04-phase", evidence: { path: "docs/a.md", line: 1 } });

  weave(dir, "apply", "--write"); // from the ledger alone: the stored anchor is rendered
  assert.match(readFileSync(join(dir, "docs", "a.md"), "utf8"), /- addresses: \[0\.4 Phase\]\(b\.md#04-phase\) — phase 0\.4 answers it/);

  kb(dir, "build");
  // The index keeps no file reference (owner ruling 3): strip the evidence field
  // from the stored records to prove sync reads the reference from the block.
  const indexPath = join(dir, ".kbindex", "index.json");
  const stored = JSON.parse(readFileSync(indexPath, "utf8"));
  for (const record of stored.records) {
    for (const edge of record.weaveEdges || []) delete edge.evidence;
  }
  writeFileSync(indexPath, JSON.stringify(stored));
  weave(dir, "ledger", "sync"); // rebuilds from the committed block and keeps the anchor
  const synced = JSON.parse(readFileSync(join(dir, ".kbindex", "weave-ledger.json"), "utf8"));
  const syncedEdge = synced.entries.find((entry) => entry.path === "docs/a.md").accepted[0];
  assert.equal(syncedEdge.anchor, "04-phase");
  assert.deepEqual(syncedEdge.evidence, { path: "docs/a.md", line: 1 }); // the block's evidence survives the sync

  writeFileSync(join(dir, "docs", "a.md"), docA); // the committed block is gone
  kb(dir, "build");
  weave(dir, "ledger", "sync");
  const cleared = JSON.parse(readFileSync(join(dir, ".kbindex", "weave-ledger.json"), "utf8"));
  assert.deepEqual(cleared.entries.find((entry) => entry.path === "docs/a.md").accepted, []);
});

test("apply and record refuse a non-canonical path spelling — never a write, never a silent skip", () => {
  const docA = ["---", "id: A-1", "---", "", "## S", "pallet", ""].join("\n");
  const dir = project({ "docs/a.md": docA, "docs/b.md": doc("B-1", "storage") });
  kb(dir, "build");
  for (const spelling of ["./docs/a.md", "docs\\a.md", "docs//a.md"]) {
    const decisions = join(dir, "decisions.json");
    writeFileSync(decisions, JSON.stringify({ entries: [{ path: spelling, accepted: [{ target: "B-1", type: "related", reason: "shared pallet terms", evidence: { path: "docs/a.md", line: 1 } }] }] }));
    const applied = JSON.parse(weave(dir, "apply", decisions, "--write", "--json"));
    assert.deepEqual(applied.changes, [], spelling);
    assert.ok(applied.findings.some((f) => f.rule === "not-canonical"), spelling);
    assert.equal(readFileSync(join(dir, "docs", "a.md"), "utf8"), docA, spelling);
    const recorded = JSON.parse(weave(dir, "record", decisions, "--json"));
    assert.equal(recorded.recorded, 0, spelling);
    assert.deepEqual(recorded.refused, [{ path: spelling, rules: ["not-canonical"] }], spelling);
  }
});

test("verify names reciprocal documents, quotes their diff and checks their links", () => {
  const docA = ["---", "id: A-1", "---", "", "## S", "pallet dock warehouse", ""].join("\n");
  const docB = ["---", "id: B-1", "---", "", "## S", "pallet storage", ""].join("\n");
  const dir = project({ "docs/a.md": docA, "docs/b.md": docB });
  const git = (...args) => execFileSync("git", ["-c", "user.email=t@example.com", "-c", "user.name=t", ...args], { cwd: dir, encoding: "utf8" });
  git("init");
  git("add", "-A");
  git("commit", "-m", "fixture");
  kb(dir, "build");
  const decisions = join(dir, "decisions.json");
  writeFileSync(decisions, JSON.stringify({ entries: [{ path: "docs/a.md", accepted: [{ target: "B-1", type: "related", reason: "shared pallet terms", evidence: { path: "docs/a.md", line: 1 } }] }] }));
  const applied = join(dir, "apply.json");
  writeFileSync(applied, weave(dir, "apply", decisions, "--write", "--json"));
  weave(dir, "record", decisions, "--from-apply", applied, "--rebuild", "--json");

  const report = weave(dir, "verify");
  assert.match(report, /- reciprocal documents \(written outside the batch\): 1/);
  assert.match(report, /  - docs\/b\.md\n    after: <!-- kb-weave:related -->/);
  const parsed = JSON.parse(weave(dir, "verify", "--json"));
  assert.deepEqual(parsed.audit.reciprocalDocuments, ["docs/b.md"]);
  assert.deepEqual(parsed.reciprocalDocuments, ["docs/b.md"]);

  // The reciprocal document's own link is part of the wave's broken-link check.
  const bNow = readFileSync(join(dir, "docs", "b.md"), "utf8").replace("(a.md)", "(gone.md)");
  writeFileSync(join(dir, "docs", "b.md"), bNow);
  const failed = JSON.parse(weave(dir, "verify", "--json"));
  assert.equal(failed.verdict, "fail");
  assert.ok(failed.audit.waveBrokenLinks.some((item) => item.path === "docs/b.md" && item.target === "docs/gone.md"));
});

test("graph --html writes exactly where --out names, creates parents, and refuses a configured graph outside the project", () => {
  const dir = project({ "docs/a.md": doc("A-1", "pallet dock"), "docs/b.md": doc("B-1", "pallet storage") });
  kb(dir, "build");
  const decisions = join(dir, "decisions.json");
  writeFileSync(decisions, JSON.stringify({ entries: [{ path: "docs/a.md", accepted: [{ target: "B-1", type: "related", reason: "shared pallet terms", evidence: { path: "docs/a.md", line: 1 } }] }] }));
  weave(dir, "apply", decisions, "--write");
  kb(dir, "build");

  const outRoot = mkdtempSync(join(tmpdir(), "kb-weave-out-"));
  dirs.push(outRoot);
  const target = join(outRoot, "nested", "dir", "wave.html");
  weave(dir, "graph", "--html", "--out", target);
  assert.equal(existsSync(target), true);
  assert.match(readFileSync(target, "utf8"), /shared pallet terms/);
  assert.equal(existsSync(join(dir, "tmp")), false); // an absolute --out is not re-rooted in the project

  // A configured knowledgeGraph outside the project is refused — even a sibling
  // whose name shares the project's prefix.
  const sibling = join(dirname(dir), basename(dir) + "-backup", "map.html");
  writeFileSync(join(dir, ".kbindex.json"), JSON.stringify({ knowledgeGraph: "../" + basename(dir) + "-backup/map.html" }));
  const refused = spawnSync(process.execPath, [WEAVE, "graph", "--html", "--project", dir], { encoding: "utf8" });
  assert.equal(refused.status, 2);
  assert.match(refused.stderr, /outside the project/);
  assert.equal(existsSync(sibling), false);
});

// ---- Task 19: the second review's findings ----

test("plan: --min-score and --siblings reach the planner and the usage names them", () => {
  const headingDoc = (id, heading, body) => ["---", `id: ${id}`, "---", "", `## ${heading}`, body].join("\n");
  const dir = project({
    "docs/a.md": headingDoc("A-1", "Alpha", "pallet dock"),
    "docs/b.md": headingDoc("B-1", "Beta", "invoice ledger"),
    "docs/c.md": headingDoc("C-1", "Gamma", "warehouse storage"),
  });
  kb(dir, "build");
  const documentOf = (plan, target) =>
    plan.batches.flatMap((batch) => batch.documents).find((document) => document.path === target);
  const plain = JSON.parse(weave(dir, "plan", "--json"));
  assert.ok(!documentOf(plain, "docs/a.md").candidates.some((candidate) => candidate.path === "docs/b.md"));
  const siblings = JSON.parse(weave(dir, "plan", "--siblings", "--json"));
  assert.ok(
    documentOf(siblings, "docs/a.md").candidates.some(
      (candidate) => candidate.path === "docs/b.md" && candidate.kind === "structural",
    ),
  );

  // One non-boilerplate shared term ("pallet") plus boilerplate "signal": the score
  // is below 0.99, so the default floor keeps the lexical candidate and --min-score drops it.
  const weak = project({
    "docs/a.md": headingDoc("A-1", "Alpha", "signal pallet pallet"),
    "docs/b.md": headingDoc("B-1", "Beta", "signal pallet"),
  });
  kb(weak, "build");
  const loose = JSON.parse(weave(weak, "plan", "--json"));
  assert.ok(
    documentOf(loose, "docs/a.md").candidates.some(
      (candidate) => candidate.path === "docs/b.md" && candidate.kind === "lexical",
    ),
  );
  const strict = JSON.parse(weave(weak, "plan", "--min-score", "0.99", "--json"));
  assert.ok(!documentOf(strict, "docs/a.md").candidates.some((candidate) => candidate.path === "docs/b.md"));

  const usage = spawnSync(process.execPath, [WEAVE, "--help"], { encoding: "utf8" });
  assert.match(usage.stdout, /--min-score <n>/);
  assert.match(usage.stdout, /--siblings/);
});

test("record --from-apply refuses a dry-run apply result — nothing was written", () => {
  const docA = ["---", "id: A-1", "---", "", "## S", "pallet dock warehouse", ""].join("\n");
  const dir = project({ "docs/a.md": docA, "docs/b.md": doc("B-1", "pallet storage") });
  kb(dir, "build");
  const decisions = join(dir, "decisions.json");
  writeFileSync(
    decisions,
    JSON.stringify({ entries: [{ path: "docs/a.md", accepted: [{ target: "B-1", type: "related", reason: "shared pallet terms", evidence: { path: "docs/a.md", line: 1 } }] }] }),
  );
  const dry = join(dir, "apply-dry.json");
  writeFileSync(dry, weave(dir, "apply", decisions, "--json"));
  const refused = spawnSync(process.execPath, [WEAVE, "record", decisions, "--from-apply", dry, "--project", dir], { encoding: "utf8" });
  assert.equal(refused.status, 2);
  assert.match(refused.stderr, /apply-dry\.json/);
  assert.match(refused.stderr, /dry-run/);
  assert.match(refused.stderr, /nothing was written/);
  assert.equal(existsSync(join(dir, ".kbindex", "weave-ledger.json")), false);
  assert.equal(readFileSync(join(dir, "docs", "a.md"), "utf8"), docA);
});

test("apply: a heading inside a fenced code block is not an anchor — unknown-anchor", () => {
  const docB = ["---", "id: B-1", "---", "", "## S", "```sh", "# comment", "echo hi", "```", ""].join("\n");
  const dir = project({ "docs/a.md": doc("A-1", "pallet"), "docs/b.md": docB });
  kb(dir, "build");
  const decisions = join(dir, "decisions.json");
  writeFileSync(
    decisions,
    JSON.stringify({
      entries: [
        {
          path: "docs/a.md",
          accepted: [
            { target: "docs/b.md#comment", type: "addresses", reason: "the fenced comment", evidence: { path: "docs/a.md", line: 1 } },
          ],
        },
      ],
    }),
  );
  const applied = JSON.parse(weave(dir, "apply", decisions, "--json"));
  assert.ok(applied.findings.some((finding) => finding.rule === "unknown-anchor" && finding.field === "docs/b.md#comment"));
  assert.deepEqual(applied.changes, []);
});

test("record derives candidateDigest and planBytes when the entry carries none; plan stays steady until candidates change", () => {
  const dir = project({ "docs/a.md": doc("A-1", "pallet dock") });
  kb(dir, "build");
  const decisions = join(dir, "decisions.json");
  writeFileSync(
    decisions,
    JSON.stringify({
      entries: [
        {
          path: "docs/a.md",
          rejected: [{ target: "docs/z.md", reason: "the index page mentions the host", class: "index-page" }],
        },
      ],
    }),
  );
  const recorded = JSON.parse(weave(dir, "record", decisions, "--json"));
  assert.equal(recorded.recorded, 1);
  const ledger = JSON.parse(readFileSync(join(dir, ".kbindex", "weave-ledger.json"), "utf8"));
  const entry = ledger.entries[0];
  assert.match(entry.candidateDigest, /^[0-9a-f]{16}$/);
  assert.ok(Number.isInteger(entry.planBytes) && entry.planBytes > 0);

  const steady = JSON.parse(weave(dir, "plan", "--json"));
  assert.ok(!steady.batches.flatMap((batch) => batch.documents).some((document) => document.path === "docs/a.md"));
  assert.match(weave(dir, "verify"), /- cost: plan \d+ byte\(s\)/);

  writeFileSync(join(dir, "docs", "b.md"), doc("B-1", "pallet dock storage"));
  kb(dir, "build");
  const reopened = JSON.parse(weave(dir, "plan", "--json"));
  const back = reopened.batches.flatMap((batch) => batch.documents).find((document) => document.path === "docs/a.md");
  assert.equal(back.reopen, "candidates-changed");
});

test("verify: the network line counts the reciprocal edge written outside the batch", () => {
  const dir = project({ "docs/a.md": doc("A-1", "pallet dock warehouse"), "docs/b.md": doc("B-1", "pallet storage") });
  kb(dir, "build");
  const decisions = join(dir, "decisions.json");
  writeFileSync(
    decisions,
    JSON.stringify({
      entries: [
        {
          path: "docs/a.md",
          accepted: [{ target: "B-1", type: "related", reason: "shared pallet terms", evidence: { path: "docs/a.md", line: 1 } }],
        },
      ],
    }),
  );
  const applied = join(dir, "apply.json");
  writeFileSync(applied, weave(dir, "apply", decisions, "--write", "--json"));
  weave(dir, "record", decisions, "--from-apply", applied, "--rebuild", "--json");
  const report = weave(dir, "verify");
  assert.match(report, /- network: .*reciprocal 2 of 2 symmetric/);
  const parsed = JSON.parse(weave(dir, "verify", "--json"));
  assert.equal(parsed.audit.network.reciprocal, 2);
  assert.equal(parsed.audit.network.symmetric, 2);
});

test("graph --html outside the project: every href is relative to the page's own directory", () => {
  const dir = project({ "docs/a.md": doc("A-1", "pallet dock"), "docs/b.md": doc("B-1", "pallet storage") });
  kb(dir, "build");
  const decisions = join(dir, "decisions.json");
  writeFileSync(
    decisions,
    JSON.stringify({ entries: [{ path: "docs/a.md", accepted: [{ target: "B-1", type: "related", reason: "shared pallet terms", evidence: { path: "docs/a.md", line: 1 } }] }] }),
  );
  weave(dir, "apply", decisions, "--write");
  kb(dir, "build");

  const outRoot = mkdtempSync(join(tmpdir(), "kb-weave-out-"));
  dirs.push(outRoot);
  const target = join(outRoot, "nested", "wave.html");
  weave(dir, "graph", "--html", "--out", target);
  const html = readFileSync(target, "utf8");
  const payload = /<script type="application\/json" id="kb-weave-graph">([\s\S]*?)<\/script>/.exec(html);
  const model = JSON.parse(payload[1]);
  assert.ok(model.nodes.length >= 2);
  for (const node of model.nodes) {
    assert.ok(node.href.startsWith(".."), node.href);
    assert.equal(resolve(dirname(target), node.href), join(dir, ...node.path.split("/")));
  }
  assert.match(html, /<a href="\.\.\/[^"]*docs\/a\.md">/);
});
