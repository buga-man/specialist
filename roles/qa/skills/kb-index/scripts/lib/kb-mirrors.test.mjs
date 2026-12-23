/**
 * Tests for kb-mirrors.mjs — the canonical document per content hash.
 * Run: node --test skills/kb-index/scripts/lib/kb-mirrors.test.mjs
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { markMirrors } from "./kb-mirrors.mjs";

const rec = (path, hash, extra = {}) => ({ path, hash, links: [], refs: [], mentions: [], ...extra });

test("mirrors: records sharing a content hash form one group; the member outside the derived globs is canonical", () => {
  const records = [
    rec("skills/kb-index/SKILL.md", "h1"),
    rec("roles/dev/skills/kb-index/SKILL.md", "h1"),
    rec("roles/qa/skills/kb-index/SKILL.md", "h1"),
    rec("skills/other/SKILL.md", "h2"),
  ];
  const { groups, findings } = markMirrors(records, ["roles/**"]);
  assert.deepEqual(findings, []);
  assert.equal(groups.length, 1); // only a hash shared by several records is a group
  assert.deepEqual(groups[0].members, [
    "roles/dev/skills/kb-index/SKILL.md",
    "roles/qa/skills/kb-index/SKILL.md",
    "skills/kb-index/SKILL.md",
  ]);
  assert.equal(groups[0].canonical, "skills/kb-index/SKILL.md");
  assert.equal(records[0].mirrorOf, undefined);
  assert.equal(records[1].mirrorOf, "skills/kb-index/SKILL.md");
  assert.equal(records[2].mirrorOf, "skills/kb-index/SKILL.md");
  assert.equal(records[3].mirrorOf, undefined);
});

test("mirrors: a group with no member outside the globs yields no mirrorOf and one finding", () => {
  const records = [rec("roles/dev/README.md", "h1"), rec("roles/qa/README.md", "h1")];
  const { findings } = markMirrors(records, ["roles/**"]);
  assert.equal(records[0].mirrorOf, undefined);
  assert.equal(records[1].mirrorOf, undefined);
  assert.deepEqual(findings, [
    { kind: "no-canonical", hash: "h1", members: ["roles/dev/README.md", "roles/qa/README.md"] },
  ]);
});

test("mirrors: a group with several members outside the globs yields no mirrorOf and one finding", () => {
  const records = [rec("docs/a.md", "h1"), rec("docs/copy/a.md", "h1"), rec("roles/dev/a.md", "h1")];
  const { findings } = markMirrors(records, ["roles/**"]);
  for (const record of records) assert.equal(record.mirrorOf, undefined);
  assert.deepEqual(findings, [
    { kind: "ambiguous-canonical", hash: "h1", members: ["docs/a.md", "docs/copy/a.md", "roles/dev/a.md"] },
  ]);
});

test("mirrors: an empty derived list yields no mirrorOf at all — nothing is guessed", () => {
  const records = [rec("skills/a.md", "h1"), rec("roles/dev/a.md", "h1")];
  const { groups, findings } = markMirrors(records, []);
  assert.deepEqual(findings, []);
  assert.deepEqual(groups, []);
  for (const record of records) assert.equal(record.mirrorOf, undefined);
});

test("mirrors: an excluded document keeps its metadata and still participates by hash", () => {
  const records = [
    rec("docs/a.md", "h1", { id: "A-1", excluded: true }),
    rec("roles/dev/a.md", "h1", { id: "A-1" }),
  ];
  const { findings } = markMirrors(records, ["roles/**"]);
  assert.deepEqual(findings, []);
  assert.equal(records[0].id, "A-1");
  assert.equal(records[1].mirrorOf, "docs/a.md");
});

test("mirrors: a mirrorOf left by an earlier pass is cleared when the group changes", () => {
  const records = [
    rec("skills/a.md", "h1", { mirrorOf: "roles/dev/a.md" }),
    rec("roles/dev/a.md", "h2", { mirrorOf: "skills/a.md" }),
  ];
  const { findings } = markMirrors(records, ["roles/**"]);
  assert.deepEqual(findings, []);
  assert.equal(records[0].mirrorOf, undefined);
  assert.equal(records[1].mirrorOf, undefined); // different hashes now — two groups of one
});

test("mirrors: a record without a hash is its own group and never a mirror", () => {
  const records = [rec("docs/a.md", undefined), rec("roles/dev/a.md", undefined)];
  const { groups, findings } = markMirrors(records, ["roles/**"]);
  assert.deepEqual(findings, []);
  assert.deepEqual(groups, []);
  for (const record of records) assert.equal(record.mirrorOf, undefined);
});

test("mirrors: the pass is deterministic — groups and findings sorted by path", () => {
  const build = () => [
    rec("roles/qa/b.md", "h2"),
    rec("roles/dev/b.md", "h2"),
    rec("skills/b.md", "h2"),
    rec("roles/dev/a.md", "h1"),
    rec("roles/qa/a.md", "h1"),
  ];
  const first = markMirrors(build(), ["roles/**"]);
  const second = markMirrors(build(), ["roles/**"]);
  assert.deepEqual(first, second);
  assert.deepEqual(
    first.groups.map((group) => group.canonical),
    ["skills/b.md"],
  );
  assert.deepEqual(first.findings.map((finding) => finding.hash), ["h1"]);
});
