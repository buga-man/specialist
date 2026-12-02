import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, writeFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, dirname } from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { auditContracts, contractBlocks, contractName, looksLikeImplementationSpec } from "./check-contracts.mjs";

const HERE = dirname(fileURLToPath(import.meta.url));
const SCRIPT = join(HERE, "check-contracts.mjs");

const CLEAN_SPEC = `# Topic — implementation specification

## 3. Contracts
- \`POST /orders\`: the checkout contract
  - Fields/parameters: order id, item list, total
  - Example pair: one request and one response
  - Error table: 400 invalid, 409 conflict
  - Limits: 100 items per order
  - Compatibility: additive for existing consumers
  - Verified by: the orders repo's contract test
- Legacy export feed
  - Fields: row shape unchanged
  - Example: one exported row
  - Errors: 503 upstream
  - Limits: no limits
  - Compatibility: breaking for v1 consumers — migration in two releases
  - Verified by: the warehouse repo's consumer test

## 4. Invariants
1. Order totals are computed once, server-side ([found] src/total.ts:40) — checked by the totals contract test.
2. A cancelled order never re-enters the ledger ([found] src/ledger.ts:12) — arch-review walks this on every branch diff.
`;

const BILINGUAL_SPEC = `## Контракты
- Выгрузка заказов: контракт с витриной
  - Поля: id заказа, сумма, статус
  - Пример: одна строка выгрузки
  - Ошибки: 503 upstream, таймаут
  - Лимиты: нет лимитов
  - Совместимость: аддитивно для текущих потребителей
  - Проверяется: контрактный тест витрины

## Инварианты
1. Итог считается на сервере один раз ([found] src/total.ts:40) — контрактный тест итогов.
`;

test("contracts: a complete block passes and both blocks are seen", () => {
  const findings = auditContracts(CLEAN_SPEC);
  assert.deepEqual(findings, []);
  assert.equal(contractBlocks(CLEAN_SPEC).length, 2);
});

test("contracts: a missing checklist row is named per contract", () => {
  const spec = `## 3. Contracts
- Thin feed: one row
  - Fields: id, total
`;
  const findings = auditContracts(spec);
  const joined = findings.join("\n");
  assert.match(joined, /contract Thin feed/);
  assert.match(joined, /Example pair/);
  assert.match(joined, /Error table/);
  assert.match(joined, /Limits/);
  assert.match(joined, /Compatibility/);
  assert.match(joined, /Verified by/);
  assert.equal(findings.length, 5);
});

test("contracts: breaking without a migration plan is a finding", () => {
  const spec = `## 3. Contracts
- Feed: changed shape
  - Fields: id
  - Example: row
  - Errors: 400
  - Limits: no limits
  - Compatibility: breaking for v1 consumers
  - Verified by: consumer test
`;
  const findings = auditContracts(spec);
  assert.equal(findings.length, 1);
  assert.match(findings[0], /breaking with no migration plan/);
});

test("contracts: an empty Contracts section is a finding, a missing one too", () => {
  assert.match(auditContracts("# spec\n\n## 3. Contracts\n\n## 4. next\n").join(" "), /Contracts section is empty/);
  assert.match(auditContracts("# spec with no contracts\n").join(" "), /no Contracts section/);
});

test("contracts: the bilingual labels pass clean", () => {
  assert.deepEqual(auditContracts(BILINGUAL_SPEC), []);
});

test("invariants: a source and a checking path are both required", () => {
  const spec = `## 3. Contracts
- Feed: the contract
  - Fields: id
  - Example: one row
  - Errors: 400
  - Limits: no limits
  - Compatibility: additive
  - Verified by: the feed test

## 4. Invariants
1. No source at all.
2. A source but no check — [found] src/x.ts:1.
3. A check but no source — covered by the totals contract test.
4. Complete — ([found] src/t.ts:9) verified by the totals contract test.
`;
  const findings = auditContracts(spec);
  assert.equal(findings.length, 4);
  assert.match(findings.join("\n"), /invariant 1: names no source/);
  assert.match(findings.join("\n"), /invariant 1: marks no checking path/);
  assert.match(findings.join("\n"), /invariant 2: marks no checking path/);
  assert.match(findings.join("\n"), /invariant 3: names no source/);
});

test("decisions: a hard-to-reverse record without a date is a finding (the missing contracts section is named beside it)", () => {
  const spec = `## 9. Decisions and rationale
- Hard-to-reverse: the outbox table is public now — two consumers build against it.
- Hard-to-reverse (2026-12-02): the topic naming is frozen.
`;
  const findings = auditContracts(spec);
  assert.equal(findings.length, 2);
  assert.match(findings.join("\n"), /carries no date/);
});

test("helpers: contract names strip markdown and cut at the colon", () => {
  const blocks = contractBlocks(CLEAN_SPEC);
  assert.equal(contractName(blocks[0]), "POST /orders");
  assert.equal(contractName(blocks[1]), "Legacy export feed");
});

test("looksLikeImplementationSpec: slug or Contracts section", () => {
  assert.equal(looksLikeImplementationSpec("2026-12-02-topic-implementation.md", "# no contracts here"), true);
  assert.equal(looksLikeImplementationSpec("2026-12-02-topic.md", "## 3. Contracts\n- x\n"), true);
  assert.equal(looksLikeImplementationSpec("2026-12-02-topic.md", "# plain spec"), false);
});

test("CLI: findings exit 1, clean exits 0, usage and unreadable exit 2, a non-implementation spec is nothing to check", () => {
  const dir = mkdtempSync(join(tmpdir(), "check-contracts-"));
  try {
    const dirty = join(dir, "topic-implementation.md");
    writeFileSync(dirty, "## 3. Contracts\n- thin: one row\n  - Fields: id\n", "utf8");
    const clean = join(dir, "clean-implementation.md");
    writeFileSync(clean, CLEAN_SPEC, "utf8");
    const plain = join(dir, "plain.md");
    writeFileSync(plain, "# a business spec, no contracts\n", "utf8");

    assert.equal(spawnSync(process.execPath, [SCRIPT], { encoding: "utf8" }).status, 2);
    assert.equal(spawnSync(process.execPath, [SCRIPT, dirty], { encoding: "utf8" }).status, 1);
    assert.equal(spawnSync(process.execPath, [SCRIPT, clean], { encoding: "utf8" }).status, 0);
    const plainRun = spawnSync(process.execPath, [SCRIPT, plain], { encoding: "utf8" });
    assert.equal(plainRun.status, 0);
    assert.match(plainRun.stdout, /nothing to check/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
