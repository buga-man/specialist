/**
 * Tests for weave-apply.mjs — the frontmatter applier: dry-run by default, the
 * text pure and formatting-preserving.
 * Run: node --test skills/kb-weave/scripts/lib/weave-apply.test.mjs
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { applyMetadata } from "./weave-apply.mjs";

const doc = (front, body = "## Section\ntext\n") => `---\n${Array.isArray(front) ? front.join("\n") : front}\n---\n\n${body}`;

test("apply: an absent field is appended before the closing fence; the body is byte-identical", () => {
  const content = doc(["id: A-1", 'title: "Pallet notes"', "status: draft"]);
  const out = applyMetadata(content, { "doc-type": "spec" }, { path: "docs/a.md" });
  assert.equal(out.changed, true);
  assert.deepEqual(out.findings, []);
  assert.equal(out.content, doc(["id: A-1", 'title: "Pallet notes"', "status: draft", "doc-type: spec"]));
  assert.equal(out.added["doc-type"], "spec");
});

test("apply: an existing value is kept — the same value is a no-op, a different one is a finding, never an overwrite", () => {
  const content = doc(["id: A-1", "status: draft"]);
  const same = applyMetadata(content, { status: "draft" }, { path: "docs/a.md" });
  assert.equal(same.changed, false);
  assert.equal(same.content, content);
  assert.deepEqual(same.findings, []);

  const conflict = applyMetadata(content, { status: "approved" }, { path: "docs/a.md" });
  assert.equal(conflict.changed, false);
  assert.equal(conflict.content, content);
  assert.deepEqual(conflict.findings.map((f) => [f.rule, f.field]), [["conflict", "status"]]);
});

test("apply: a list value renders inline; a nested map and a quoted value survive untouched", () => {
  const content = doc([
    "id: A-1",
    "title: 'A quoted title'",
    "owner:",
    "  name: Platform",
    "  team: QC",
    "status: draft",
  ]);
  const out = applyMetadata(content, { related: ["B-1", "docs/c.md"] }, { path: "docs/a.md" });
  assert.equal(out.changed, true);
  assert.ok(out.content.includes("title: 'A quoted title'"));
  assert.ok(out.content.includes("owner:\n  name: Platform\n  team: QC"));
  assert.ok(out.content.includes("related: [B-1, docs/c.md]"));
});

test("apply: CRLF documents stay CRLF", () => {
  const content = doc(["id: A-1"]).replace(/\n/g, "\r\n");
  const out = applyMetadata(content, { status: "approved" }, { path: "docs/a.md" });
  assert.equal(out.changed, true);
  assert.ok(!out.content.replace(/\r\n/g, "").includes("\n")); // every newline is CRLF
  assert.ok(out.content.includes("status: approved\r\n"));
});

test("apply: a document without frontmatter is refused, never given one silently", () => {
  const content = "# A plain document\n\ntext\n";
  const out = applyMetadata(content, { status: "approved" }, { path: "docs/a.md" });
  assert.equal(out.changed, false);
  assert.equal(out.content, content);
  assert.deepEqual(out.findings.map((f) => f.rule), ["no-frontmatter"]);
});

test("apply: a document under docs/plans or docs/chains is refused for every field", () => {
  const content = doc(["id: PLAN-1", "status: draft"]);
  for (const path of ["docs/plans/p.md", "docs/chains/x-y/plans/p.md", "docs/chains/x-y/spec.md"]) {
    const out = applyMetadata(content, { status: "approved", "doc-type": "plan", owner: "me" }, { path });
    assert.equal(out.changed, false);
    assert.equal(out.content, content);
    assert.ok(out.findings.every((f) => f.rule === "gate-document"), JSON.stringify(out.findings));
    assert.equal(out.findings.length, 3);
  }
});

test("apply: a scalar quoting style is chosen only for what needs quoting; integers stay integers", () => {
  const content = doc(["id: A-1"]);
  const out = applyMetadata(content, { priority: 3, label: "needs: quoting" }, { path: "docs/a.md" });
  assert.ok(out.content.includes("priority: 3"));
  assert.ok(out.content.includes('label: "needs: quoting"'));
});

test("apply: a field name that is not a plain identifier is a finding, never a line in the frontmatter", () => {
  const content = doc(["id: A-1"]);
  const out = applyMetadata(content, { "evil\nstatus": "approved", ok: "v" }, { path: "docs/a.md" });
  assert.equal(out.changed, true);
  assert.deepEqual(out.findings.map((f) => f.rule), ["field-name"]);
  assert.ok(!out.content.includes("evil"));
  assert.ok(out.content.includes("ok: v"));
});

test("apply: a path that leaves the project is refused, and a plan stays refused under a non-canonical spelling", () => {
  const content = doc(["id: PLAN-1", "status: draft"]);
  for (const path of ["../outside.md", "/etc/passwd", "C:/x.md"]) {
    const out = applyMetadata(content, { owner: "me" }, { path });
    assert.equal(out.changed, false, path);
    assert.deepEqual(out.findings.map((f) => f.rule), ["unsafe-path"], path);
  }
  for (const path of ["./docs/plans/p.md", "docs\\plans\\p.md"]) {
    const out = applyMetadata(content, { owner: "me" }, { path });
    assert.equal(out.changed, false, path);
    assert.deepEqual(out.findings.map((f) => f.rule), ["gate-document"], path);
  }
});

test("apply: a document with mixed line endings keeps its body byte-identical", () => {
  const content = "---\r\nid: A-1\r\n---\r\n\n## S\nline one\nline two\n";
  const out = applyMetadata(content, { status: "approved" }, { path: "docs/a.md" });
  assert.equal(out.changed, true);
  assert.ok(out.content.includes("status: approved\r\n")); // the new line takes the frontmatter's ending
  assert.ok(out.content.endsWith("---\r\n\n## S\nline one\nline two\n")); // the LF body survived
});

test("apply: a value written with escaped quotes reads back equal — a re-apply is not a false conflict", () => {
  const content = doc(["id: A-1"]);
  const first = applyMetadata(content, { title: 'He said "hi": there' }, { path: "docs/a.md" });
  assert.equal(first.changed, true);
  const second = applyMetadata(first.content, { title: 'He said "hi": there' }, { path: "docs/a.md" });
  assert.equal(second.changed, false);
  assert.deepEqual(second.findings, []);
});

test("apply: the output is deterministic and idempotent", () => {
  const content = doc(["id: A-1"]);
  const first = applyMetadata(content, { status: "approved", "doc-type": "spec" }, { path: "docs/a.md" });
  const second = applyMetadata(first.content, { status: "approved", "doc-type": "spec" }, { path: "docs/a.md" });
  assert.equal(second.changed, false);
  assert.equal(second.content, first.content);
  const again = applyMetadata(content, { "doc-type": "spec", status: "approved" }, { path: "docs/a.md" });
  assert.equal(again.content, first.content);
});

test("apply: a thematic --- with no fields is body, not frontmatter — refused as no-frontmatter", () => {
  const content = "---\n\n# Title\n\ntext\n\n---\n\nmore\n";
  const out = applyMetadata(content, { status: "approved" }, { path: "docs/a.md" });
  assert.equal(out.changed, false);
  assert.equal(out.content, content);
  assert.deepEqual(out.findings.map((f) => f.rule), ["no-frontmatter"]);
});
