/**
 * Tests for kb-mentions.mjs — the implicit edges of a document: the `.md`
 * paths it names in backticks, outside fenced code.
 * Run: node --test skills/kb-index/scripts/lib/kb-mentions.test.mjs
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { extractMentions } from "./kb-mentions.mjs";

const KNOWN = new Set([
  "docs/a.md",
  "docs/sub/b.md",
  "docs/with space/c.md",
  "docs/ру/файл.md",
  "docs/lit/a%20b.md",
]);

test("mentions: a backticked known path is one mention", () => {
  assert.deepEqual(extractMentions("see `docs/a.md` for the rule", "docs/x.md", KNOWN), ["docs/a.md"]);
});

test("mentions: a path inside a fenced code block is not a mention", () => {
  const body = ["```md", "`docs/a.md`", "```", "", "~~~", "`docs/sub/b.md`", "~~~", ""].join("\n");
  assert.deepEqual(extractMentions(body, "docs/x.md", KNOWN), []);
});

test("mentions: a path relative to the document's directory resolves", () => {
  assert.deepEqual(extractMentions("`b.md`", "docs/sub/x.md", KNOWN), ["docs/sub/b.md"]);
  assert.deepEqual(extractMentions("`../a.md`", "docs/sub/x.md", KNOWN), ["docs/a.md"]);
});

test("mentions: a root-relative path resolves when the directory-relative one does not", () => {
  assert.deepEqual(extractMentions("`docs/a.md`", "docs/sub/x.md", KNOWN), ["docs/a.md"]);
  assert.deepEqual(extractMentions("`/docs/a.md`", "docs/sub/x.md", KNOWN), ["docs/a.md"]);
});

test("mentions: an unknown path yields nothing — a broken mention is not a finding", () => {
  assert.deepEqual(extractMentions("`docs/no-such-doc.md` and `docs/*.md`", "docs/x.md", KNOWN), []);
});

test("mentions: a self-reference is dropped", () => {
  assert.deepEqual(extractMentions("`docs/a.md`", "docs/a.md", KNOWN), []);
  assert.deepEqual(extractMentions("`a.md`", "docs/a.md", KNOWN), []);
});

test("mentions: percent-escaped paths decode exactly as linkTargets decodes them", () => {
  // A file whose name literally holds %20 resolves as written…
  assert.deepEqual(extractMentions("`docs/lit/a%20b.md`", "docs/x.md", KNOWN), ["docs/lit/a%20b.md"]);
  // …and an escaped path names the document a renderer would open.
  assert.deepEqual(
    extractMentions("`docs/%D1%80%D1%83/%D1%84%D0%B0%D0%B9%D0%BB.md`", "docs/x.md", KNOWN),
    ["docs/ру/файл.md"],
  );
  assert.deepEqual(extractMentions("`docs/with%20space/c.md`", "docs/x.md", KNOWN), ["docs/with space/c.md"]);
});

test("mentions: a fragment is dropped, an external URL and a bare anchor are not paths", () => {
  assert.deepEqual(extractMentions("`docs/a.md#section`", "docs/x.md", KNOWN), ["docs/a.md"]);
  assert.deepEqual(extractMentions("`https://example.com/docs/a.md` `#anchor`", "docs/x.md", KNOWN), []);
});

test("mentions: duplicates collapse and the result is sorted", () => {
  const body = "`docs/sub/b.md` `docs/a.md` `docs/a.md` `b.md`";
  assert.deepEqual(extractMentions(body, "docs/sub/x.md", KNOWN), ["docs/a.md", "docs/sub/b.md"]);
});

test("mentions: a span holding prose or several paths is not a path", () => {
  assert.deepEqual(extractMentions("`see docs/a.md for the rule`", "docs/x.md", KNOWN), []);
  assert.deepEqual(extractMentions("`docs/a.md, docs/sub/b.md`", "docs/x.md", KNOWN), []);
  assert.deepEqual(extractMentions("`docs/a` `a.txt` `docs/a.md.bak`", "docs/x.md", KNOWN), []);
});

test("mentions: a double-backtick span still names its path", () => {
  assert.deepEqual(extractMentions("``docs/a.md``", "docs/x.md", KNOWN), ["docs/a.md"]);
});

test("mentions: an empty body and a missing known-path set answer with nothing", () => {
  assert.deepEqual(extractMentions("", "docs/x.md", KNOWN), []);
  assert.deepEqual(extractMentions("`docs/a.md`", "docs/x.md", undefined), []);
  assert.deepEqual(extractMentions(undefined, "docs/x.md", KNOWN), []);
});
