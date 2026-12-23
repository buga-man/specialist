/**
 * Tests for kb-fixture.mjs — the messy-corpus builder. The builder is the
 * acceptance oracle: the corpus it generates is audited, and the answer key it
 * returns — the declared intent, hand-written per plant — is held against the
 * audit's output.
 * Run: node --test skills/kb-index/scripts/lib/kb-fixture.test.mjs
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { buildCorpus } from "./kb-fixture.mjs";

const HERE = dirname(fileURLToPath(import.meta.url));
const KB = join(HERE, "..", "kb.mjs");
const dirs = [];
process.on("exit", () => {
  for (const d of dirs) rmSync(d, { recursive: true, force: true });
});

function kb(dir, ...args) {
  return execFileSync(process.execPath, [KB, ...args, "--project", dir], { encoding: "utf8" });
}

const asFile = (dir, relPath) => join(dir, ...relPath.split("/"));

test("fixture: the generated corpus holds its answer key", () => {
  const dir = mkdtempSync(join(tmpdir(), "kb-fixture-"));
  dirs.push(dir);
  const key = buildCorpus(dir);
  const parsed = JSON.parse(kb(dir, "audit", "--json"));

  assert.equal(parsed.documents, key.documents);
  // Broken links: exactly the planted one, and no percent escapes in a reported target.
  assert.deepEqual(parsed.brokenLinks, key.brokenLinks);
  assert.ok(parsed.brokenLinks.every(({ target }) => !target.includes("%")));
  // Freshness: git answers; the predicates hold the planted lists; the measured
  // false positive — a stamp later than its commit — is in neither.
  assert.equal(parsed.freshness.source, "git");
  assert.deepEqual(parsed.staleDrafts, key.staleDrafts);
  assert.deepEqual(parsed.drifted, key.drifted);
  assert.ok(!parsed.staleDrafts.includes(key.falsePositive));
  assert.ok(!parsed.drifted.includes(key.falsePositive));
  // The freshness split: the edited pair is exactly the uncommitted edit and
  // the untracked file; every committed document is dated by its commit.
  assert.deepEqual([...parsed.freshness.edited].sort(), [...key.freshnessSplit.edited].sort());
  assert.deepEqual([...parsed.freshness.committed].sort(), [...key.freshnessSplit.committed].sort());
  // Cycles: one of each kind.
  assert.deepEqual(parsed.cycleClasses, key.cycleClasses);
  // Ids: the in-domain pair only; the templates named apart.
  assert.deepEqual(parsed.duplicateIds, key.duplicateIds);
  assert.deepEqual(parsed.templateIds, key.templateIds);
  // Status chains: exactly the three planted, the draft-child control absent.
  assert.deepEqual(parsed.statusChains, key.statusChains);
  // The verdict: the true document listed, the false one not.
  assert.deepEqual(parsed.loadBearing, key.loadBearing);
  // Without a configuration the exemption is empty and the structural list is whole.
  assert.deepEqual(parsed.conventionOrphans, []);
  assert.deepEqual([...parsed.orphans].sort(), [...key.orphans].sort());

  // Every counter line of the text carries its criterion.
  const out = kb(dir, "audit");
  const counterLines = out
    .split("\n")
    .filter((line) => line && !line.startsWith(" ") && line !== "kb-index audit");
  assert.ok(counterLines.length >= 11);
  for (const line of counterLines) {
    assert.match(line, /^[a-z][^:(]*\([^)]+\): (?:\d|n\/a)/, `without its criterion: ${line}`);
  }

  // The sweep's plants: both quotes of the contradiction are substrings of
  // their files, the agreeing pair agrees, the previous report exists.
  const bodyOf = (relPath) => readFileSync(asFile(dir, relPath), "utf8");
  assert.ok(bodyOf(key.contradiction.a.path).includes(key.contradiction.a.quote));
  assert.ok(bodyOf(key.contradiction.b.path).includes(key.contradiction.b.quote));
  assert.ok(bodyOf(key.agreeing.a.path).includes(key.agreeing.a.quote));
  assert.ok(bodyOf(key.agreeing.b.path).includes(key.agreeing.b.quote));
  assert.ok(existsSync(asFile(dir, key.previousReport)));

  // With the conventions written, the exempt list holds the filler while the
  // structural list does not move.
  writeFileSync(join(dir, ".kbindex.json"), JSON.stringify({ conventions: ["meta/**", "templates/**"] }));
  const configured = JSON.parse(kb(dir, "audit", "--json"));
  assert.deepEqual([...configured.conventionOrphans].sort(), [...key.conventionOrphans].sort());
  assert.deepEqual(configured.orphans, parsed.orphans);
});

test("fixture edge: the documents option still yields a consistent key and audit", () => {
  const dir = mkdtempSync(join(tmpdir(), "kb-fixture-small-"));
  dirs.push(dir);
  const key = buildCorpus(dir, { documents: 12 });
  const parsed = JSON.parse(kb(dir, "audit", "--json"));
  assert.equal(parsed.documents, key.documents);
  assert.equal(
    key.documents,
    key.freshnessSplit.edited.length + key.freshnessSplit.committed.length,
  );
  assert.ok(key.documents > 0);
});
