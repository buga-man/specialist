/**
 * Tests for skills/product-glossary/scripts/glossary-check.mjs.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { checkGlossary } from "./glossary-check.mjs";

const HERE = dirname(fileURLToPath(import.meta.url));
const SCRIPT = join(HERE, "glossary-check.mjs");

const CLEAN = `# Product glossary

| Term | Definition | Synonyms / avoid | Owner |
|---|---|---|---|
| Checkout | The step where a customer confirms an order and pays for it. | basket (avoid); order form | A. Petrova, PM |
| Order | A confirmed request to buy one or more items. | purchase (avoid); request | Warehouse lead |
`;

test("glossary-check: a clean glossary exits 0", () => {
  const dir = mkdtempSync(join(tmpdir(), "glossary-check-"));
  try {
    const file = join(dir, "glossary.md");
    writeFileSync(file, CLEAN);
    assert.deepEqual(checkGlossary(CLEAN).findings, []);
    const res = spawnSync(process.execPath, [SCRIPT, file], { encoding: "utf8" });
    assert.equal(res.status, 0, res.stdout + res.stderr);
    assert.match(res.stdout, /clean/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("glossary-check: duplicate terms, synonym conflicts and empty definitions/owners are named", () => {
  const broken = `# Product glossary

| Term | Definition | Synonyms / avoid | Owner |
|---|---|---|---|
| Checkout | The step where a customer pays. | basket (avoid); order form | A. Petrova |
| Order | A confirmed request to buy. | order form | Warehouse lead |
| Basket |  | — |  |
| Checkout | Another checkout definition. | — | PM |
| Refund | Money returned to the customer. | — | TBD |
`;
  const text = checkGlossary(broken).findings.join("\n");
  assert.match(text, /term "Order": synonym "order form" conflicts with term "Checkout"/);
  assert.match(text, /term "Basket": missing definition/);
  assert.match(text, /term "Basket": missing owner/);
  assert.match(text, /term "Checkout": duplicates term "Checkout"/);
  assert.match(text, /term "Refund": bare TBD in column "Owner"/);
});

test("glossary-check: a file without the glossary table is a finding", () => {
  const r = checkGlossary("# Glossary\n\nNo table.\n");
  assert.match(r.findings.join("\n"), /missing glossary table/);
});

test("glossary-check: a header-only table is clean; missing columns are named", () => {
  const headerOnly = "# Product glossary\n\n| Term | Definition | Synonyms / avoid | Owner |\n|---|---|---|---|\n";
  assert.deepEqual(checkGlossary(headerOnly).findings, []);
  const noCols = "# Product glossary\n\n| Term | Definition |\n|---|---|\n| Checkout | Pay for an order. |\n";
  const text = checkGlossary(noCols).findings.join("\n");
  assert.match(text, /no Synonyms \/ avoid column/);
  assert.match(text, /no Owner column/);
});
