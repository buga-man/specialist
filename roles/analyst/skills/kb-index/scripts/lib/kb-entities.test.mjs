/**
 * Tests for kb-entities.mjs — the identifiers a corpus names its things by.
 * Run: node --test skills/kb-index/scripts/lib/kb-entities.test.mjs
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { buildEntityMap, documentEntities } from "./kb-entities.mjs";

test("entities: card ids, merge requests and codes are found with the line they sit on", () => {
  const body = [
    "## Сигнал",
    "Карточка Ф1-RB-09 разбирает подход из design.md.",
    "Смежная карточка Ф2-PL-06b и MR-7 (!54) разобраны в ADR-001.",
    "Контракт К21 и SPEC-CORE-005 — тоже.",
  ].join("\n");
  assert.deepEqual(
    documentEntities(body, 10).map((item) => [item.entity, item.kind, item.line]),
    [
      ["!54", "mr", 12],
      ["ADR-001", "code", 12],
      ["MR-7", "mr", 12],
      ["SPEC-CORE-005", "code", 13],
      ["К21", "code", 13],
      ["Ф1-RB-09", "card", 11],
      ["Ф2-PL-06b", "card", 12],
    ],
  );
});

test("entities: a frontmatter origin is an entity of its own; the first occurrence wins", () => {
  const found = documentEntities("text Ф1-RB-09 and again Ф1-RB-09\n", 1, { source: "frontend/mfe-techard/docs/audit.md" }, ["source"]);
  assert.deepEqual(found, [
    { entity: "frontend/mfe-techard/docs/audit.md", kind: "origin", line: 1 },
    { entity: "Ф1-RB-09", kind: "card", line: 1 },
  ]);
});

test("entities: the map is entity → documents with lines, sorted, and keeps a lone identifier", () => {
  const map = buildEntityMap([
    { path: "docs/b.md", entities: [{ entity: "Ф1-RB-09", kind: "card", line: 4 }] },
    { path: "docs/a.md", entities: [{ entity: "Ф1-RB-09", kind: "card", line: 9 }, { entity: "К5", kind: "code", line: 2 }] },
  ]);
  assert.deepEqual(map, [
    { entity: "К5", kind: "code", documents: [{ path: "docs/a.md", line: 2 }] },
    { entity: "Ф1-RB-09", kind: "card", documents: [{ path: "docs/a.md", line: 9 }, { path: "docs/b.md", line: 4 }] },
  ]);
  assert.deepEqual(buildEntityMap([]), []);
});
