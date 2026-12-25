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

test("related: a new region lands above a report's terminal Recurring: line", () => {
  const content = [
    "---", "id: 2026-01-01-x-quality", "status: draft", "---", "",
    "# Report", "", "## Findings", "text", "",
    "Recurring: decisions, correctness", "",
  ].join("\n");
  const block = renderRelatedBlock(ACCEPTED, resolve, "docs/specs/2026-01-01-x-quality.md");
  const out = applyRelatedBlock(content, block, { path: "docs/specs/2026-01-01-x-quality.md" });
  assert.equal(out.changed, true);
  assert.equal(out.action, "inserted");
  assert.ok(out.content.endsWith("Recurring: decisions, correctness\n"));
  assert.ok(out.content.includes(`${block}\n\nRecurring: decisions, correctness\n`));
  // Everything before the terminal line is unchanged, and a re-run replaces in place.
  const before = content.slice(0, content.indexOf("Recurring:"));
  assert.ok(out.content.startsWith(before));
  const again = applyRelatedBlock(out.content, block, { path: "docs/specs/2026-01-01-x-quality.md" });
  assert.equal(again.changed, false);
  assert.equal(again.action, "unchanged");
  // A reciprocal line creating a new region follows the same report contract.
  const line = "- related: [B-1](docs/b.md) — the other side";
  const appended = appendRelatedLine(content, line, { path: "docs/specs/2026-01-01-x-quality.md" });
  assert.equal(appended.changed, true);
  assert.ok(appended.content.endsWith("Recurring: decisions, correctness\n"));
  assert.ok(appended.content.includes(`${RELATED_START}\n## Related\n\n${line}\n${RELATED_END}\n\nRecurring: decisions, correctness\n`));
  // CRLF reports keep their line endings and still end with the terminal line.
  const crlfContent = content.replace(/\n/g, "\r\n");
  const crlfOut = applyRelatedBlock(crlfContent, block.replace(/\n/g, "\r\n"));
  assert.ok(!crlfOut.content.replace(/\r\n/g, "").includes("\n"));
  assert.ok(crlfOut.content.endsWith("Recurring: decisions, correctness\r\n"));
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

test("related: a destination holding a space or a bracket is wrapped in <> and still parses", () => {
  const resolveSpaced = (target) => ({ path: target, id: "", title: "" });
  const block = renderRelatedBlock(
    [{ target: "program/protocols/18.08 - Release management.md", type: "related", reason: "the meeting decisions" }],
    resolveSpaced,
    "wiki/toolbox/guides/gitflow.md",
  );
  assert.match(block, /- related: \[18\.08 - Release management\]\(<\.\.\/\.\.\/\.\.\/program\/protocols\/18\.08 - Release management\.md>\) — the meeting decisions/);
  // Insert into a document without a region, then re-render: a no-op.
  const content = `# Guide\ntext\n`;
  const inserted = applyRelatedBlock(content, block, { path: "wiki/toolbox/guides/gitflow.md" });
  assert.equal(inserted.action, "inserted");
  const again = applyRelatedBlock(inserted.content, block, { path: "wiki/toolbox/guides/gitflow.md" });
  assert.equal(again.changed, false);
  assert.equal(again.action, "unchanged");
  assert.deepEqual(again.removed, []);
  // The wrapped destination is one href for the append dedup as well: the same
  // type and target is already present, so the line is not appended again.
  const line = "- related: [other](<../../../program/protocols/18.08 - Release management.md>) — another reason";
  const appended = appendRelatedLine(inserted.content, line, { path: "wiki/toolbox/guides/gitflow.md" });
  assert.equal(appended.changed, false);
  assert.equal(appended.content, inserted.content);
});

test("related: the link text is the target's title, else its id, else its slug", () => {
  const block = renderRelatedBlock(
    [
      { target: "docs/b.md", type: "related", reason: "r1" },
      { target: "docs/c.md", type: "related", reason: "r2" },
      { target: "docs/d.md", type: "related", reason: "r3" },
    ],
    (target) => {
      if (target === "docs/b.md") return { path: "docs/b.md", id: "B-1", title: "Tasks [draft] list" };
      if (target === "docs/c.md") return { path: "docs/c.md", id: "C-1", title: "" };
      return { path: target, id: "", title: "" };
    },
  );
  assert.match(block, /- related: \[Tasks draft list\]\(docs\/b\.md\) — r1/); // both brackets neutralised, whitespace collapsed
  assert.match(block, /- related: \[C-1\]\(docs\/c\.md\) — r2/);
  assert.match(block, /- related: \[d\]\(docs\/d\.md\) — r3/);
});

test("related: one line per type and target — a repeated pair renders once", () => {
  const block = renderRelatedBlock(
    [
      { target: "docs/b.md", type: "related", reason: "first" },
      { target: "docs/b.md", type: "related", reason: "a duplicate" },
      { target: "docs/b.md", type: "depends_on", reason: "a different type stays" },
    ],
    (target) => ({ path: target, id: "", title: "" }),
  );
  const lines = block.split("\n").filter((line) => line.startsWith("- "));
  assert.equal(lines.length, 2);
  assert.match(lines[0], /^- depends_on: /);
  assert.match(lines[1], /^- related: .*— first$/);
});

test("related: an appended edge line carries its evidence lines together", () => {
  const content = `# A\ntext\n`;
  const out = appendRelatedLine(content, [
    "- related: [B](b.md) — the other side",
    "  - evidence: docs/a.md:12",
  ], { path: "docs/a.md" });
  assert.equal(out.changed, true);
  assert.ok(out.content.includes("- related: [B](b.md) — the other side\n  - evidence: docs/a.md:12\n"));
  // The same edge already present is a no-op, evidence included.
  const again = appendRelatedLine(out.content, [
    "- related: [other](b.md) — another reason",
    "  - evidence: docs/a.md:13",
  ], { path: "docs/a.md" });
  assert.equal(again.changed, false);
  assert.equal(again.content, out.content);
});
