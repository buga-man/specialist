/**
 * Tests for skills/readiness-check/scripts/readiness-check.mjs.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { checkReadiness, detectKind } from "./readiness-check.mjs";

const HERE = dirname(fileURLToPath(import.meta.url));
const SCRIPT = join(HERE, "readiness-check.mjs");

const INITIATIVE = `---
id: 2026-12-14-shorten-checkout
status: draft
last-updated: 2026-12-14
---

# Shorten checkout

## One-pager — the decision requested
- **Problem and whose it is:** Customers abandon the address form.
- **Value hypothesis:** if we shorten checkout, then conversion grows, because the address form is the drop-off point.
- **Cost of inaction:** 500 orders a month stay abandoned.
- **Alternatives:** shorten the existing form; buy a checkout widget; do nothing — keep the drop-off.
- **Estimate:** impact 4 × confidence 0.75 ÷ effort 1 = 3 — an estimate, source: [answer #1]
- **What we ask from the business:** approve the budget decision, from the CFO.

## Problem
Customers abandon the address form. [answer #1]

## Value hypothesis
If we shorten checkout, then conversion grows, because the address form is the drop-off point.

## Affected actors
- Customer — sees fewer fields.

## Estimate
- Impact: 4 — an estimate, source: [answer #1]
- Confidence: 0.75 — an estimate, source: [assumption: based on similar forms]
- Effort: 1 — an estimate, source: [answer #1]
- Score: impact × confidence ÷ effort = 3

## Alternatives
- Shorten the existing form — chosen.
- Buy a checkout widget — rejected: data leaves our system.
- Do nothing — keep the drop-off.

## Risk that the value does not materialize
The drop-off may be caused by delivery cost, not the form.

## Why now
The competitor ships a one-step checkout next quarter.

## Consciously not doing
We do not add new payment methods.

## Open questions
| # | Question | Working assumption |
|---|---|---|
| 1 | Does the mobile form behave the same? | TBD — needs validation via mobile analytics review |
`;

const SPEC = `# Checkout — business specification

## 1. Business summary
Customers abandon long checkouts.

**Value hypothesis:** If we shorten checkout to two steps, then conversion grows by 10%, because the drop-off happens at the address form.
**Cost of inaction:** 500 orders a month stay abandoned.
**Alternatives:**
- Shorten the existing form
- Do nothing — keep the current drop-off

## 2. Scope
- In scope: the address and payment steps.
- Out of scope: delivery partners.

## 4. Acceptance criteria
1. When a customer confirms an order, the system shall create it within two steps. (must) — Verify: manual — PM observes two steps.

## 6. Success metrics
| Metric | Baseline | Target | When measured | Metric owner | Data source |
|---|---|---|---|---|---|
| Checkout conversion | 62% | 70% | 30 days after release | Head of Growth | Analytics dashboard, checkout funnel |

## 8. Open questions
| # | Question | Working assumption | Risk if the assumption is wrong | Blocking |
|---|---|---|---|---|
| 1 | Does mobile behave the same? | Yes, one form component | conversion differs | no |
`;

const BRIEF = `# Supplier portal — project brief

## Problem or opportunity
Suppliers call support to check order status.

## For whom
Suppliers and the support team.

## Goals and metrics
| Goal | Metric | Baseline | Target | Metric owner | Data source |
|---|---|---|---|---|---|
| Fewer calls | Support call volume | 100/day | 60/day | Support lead | call system export |

## Stakeholders
| Role | Interest | Influence | How we engage |
|---|---|---|---|
| Head of Supply | fewer calls | high | review |

## Constraints
- Budget: TBD — needs validation via finance review

## Sources
- Meeting notes, 2026-12-10 — current process

## Open questions
| # | Question | Working assumption |
|---|---|---|
| 1 | Which suppliers first? | Top 20 by volume |

## Handoff to the initiatives mode
Start the initiatives mode from this brief.
`;

test("readiness-check: a complete initiative, spec and brief are ready (auto-detected)", () => {
  for (const [file, text, kind] of [
    ["2026-12-14-shorten-checkout.md", INITIATIVE, "initiative"],
    ["2026-12-14-checkout.md", SPEC, "spec"],
    ["brief.md", BRIEF, "brief"],
  ]) {
    assert.equal(detectKind(text, file), kind);
    const r = checkReadiness(text, { file });
    assert.equal(r.kind, kind);
    assert.deepEqual(r.findings, [], file + ": " + r.findings.join("; "));
  }
});

test("readiness-check: initiative gaps — missing do-nothing, no estimate source, bare TBD, spec criteria leaked", () => {
  const broken = INITIATIVE
    .replace("- **Alternatives:** shorten the existing form; buy a checkout widget; do nothing — keep the drop-off.", "- **Alternatives:** shorten the existing form; buy a checkout widget.")
    .replace("= 3 — an estimate, source: [answer #1]", "= 3")
    .replace("TBD — needs validation via mobile analytics review", "TBD")
    .replace("## Why now", "## Why now\n1. The system shall create an order. (must) — Verify: manual check");
  const r = checkReadiness(broken, { file: "2026-12-14-shorten-checkout.md" });
  const text = r.findings.join("\n");
  assert.match(text, /no do-nothing option/);
  assert.match(text, /Estimate has no source marker/);
  assert.match(text, /bare TBD/);
  assert.match(text, /initiative contains acceptance criteria/);
});

test("readiness-check: spec gaps — missing owner, no do-nothing, empty criteria, bare TBD", () => {
  const broken = SPEC
    .replace("- Do nothing — keep the current drop-off\n", "")
    .replace("| Head of Growth | Analytics dashboard, checkout funnel |", "|  |  |")
    .replace("1. When a customer confirms an order, the system shall create it within two steps. (must) — Verify: manual — PM observes two steps.", "No numbered criteria here.")
    .replace("| Yes, one form component |", "| TBD |");
  const r = checkReadiness(broken, { file: "2026-12-14-checkout.md" });
  const text = r.findings.join("\n");
  assert.match(text, /fewer than two options/);
  assert.match(text, /no do-nothing option/);
  assert.match(text, /missing metric owner/);
  assert.match(text, /missing data source/);
  assert.match(text, /no numbered criteria/);
  assert.match(text, /bare TBD/);
});

test("readiness-check: brief gaps and CLI exit codes", () => {
  const brokenBrief = BRIEF
    .replace("## Handoff to the initiatives mode\nStart the initiatives mode from this brief.\n", "")
    .replace("| Support lead | call system export |", "|  |  |");
  const r = checkReadiness(brokenBrief, { file: "brief.md" });
  const text = r.findings.join("\n");
  assert.match(text, /missing Handoff to the initiatives mode section/);
  assert.match(text, /missing metric owner/);
  assert.match(text, /missing data source/);

  const dir = mkdtempSync(join(tmpdir(), "readiness-check-"));
  try {
    const file = join(dir, "2026-12-14-checkout.md");
    writeFileSync(file, SPEC);
    const ok = spawnSync(process.execPath, [SCRIPT, file], { encoding: "utf8" });
    assert.equal(ok.status, 0, ok.stdout + ok.stderr);
    assert.match(ok.stdout, /ready/);
    writeFileSync(file, brokenBrief);
    const bad = spawnSync(process.execPath, [SCRIPT, file, "--kind", "brief"], { encoding: "utf8" });
    assert.equal(bad.status, 1);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
