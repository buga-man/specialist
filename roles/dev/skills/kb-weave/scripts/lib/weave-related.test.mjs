/**
 * Tests for weave-related.mjs — the `## Related` block as one marked region.
 * Run: node --test skills/kb-weave/scripts/lib/weave-related.test.mjs
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  RELATED_END,
  RELATED_START,
  anchorSlug,
  appendRelatedLine,
  applyRelatedBlock,
  currentRelatedRegion,
  renderRelatedBlock,
} from "./weave-related.mjs";

const ACCEPTED = [
  { target: "docs/b.md", type: "related", reason: "shared pallet terms" },
  { target: "B-1", type: "depends_on", reason: "waits for the spec" },
  { target: "docs/c.md", type: "related", reason: "same chain" },
];

const resolve = (target) => {
  if (target === "B-1") return { path: "docs/b.md", id: "B-1" };
  if (target === "docs/b.md") return { path: "docs/b.md", id: "B-1" };
  return { path: target, id: "" };
};

test("related: the block is rendered from accepted edges grouped by type, as markdown links with reasons", () => {
  const block = renderRelatedBlock(ACCEPTED, resolve);
  assert.ok(block.startsWith(RELATED_START));
  assert.ok(block.endsWith(RELATED_END));
  assert.match(block, /## Related/);
  const lines = block.split("\n").filter((line) => line.startsWith("- "));
  assert.deepEqual(lines, [
    "- depends_on: [B-1](docs/b.md) — waits for the spec",
    "- related: [B-1](docs/b.md) — shared pallet terms",
    "- related: [c](docs/c.md) — same chain", // no id — the slug is the token, never a title
  ]);
});

test("related: the href is relative to the document's directory when the from-path is given", () => {
  const block = renderRelatedBlock(ACCEPTED, resolve, "docs/a.md");
  assert.match(block, /- related: \[B-1\]\(b\.md\) — shared pallet terms/);
  const nested = renderRelatedBlock([{ target: "docs/sub/c.md", type: "related", reason: "r" }], resolve, "docs/plans/p.md");
  assert.match(nested, /- related: \[c\]\(\.\.\/sub\/c\.md\)/);
});

test("related: a document without the block gets one appended at the end of the body", () => {
  const content = "---\nid: A-1\n---\n\n## Section\ntext\n";
  const block = renderRelatedBlock(ACCEPTED, resolve);
  const out = applyRelatedBlock(content, block);
  assert.equal(out.changed, true);
  assert.equal(out.action, "inserted");
  assert.ok(out.content.startsWith("---\nid: A-1\n---\n\n## Section\ntext\n"));
  assert.ok(out.content.includes(RELATED_START));
  assert.ok(out.content.trimEnd().endsWith(RELATED_END));
});

test("related: a re-run replaces exactly that region and never duplicates it", () => {
  const content = "---\nid: A-1\n---\n\n## Section\ntext\n";
  const block = renderRelatedBlock(ACCEPTED, resolve);
  const first = applyRelatedBlock(content, block);
  const second = applyRelatedBlock(first.content, block);
  assert.equal(second.changed, false);
  assert.equal(second.content, first.content);
  assert.equal(second.action, "unchanged");
  assert.equal((second.content.match(new RegExp(RELATED_START, "g")) || []).length, 1);
  const third = applyRelatedBlock(first.content, renderRelatedBlock(ACCEPTED.slice(0, 1), resolve));
  assert.equal(third.changed, true);
  assert.equal(third.action, "replaced");
  assert.ok(third.content.includes("shared pallet terms"));
  assert.ok(!third.content.includes("waits for the spec"));
  assert.ok(third.content.includes("## Section\ntext\n")); // nothing else moved
});

test("related: a hand-written ## Related section without the markers is left alone and reported", () => {
  const content = "---\nid: A-1\n---\n\n## Section\ntext\n\n## Related\n\n- hand written line\n";
  const out = applyRelatedBlock(content, renderRelatedBlock(ACCEPTED, resolve));
  assert.equal(out.changed, false);
  assert.equal(out.content, content);
  assert.deepEqual(out.findings.map((f) => f.rule), ["manual-related"]);
});

test("related: unbalanced markers are refused and reported", () => {
  const content = `---\nid: A-1\n---\n\n## Section\n${RELATED_START}\n- stray\n`;
  const out = applyRelatedBlock(content, renderRelatedBlock(ACCEPTED, resolve));
  assert.equal(out.changed, false);
  assert.equal(out.content, content);
  assert.deepEqual(out.findings.map((f) => f.rule), ["unbalanced-markers"]);
});

test("related: markers named inside a line own no region — the body is left alone and reported", () => {
  const content = [
    "---", "id: A-1", "---", "", "## S",
    "the block sits inside `<!-- kb-weave:related -->` and `<!-- /kb-weave:related -->` — a re-run replaces it",
    "",
  ].join("\n");
  const out = applyRelatedBlock(content, renderRelatedBlock(ACCEPTED, resolve));
  assert.equal(out.changed, false);
  assert.equal(out.content, content);
  assert.deepEqual(out.findings.map((f) => f.rule), ["manual-related"]);
});

test("related: markers inside a fenced code block are an example, not a region", () => {
  const content = [
    "---", "id: A-1", "---", "", "## S", "text", "", "```md",
    "<!-- kb-weave:related -->", "## Related", "<!-- /kb-weave:related -->", "```", "",
  ].join("\n");
  const out = applyRelatedBlock(content, renderRelatedBlock(ACCEPTED, resolve));
  assert.equal(out.changed, false);
  assert.equal(out.content, content);
  assert.deepEqual(out.findings.map((f) => f.rule), ["manual-related"]);
});

test("related: the anchors of existing headings and the gate's body lines are untouched", () => {
  const content = [
    "---", "id: PLAN-1", "---", "", "## Task 1", "- Files: `src/a.mjs`", "- Done: abc123", "", "## Other", "text", "",
  ].join("\n");
  const out = applyRelatedBlock(content, renderRelatedBlock(ACCEPTED, resolve));
  assert.equal(out.changed, true);
  assert.ok(out.content.includes("## Task 1\n- Files: `src/a.mjs`\n- Done: abc123\n\n## Other\ntext\n"));
  assert.ok(out.content.endsWith(`${RELATED_END}\n`));
});

test("related: a smaller block names the lines it would drop", () => {
  const content = "---\nid: A-1\n---\n\n## Section\ntext\n";
  const first = applyRelatedBlock(content, renderRelatedBlock(ACCEPTED, resolve));
  const smaller = applyRelatedBlock(first.content, renderRelatedBlock(ACCEPTED.slice(0, 1), resolve));
  assert.equal(smaller.action, "replaced");
  assert.deepEqual(smaller.removed, [
    "- depends_on: [B-1](docs/b.md) — waits for the spec",
    "- related: [c](docs/c.md) — same chain",
  ]);
  assert.deepEqual(applyRelatedBlock(first.content, renderRelatedBlock(ACCEPTED, resolve)).removed, []);
});

test("related: an append into a document that ends inside a fence is refused", () => {
  const content = ["---", "id: A-1", "---", "", "## S", "text", "", "```md", "code"].join("\n");
  const out = applyRelatedBlock(content, renderRelatedBlock(ACCEPTED, resolve));
  assert.equal(out.changed, false);
  assert.equal(out.content, content);
  assert.deepEqual(out.findings.map((finding) => finding.rule), ["open-fence"]);
});

test("related: a section anchor rides in the href and the evidence under the edge", () => {
  const block = renderRelatedBlock(
    [{ target: "docs/b.md", type: "addresses", reason: "phase 0.4 answers it", anchor: "04-phase", evidence: { path: "docs/a.md", line: 12 } }],
    resolve,
    "docs/a.md",
  );
  assert.match(block, /- addresses: \[B-1\]\(b\.md#04-phase\) — phase 0\.4 answers it/);
  assert.match(block, /\n {2}- evidence: docs\/a\.md:12\n/);
  // An evidence line is not an edge: re-rendering without it drops nothing.
  const plain = renderRelatedBlock([{ target: "docs/b.md", type: "addresses", reason: "phase 0.4 answers it", anchor: "04-phase" }], resolve, "docs/a.md");
  const applied = applyRelatedBlock("body\n", block);
  assert.deepEqual(applyRelatedBlock(applied.content, plain).removed, []);
  assert.equal(anchorSlug("0.4 Phase"), "04-phase");
});

test("related: CRLF documents stay CRLF and the output is deterministic", () => {
  const content = "---\r\nid: A-1\r\n---\r\n\r\n## S\r\ntext\r\n";
  const block = renderRelatedBlock(ACCEPTED, resolve);
  const out = applyRelatedBlock(content, block);
  assert.ok(!out.content.replace(/\r\n/g, "").includes("\n"));
  const again = applyRelatedBlock(content, block);
  assert.equal(again.content, out.content);
});

test("related: marker pairing needs exactly one closed pair — a stray start or a second pair is unbalanced", () => {
  const block = renderRelatedBlock(ACCEPTED, resolve);
  const strayStart = `${RELATED_START}\nstray prose\n\n${block}\n`;
  const one = applyRelatedBlock(strayStart, renderRelatedBlock(ACCEPTED.slice(0, 1), resolve));
  assert.equal(one.changed, false);
  assert.equal(one.content, strayStart);
  assert.deepEqual(one.findings.map((f) => f.rule), ["unbalanced-markers"]);

  const doubled = `${block}\n\n${block}\n`;
  const two = applyRelatedBlock(doubled, renderRelatedBlock(ACCEPTED.slice(0, 1), resolve));
  assert.equal(two.changed, false);
  assert.equal(two.content, doubled);
  assert.deepEqual(two.findings.map((f) => f.rule), ["unbalanced-markers"]);
});

test("related: an appended line keeps the region's evidence and anchored edge and is idempotent by type and target", () => {
  const content = [
    "---", "id: B-1", "---", "", "## S", "text", "",
    RELATED_START, "## Related", "",
    "- addresses: [A-1](a.md#04-phase) — anchored edge",
    "  - evidence: docs/a.md:12",
    RELATED_END, "",
  ].join("\n");
  const region = currentRelatedRegion(content);
  assert.equal(region.found, true);
  assert.match(region.text, /- addresses: \[A-1\]\(a\.md#04-phase\) — anchored edge/);
  assert.match(region.text, /\n {2}- evidence: docs\/a\.md:12/);

  const line = "- related: [S-1](signal.md) — the other side";
  const out = appendRelatedLine(content, line, { path: "docs/b.md" });
  assert.equal(out.changed, true);
  assert.equal(out.action, "inserted");
  assert.ok(out.content.includes("- addresses: [A-1](a.md#04-phase) — anchored edge"));
  assert.ok(out.content.includes("  - evidence: docs/a.md:12"));
  assert.ok(out.content.indexOf(line) > out.content.indexOf("evidence: docs/a.md:12"));
  assert.ok(out.content.indexOf(line) < out.content.indexOf(RELATED_END));

  const again = appendRelatedLine(out.content, "- related: [other](signal.md) — another reason", { path: "docs/b.md" });
  assert.equal(again.changed, false);
  assert.equal(again.action, "unchanged");
  assert.equal(again.content, out.content);
});
