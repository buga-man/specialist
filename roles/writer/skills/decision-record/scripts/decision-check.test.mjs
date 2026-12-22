/**
 * Tests for skills/decision-record/scripts/decision-check.mjs.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { checkDecisionLog } from "./decision-check.mjs";

const HERE = dirname(fileURLToPath(import.meta.url));
const SCRIPT = join(HERE, "decision-check.mjs");

const DECISION = `---
id: 2026-12-14-checkout-scope
status: accepted
last-updated: 2026-12-14
---

# Shorten checkout scope — product decision

- Decision owner: A. Petrova, PM
- Date: 2026-12-14
- Review date: 2027-01-15

## Decision
We will shorten the checkout to two steps before adding new payment methods.

## Context and problem
Checkout drop-off is highest on the address form; see the shorten-checkout initiative.

## Options considered
| Option | Why chosen or why not |
|---|---|
| Shorten the existing form | Chosen: removes the measured drop-off step |
| Do nothing | Not chosen: drop-off stays at 62% |

## Consequences
Payment methods move to the next discovery pass.

## Links
- Initiative: 2026-12-14-shorten-checkout.md
`;

const SUPERSEDED = `---
id: 2026-12-10-old
status: superseded
last-updated: 2026-12-14
---

# Old decision

- Decision owner: A. Petrova, PM
- Date: 2026-12-10
- Superseded by: decisions/2026-12-14-checkout-scope.md

## Decision
We will keep the current checkout.

## Context and problem
Superseded after new analytics.

## Options considered
- Keep the current checkout
- Shorten it

## Consequences
The new decision replaces this one.
`;

const ASSUMPTIONS = `# Assumptions register

- Updated: 2026-12-14

| ID | Assumption | Owner | How to validate | Review date | Status | Source |
|---|---|---|---|---|---|---|
| A-1 | Customers abandon checkout because of the address form. | A. Petrova, PM | Five customer interviews | 2027-01-15 | open | docs/product/2026-12-14-shorten-checkout.md |
| A-2 | The warehouse confirms orders within one hour. | Warehouse lead | Review last month timestamps | 2026-12-20 | confirmed | warehouse export, 2026-12-10 |
`;

function fixture(files) {
  const dir = mkdtempSync(join(tmpdir(), "decision-check-"));
  for (const [rel, content] of Object.entries(files)) {
    const p = join(dir, rel);
    mkdirSync(dirname(p), { recursive: true });
    writeFileSync(p, content);
  }
  return { dir, cleanup: () => rmSync(dir, { recursive: true, force: true }) };
}

test("decision-check: a clean decision log and register exit 0", () => {
  const f = fixture({
    "decisions/2026-12-14-checkout-scope.md": DECISION,
    "decisions/2026-12-10-old.md": SUPERSEDED,
    "assumptions.md": ASSUMPTIONS,
  });
  try {
    const report = checkDecisionLog(f.dir);
    assert.deepEqual(report.findings, []);
    assert.equal(report.decisionCount, 2);
    assert.equal(report.assumptionCount, 2);
    const res = spawnSync(process.execPath, [SCRIPT, f.dir], { encoding: "utf8" });
    assert.equal(res.status, 0, res.stdout + res.stderr);
    assert.match(res.stdout, /clean/);
  } finally {
    f.cleanup();
  }
});

test("decision-check: names missing owner, review date, options, superseded target and bare TBD", () => {
  const badDecision = DECISION
    .replace("- Decision owner: A. Petrova, PM", "- Decision owner: ")
    .replace("- Review date: 2027-01-15", "- Review date: TBD")
    .replace("| Shorten the existing form | Chosen: removes the measured drop-off step |\n| Do nothing | Not chosen: drop-off stays at 62% |", "| Do nothing | Not chosen |");
  const badSuperseded = SUPERSEDED.replace("decisions/2026-12-14-checkout-scope.md", "decisions/2099-01-01-missing.md");
  const badAssumptions = ASSUMPTIONS
    .replace("| A-1 | Customers abandon checkout because of the address form. | A. Petrova, PM | Five customer interviews | 2027-01-15 | open |", "| A-1 | Customers abandon checkout because of the address form. | A. Petrova, PM |  |  | open |")
    .replace("| A-2 |", "| A-1 |");
  const f = fixture({
    "decisions/2026-12-14-checkout-scope.md": badDecision,
    "decisions/2026-12-10-old.md": badSuperseded,
    "assumptions.md": badAssumptions,
  });
  try {
    const text = checkDecisionLog(f.dir).findings.join("\n");
    assert.match(text, /missing Decision owner/);
    assert.match(text, /accepted decision needs a Review date/);
    assert.match(text, /bare TBD/);
    assert.match(text, /Options considered names fewer than two options/);
    assert.match(text, /superseded-by target .* does not exist/);
    assert.match(text, /open assumption "A-1" has no how to validate/);
    assert.match(text, /open assumption "A-1" has no review date/);
    assert.match(text, /assumption "A-1": duplicate ID/);
    const res = spawnSync(process.execPath, [SCRIPT, f.dir], { encoding: "utf8" });
    assert.equal(res.status, 1);
  } finally {
    f.cleanup();
  }
});

test("decision-check: an empty product folder is a finding, not silent success", () => {
  const f = fixture({ "placeholder.md": "# nothing\n" });
  try {
    const report = checkDecisionLog(f.dir);
    assert.match(report.findings.join("\n"), /no decisions directory and no assumptions\.md found/);
  } finally {
    f.cleanup();
  }
});

test("decision-check: an existing but empty decisions directory is clean", () => {
  const f = fixture({ "decisions/.keep": "" });
  try {
    const report = checkDecisionLog(f.dir);
    assert.deepEqual(report.findings, []);
    assert.equal(report.decisionCount, 0);
    assert.equal(report.assumptionCount, 0);
  } finally {
    f.cleanup();
  }
});
