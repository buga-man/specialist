/**
 * The codemap fixture corpus and its hand-written answer key — the kb-fixture
 * pattern: a deterministic messy mini-project plus expectations that are never
 * derived from the code under test.
 *
 * The corpus exercises, end to end: a barrel re-export chain (named + star),
 * a default import, a namespace import, a dynamic import, a type-only .ts
 * import with extension probing, a Cyrillic class constructed cross-file, a
 * CRLF file, an a↔b import cycle, an external `node:` import (the one honest
 * unresolved call), a test file as a consumer, and an orphan module.
 *
 * Doubles as a CLI printing the key as JSON:
 *   node lib/codemap-fixture.mjs
 * Consumers: codemap-fixture.test.mjs (acceptance), nobody else.
 * Fail-safe: buildCorpus throws when its target is unusable; the key is data.
 */

import { mkdirSync, writeFileSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const CORPUS = {
  "lib/util.mjs": [
    "export function helper(x) { return x + 1; }",
    "export const arrow = (y) => y * 2;",
    "function internalOnly() { return helper(0); }",
    "",
  ].join("\n"),
  // the CRLF file — a checkout with autocrlf must not break anything
  "lib/класы.mjs": "export class Калькулятор { }\r\n",
  "lib/defaults.mjs": "export default function base() { return 0; }\n",
  "lib/barrel.mjs": [
    'export { helper } from "./util.mjs";',
    'export * from "./defaults.mjs";',
    "",
  ].join("\n"),
  "lib/orphan.mjs": "export const lonely = 1;\n",
  "lib/lazy.mjs": "export const sleepy = () => 1;\n",
  "svc/a.mjs": [
    'import { bThing } from "./b.mjs";',
    "export const aThing = () => bThing();",
    "",
  ].join("\n"),
  "svc/b.mjs": [
    'import { aThing } from "./a.mjs";',
    "export function bThing() { return aThing(); }",
    "",
  ].join("\n"),
  "svc/types.ts": "export type Shape = { size: number };\n",
  "svc/сервис.ts": [
    'import type { Shape } from "./types";',
    'import { arrow } from "../lib/util.mjs";',
    "export const area = (s: Shape): number => arrow(s.size);",
    "",
  ].join("\n"),
  "app/main.mjs": [
    'import { helper } from "../lib/barrel.mjs";',
    'import { Калькулятор } from "../lib/класы.mjs";',
    'import Base from "../lib/defaults.mjs";',
    'import * as ns from "../lib/orphan.mjs";',
    'import { readFileSync } from "node:fs";',
    "",
    "export function boot() {",
    "  const box = new Калькулятор();",
    "  const b = new Base();",
    '  readFileSync("x");',
    "  helper(2);",
    "  return b;",
    "}",
    "",
    "export async function lazy() {",
    '  return import("../lib/lazy.mjs");',
    "}",
    "",
  ].join("\n"),
  "tests/main.test.mjs": [
    'import { boot } from "../app/main.mjs";',
    "boot();",
    "",
  ].join("\n"),
};

/** Plant the corpus into a directory (created if needed). */
export function buildCorpus(dir) {
  for (const [rel, text] of Object.entries(CORPUS)) {
    const abs = join(dir, rel);
    mkdirSync(dirname(abs), { recursive: true });
    writeFileSync(abs, text);
  }
  return { root: dir, files: Object.keys(CORPUS).sort() };
}

/** The hand-written answer key — never derived from the code under test. */
export function answerKey() {
  return {
    files: 12,
    unresolved: 1, // the node:fs call in boot
    mainImportResolutions: [
      "lib/barrel.mjs",
      "lib/класы.mjs",
      "lib/defaults.mjs",
      "lib/orphan.mjs",
      null, // node:fs
      "lib/lazy.mjs",
    ],
    starTarget: "lib/defaults.mjs",
    barrelHelperCall: { from: "boot", to: "helper", file: "lib/util.mjs", line: 11 },
    defaultConstruct: { from: "boot", to: "base", file: "lib/defaults.mjs", line: 9 },
    cyrillicConstruct: { from: "boot", to: "Калькулятор", file: "lib/класы.mjs", line: 8 },
    typeOnlyResolution: "svc/types.ts",
    utilImpactDepths: {
      "lib/util.mjs": 0,
      "lib/barrel.mjs": 1,
      "svc/сервис.ts": 1,
      "app/main.mjs": 2,
      "tests/main.test.mjs": 3,
    },
    utilImpactVias: {
      "app/main.mjs": ["helper"],
      "tests/main.test.mjs": ["boot"],
    },
    orphanImpactItems: 3, // root + app/main.mjs + its consumer tests/main.test.mjs
    orphanImpactVia: ["* as ns"],
    orphanImpactSecondVia: ["boot"],
    cycles: [["svc/a.mjs", "svc/b.mjs"]],
    helperCallers: {
      name: "helper",
      definedIn: [{ file: "lib/util.mjs", kind: "function", line: 1, exported: true }],
      calls: [
        { file: "app/main.mjs", from: "boot", line: 11 },
        { file: "lib/util.mjs", from: "internalOnly", line: 3 },
      ],
    },
  };
}

if (fileURLToPath(import.meta.url) === process.argv[1]) {
  process.stdout.write(Buffer.from(JSON.stringify(answerKey(), null, 2) + "\n", "utf8"));
}
