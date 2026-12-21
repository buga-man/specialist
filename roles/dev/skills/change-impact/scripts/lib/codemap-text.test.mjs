/**
 * Unit tests for the code map text kernel — the string utilities every
 * language parser shares.
 * Run: node --test skills/change-impact/scripts/lib/codemap-text.test.mjs
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  ID,
  ID_BODY,
  ID_HEAD,
  ID_RE,
  isIdentifier,
  lineStarts,
  lineOf,
  braceDepthAt,
  dirOf,
  dottedSegments,
  bodyRange,
} from "./codemap-text.mjs";

test("isIdentifier: unicode letters, digits and the underscore — no leading digit, no hyphen", () => {
  assert.equal(isIdentifier("abc"), true);
  assert.equal(isIdentifier("Класс"), true);
  assert.equal(isIdentifier("été"), true);
  assert.equal(isIdentifier("a1"), true);
  assert.equal(isIdentifier("_x"), true);
  assert.equal(isIdentifier("$x"), true);
  assert.equal(isIdentifier("1a"), false);
  assert.equal(isIdentifier("a-b"), false);
  assert.equal(isIdentifier("a b"), false);
  assert.equal(isIdentifier(""), false);
});

test("the identifier classes are exported as unicode-class sources, never the ASCII shorthand", () => {
  assert.equal(ID_HEAD, "\\p{L}\\p{Nl}$_");
  assert.equal(ID_BODY, "\\p{L}\\p{Nl}\\p{Mn}\\p{Mc}\\p{Nd}\\p{Pc}$_");
  assert.equal(ID, "[" + ID_HEAD + "][" + ID_BODY + "]*");
  assert.equal(ID_RE.flags, "u");
});

test("lineStarts: the offset of every line, and lineOf counts from one", () => {
  const starts = lineStarts("a\nb\nccc\n");
  assert.deepEqual(starts, [0, 2, 4, 8]);
  assert.equal(lineOf(starts, 0), 1);
  assert.equal(lineOf(starts, 2), 2);
  assert.equal(lineOf(starts, 4), 3);
  assert.equal(lineOf(starts, 7), 3);
  assert.equal(lineOf(starts, 8), 4);
  assert.deepEqual(lineStarts(""), [0]);
  assert.deepEqual(lineStarts("a\nb"), [0, 2]);
});

test("braceDepthAt: the depth at every offset, and it never goes below zero", () => {
  assert.deepEqual(braceDepthAt("a{b}c{}"), [0, 1, 1, 0, 0, 1, 0]);
  assert.deepEqual(braceDepthAt("}"), [0]);
  assert.deepEqual(braceDepthAt(""), []);
});

test("dirOf: the posix dirname of a module path", () => {
  assert.equal(dirOf("a/b/c.py"), "a/b");
  assert.equal(dirOf("a.py"), "");
  assert.equal(dirOf("a/b/"), "a/b");
});

test("dottedSegments: a dotted name split into segments — an empty name has none", () => {
  assert.deepEqual(dottedSegments("a.b.c"), ["a", "b", "c"]);
  assert.deepEqual(dottedSegments("a"), ["a"]);
  assert.deepEqual(dottedSegments(""), []);
});

test("bodyRange: the end of a braced declaration, and a params brace is skipped", () => {
  assert.deepEqual(bodyRange("function f() { return 1; }", 12), { end: 25 });
  assert.deepEqual(bodyRange("function f(a: {x: number}) { g(); }", 12), { end: 34 });
  assert.deepEqual(bodyRange("const x = 1;", 0), { end: 11 });
  assert.deepEqual(bodyRange("const x = 1", 0), { end: 10 });
});
