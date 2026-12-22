/**
 * Tests for skills/brainstorm/scripts/check-ambiguity.mjs.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { checkAmbiguity } from "./check-ambiguity.mjs";

const HERE = dirname(fileURLToPath(import.meta.url));
const SCRIPT = join(HERE, "check-ambiguity.mjs");

const CLEAN = [
  "# Checkout — business specification",
  "",
  "## 1. Business summary",
  "Customers abandon the address form quickly — this sentence is prose, not a criterion.",
  "",
  "## 4. Acceptance criteria",
  "1. When a customer confirms an order, the system shall create it within 2 steps and 5 seconds. (must) — Verify: manual — PM observes the time.",
  "2. While the cart is empty, the checkout button shall be disabled. (must) — Verify: manual check.",
  "",
].join("\n");

const BAD = [
  "# Spec",
  "",
  "## 4. Acceptance criteria",
  "1. When the customer clicks pay, the system shall respond quickly and be user-friendly. (must) — Verify: manual.",
  "2. При оформлении заказа система должна работать быстро и удобно, и т.д. (must) — Проверка: вручную.",
  "3. The report shall be generated approximately at the end of the day. (must) — Verify: manual.",
  "4. When the order is saved, TBD. (must) — Verify: manual.",
  "",
].join("\n");

test("check-ambiguity: a clean spec exits 0 and ignores prose outside the criteria", () => {
  const dir = mkdtempSync(join(tmpdir(), "ambiguity-check-"));
  try {
    const file = join(dir, "spec.md");
    writeFileSync(file, CLEAN);
    assert.deepEqual(checkAmbiguity(CLEAN).findings, []);
    const res = spawnSync(process.execPath, [SCRIPT, file], { encoding: "utf8" });
    assert.equal(res.status, 0, res.stdout + res.stderr);
    assert.match(res.stdout, /clean/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("check-ambiguity: English and Russian vague wording plus bare TBD are findings", () => {
  const text = checkAmbiguity(BAD).findings.join("\n");
  assert.match(text, /vague wording "quickly"/);
  assert.match(text, /vague wording "user-friendly"/);
  assert.match(text, /vague wording "быстро"/);
  assert.match(text, /vague wording "удобно"/);
  assert.match(text, /vague wording "и т\.д\."/);
  assert.match(text, /vague wording "approximately"/);
  assert.match(text, /bare TBD/);
});

test("check-ambiguity: a CLI run on a bad spec exits 1; a TBD with a validation path is allowed", () => {
  const dir = mkdtempSync(join(tmpdir(), "ambiguity-check-"));
  try {
    const file = join(dir, "spec.md");
    writeFileSync(file, BAD);
    const res = spawnSync(process.execPath, [SCRIPT, file], { encoding: "utf8" });
    assert.equal(res.status, 1);
    const ok = "# Spec\n\n## 4. Acceptance criteria\n1. When saved, status is TBD — needs validation via owner interview. (must) — Verify: manual.\n";
    assert.ok(!checkAmbiguity(ok).findings.some((f) => /bare TBD/.test(f)));
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("check-ambiguity: empty input is clean and fenced wording is ignored", () => {
  assert.deepEqual(checkAmbiguity("").findings, []);
  const fenced = [
    "# Spec",
    "",
    "## 4. Acceptance criteria",
    "```md",
    "1. The system shall respond quickly.",
    "```",
    "",
  ].join("\n");
  assert.deepEqual(checkAmbiguity(fenced).findings, []);
});
