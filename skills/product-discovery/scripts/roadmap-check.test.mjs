/**
 * Tests for skills/product-discovery/scripts/roadmap-check.mjs (E3).
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { checkRoadmapDir } from "./roadmap-check.mjs";

const HERE = dirname(fileURLToPath(import.meta.url));
const SCRIPT = join(HERE, "roadmap-check.mjs");

const CLEAN = `# Roadmap

## Executive summary
- We do now: shorten checkout.
- Next: one-click reorder.
- We consciously do not do: a loyalty program.
- Decision needed: approve checkout budget.

## Roadmap
| ID | Initiative | Priority (impact × confidence ÷ effort) | Rationale | Horizon | Depends on |
|---|---|---|---|---|---|
| I-1 | [Shorten checkout](2026-12-14-shorten-checkout.md) | 3.0 | impact 4 × confidence 0.75 ÷ effort 1 | Now | — |

## Consciously not doing
| Initiative | Link | Reason |
|---|---|---|
| Loyalty program | [Loyalty program](2026-12-14-loyalty.md) | no retention evidence yet |
`;

function fixture(roadmap, files = ["2026-12-14-shorten-checkout.md", "2026-12-14-loyalty.md"]) {
  const dir = mkdtempSync(join(tmpdir(), "roadmap-check-"));
  for (const f of files) writeFileSync(join(dir, f), "# initiative\n");
  writeFileSync(join(dir, "roadmap.md"), roadmap);
  return { dir, cleanup: () => rmSync(dir, { recursive: true, force: true }) };
}

test("roadmap-check: a clean portfolio exits 0 and accepts a CLI directory", () => {
  const f = fixture(CLEAN);
  try {
    assert.deepEqual(checkRoadmapDir(f.dir).findings, []);
    const res = spawnSync(process.execPath, [SCRIPT, f.dir], { encoding: "utf8" });
    assert.equal(res.status, 0, res.stdout + res.stderr);
    assert.match(res.stdout, /clean/);
  } finally {
    f.cleanup();
  }
});

test("roadmap-check: orphan initiative, row without link and not-doing without reason are all named, exit 1", () => {
  const broken = `# Roadmap

## Executive summary
- Now: something.

## Roadmap
| ID | Initiative | Priority (impact × confidence ÷ effort) | Rationale | Horizon | Depends on |
|---|---|---|---|---|---|
| I-1 | Shorten checkout | 3.0 | good | Now | — |

## Consciously not doing
| Initiative | Link | Reason |
|---|---|---|
| Loyalty program | [Loyalty program](2026-12-14-loyalty.md) |  |
`;
  const files = ["2026-12-14-shorten-checkout.md", "2026-12-14-loyalty.md", "2026-12-14-orphan.md"];
  const f = fixture(broken, files);
  try {
    const { findings } = checkRoadmapDir(f.dir);
    const text = findings.join("\n");
    assert.match(text, /orphan initiative: "2026-12-14-orphan\.md"/);
    assert.match(text, /roadmap row "I-1": missing link/);
    assert.match(text, /consciously not doing "Loyalty program": missing reason/);
    const res = spawnSync(process.execPath, [SCRIPT, f.dir], { encoding: "utf8" });
    assert.equal(res.status, 1);
    for (const needle of ["orphan initiative", "missing link", "missing reason"]) {
      assert.ok(res.stdout.includes(needle), res.stdout);
    }
  } finally {
    f.cleanup();
  }
});

test("roadmap-check: missing executive summary, bad horizon and a broken link are findings", () => {
  const broken = `# Roadmap

## Roadmap
| ID | Initiative | Priority (impact × confidence ÷ effort) | Rationale | Horizon | Depends on |
|---|---|---|---|---|---|
| I-1 | [Shorten checkout](missing.md) | 3.0 | good | Soon | — |

## Consciously not doing
| Initiative | Link | Reason |
|---|---|---|
| Loyalty program | [Loyalty program](2026-12-14-loyalty.md) | no evidence |
`;
  const f = fixture(broken);
  try {
    const text = checkRoadmapDir(f.dir).findings.join("\n");
    assert.match(text, /missing executive summary/);
    assert.match(text, /link target "missing\.md" does not exist/);
    assert.match(text, /horizon "Soon" is not Now \/ Next \/ Later/);
    assert.match(text, /orphan initiative: "2026-12-14-shorten-checkout\.md"/);
  } finally {
    f.cleanup();
  }
});

test("roadmap-check: non-initiative product artifacts are not treated as orphans", () => {
  const f = fixture(CLEAN, [
    "2026-12-14-shorten-checkout.md",
    "2026-12-14-loyalty.md",
    "brief.md",
    "2026-12-14-shorten-checkout-value.md",
    "2026-12-14-opportunity-scan.md",
    "2026-12-14-pilot-report.md",
  ]);
  try {
    assert.deepEqual(checkRoadmapDir(f.dir).findings, []);
  } finally {
    f.cleanup();
  }
});
