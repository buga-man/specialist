/**
 * Tests for kb-pass.mjs — the link-pass ledger and the coverage verdict.
 * Run: node --test skills/kb-index/scripts/lib/kb-pass.test.mjs
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { markMirrors } from "./kb-mirrors.mjs";
import { deriveCoverage, recordPass } from "./kb-pass.mjs";

const rec = (path, hash, extra = {}) => ({
  path,
  hash,
  links: [],
  refs: [],
  mentions: [],
  ...extra,
});

test("pass: one entry per canonical document — path, hash and sorted proposals, nothing else", () => {
  const records = [rec("docs/a.md", "h1"), rec("docs/b.md", "h2")];
  const proposalsOf = (path) => (path === "docs/a.md" ? ["docs/z.md", "docs/b.md"] : []);
  const out = recordPass({ records, entries: new Map(), proposalsOf });
  assert.deepEqual(out.entries, [
    { path: "docs/a.md", hash: "h1", proposals: ["docs/b.md", "docs/z.md"] },
    { path: "docs/b.md", hash: "h2", proposals: [] },
  ]);
  assert.equal(out.computed, 2);
  assert.equal(out.reused, 0);
});

test("pass: a second run over an unchanged corpus recomputes nothing; a changed document is recomputed", () => {
  const records = [rec("docs/a.md", "h1"), rec("docs/b.md", "h2")];
  let calls = 0;
  const proposalsOf = (path) => {
    calls++;
    return [path === "docs/a.md" ? "docs/b.md" : "docs/a.md"];
  };
  const first = recordPass({ records, entries: new Map(), proposalsOf });
  const second = recordPass({
    records,
    entries: new Map(first.entries.map((entry) => [entry.path, entry])),
    proposalsOf,
  });
  assert.equal(second.computed, 0);
  assert.equal(second.reused, 2);
  assert.deepEqual(second.entries, first.entries);

  const changed = [rec("docs/a.md", "h1-changed"), rec("docs/b.md", "h2")];
  const third = recordPass({
    records: changed,
    entries: new Map(first.entries.map((entry) => [entry.path, entry])),
    proposalsOf,
  });
  assert.equal(third.computed, 1);
  assert.equal(third.reused, 1);
  assert.equal(third.entries.find((entry) => entry.path === "docs/a.md").hash, "h1-changed");
});

test("pass: mirrors and excluded documents are outside the passport", () => {
  const records = [
    rec("skills/a.md", "h1"),
    rec("roles/dev/skills/a.md", "h1"),
    rec("source-briefs/brief.md", "h2", { excluded: true }),
  ];
  markMirrors(records, ["roles/**"]);
  const out = recordPass({ records, entries: new Map(), proposalsOf: () => [], config: { exclude: ["**/source-briefs/**"] } });
  assert.deepEqual(out.entries.map((entry) => entry.path), ["skills/a.md"]);
});

test("coverage: the five states derive from the ledger and the live records", () => {
  const records = [
    rec("docs/unproc.md", "h1"), // no ledger entry
    rec("docs/stale.md", "h2-new"), // ledger has an older hash
    rec("docs/pending.md", "h3"), // proposals exist, no edge became one
    rec("docs/linked.md", "h4"), // a typed edge reaches it from src.md
    rec("docs/mentioned.md", "h5"), // only a mention reaches it, from src.md
    rec("docs/nosug.md", "h6"), // proposals empty
  ];
  // mentioned state is about incoming edges: give mentioned.md an incoming mention
  records.push(rec("docs/src.md", "h7", { mentions: ["docs/mentioned.md"], links: ["docs/linked.md"] }));
  const entries = new Map([
    ["docs/stale.md", { path: "docs/stale.md", hash: "h2-old", proposals: [] }],
    ["docs/pending.md", { path: "docs/pending.md", hash: "h3", proposals: ["docs/linked.md"] }],
    ["docs/linked.md", { path: "docs/linked.md", hash: "h4", proposals: [] }],
    ["docs/mentioned.md", { path: "docs/mentioned.md", hash: "h5", proposals: ["docs/linked.md"] }],
    ["docs/nosug.md", { path: "docs/nosug.md", hash: "h6", proposals: [] }],
  ]);
  const coverage = deriveCoverage({ records, entries });
  assert.deepEqual(coverage.states.unprocessed, ["docs/src.md", "docs/unproc.md"]);
  assert.deepEqual(coverage.states.stale, ["docs/stale.md"]);
  assert.deepEqual(coverage.states.pending, ["docs/pending.md"]);
  assert.deepEqual(coverage.states.linked, ["docs/linked.md"]);
  assert.deepEqual(coverage.states.mentioned, ["docs/mentioned.md"]);
  assert.deepEqual(coverage.states.noSuggestions, ["docs/nosug.md"]);
  assert.equal(coverage.verdict, "fail");
});

test("coverage: pending and mentioned never fail the verdict; unprocessed or stale do", () => {
  const records = [
    rec("docs/hub.md", "h1"),
    rec("docs/other.md", "h2", { links: ["docs/hub.md"] }),
    rec("docs/nosug.md", "h3"),
  ];
  const entries = new Map([
    ["docs/hub.md", { path: "docs/hub.md", hash: "h1", proposals: [] }],
    ["docs/other.md", { path: "docs/other.md", hash: "h2", proposals: ["docs/nosug.md"] }],
    ["docs/nosug.md", { path: "docs/nosug.md", hash: "h3", proposals: [] }],
  ]);
  const pass = deriveCoverage({ records, entries });
  assert.equal(pass.verdict, "pass");
  assert.deepEqual(pass.states.linked, ["docs/hub.md"]);
  assert.deepEqual(pass.states.pending, ["docs/other.md"]); // pending never fails
  assert.deepEqual(pass.states.noSuggestions, ["docs/nosug.md"]);

  const unprocessed = deriveCoverage({ records, entries: new Map([...entries].filter(([key]) => key !== "docs/hub.md")) });
  assert.equal(unprocessed.verdict, "fail");
  assert.deepEqual(unprocessed.states.unprocessed, ["docs/hub.md"]);
});

test("coverage: a proposal that became a typed edge counts as accepted with no ledger change", () => {
  const entries = new Map([
    ["docs/a.md", { path: "docs/a.md", hash: "h1", proposals: ["docs/b.md"] }],
    ["docs/b.md", { path: "docs/b.md", hash: "h2", proposals: [] }],
  ]);
  const before = deriveCoverage({ records: [rec("docs/a.md", "h1"), rec("docs/b.md", "h2")], entries });
  assert.deepEqual(before.states.pending, ["docs/a.md"]);
  // b.md now points at a.md through a typed relation — the proposal was accepted.
  const accepted = deriveCoverage({
    records: [
      rec("docs/a.md", "h1"),
      rec("docs/b.md", "h2", { refs: [{ key: "related", value: "A", token: "A", resolved: "docs/a.md", candidates: [] }] }),
    ],
    entries,
  });
  assert.deepEqual(accepted.states.linked, ["docs/a.md"]);
  assert.deepEqual(accepted.states.pending, []);
});

test("coverage: mirrors and excluded documents never appear as unprocessed", () => {
  const records = [
    rec("skills/a.md", "h1"),
    rec("roles/dev/skills/a.md", "h1"),
    rec("source-briefs/brief.md", "h2", { excluded: true }),
  ];
  markMirrors(records, ["roles/**"]);
  const coverage = deriveCoverage({ records, entries: new Map(), config: { exclude: ["**/source-briefs/**"] } });
  assert.deepEqual(coverage.states.unprocessed, ["skills/a.md"]);
  assert.equal(coverage.counts.unprocessed, 1);
});

test("coverage: an empty corpus passes; the output is deterministic", () => {
  const first = deriveCoverage({ records: [], entries: new Map() });
  const second = deriveCoverage({ records: [], entries: new Map() });
  assert.equal(first.verdict, "pass");
  assert.deepEqual(first, second);
});

test("coverage: a document only a mention reaches is mentioned, even without proposals", () => {
  const records = [
    rec("docs/src.md", "h1", { mentions: ["docs/only-mentioned.md"] }),
    rec("docs/only-mentioned.md", "h2"),
  ];
  const entries = new Map([
    ["docs/src.md", { path: "docs/src.md", hash: "h1", proposals: [] }],
    ["docs/only-mentioned.md", { path: "docs/only-mentioned.md", hash: "h2", proposals: [] }],
  ]);
  const coverage = deriveCoverage({ records, entries });
  assert.deepEqual(coverage.states.mentioned, ["docs/only-mentioned.md"]);
  assert.deepEqual(coverage.states.noSuggestions, ["docs/src.md"]);
});
