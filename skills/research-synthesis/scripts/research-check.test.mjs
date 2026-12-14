/**
 * Tests for skills/research-synthesis/scripts/research-check.mjs.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { checkResearch } from "./research-check.mjs";

const HERE = dirname(fileURLToPath(import.meta.url));
const SCRIPT = join(HERE, "research-check.mjs");

const SYNTHESIS = [
  "# Checkout — research synthesis",
  "",
  "- Method: interviews",
  "- Sample: 5 warehouse managers",
  "- Period: 2026-12-01..2026-12-05",
  "- Sources: interview notes, 2026-12-01",
  "",
  "## Summary (BLUF)",
  "Managers report a duplicate address field and call support for order status.",
  "",
  "## Evidence table",
  "| ID | Quote | Source | Date | Observation | Interpretation / hypothesis | Confidence |",
  "|---|---|---|---|---|---|---|",
  '| E1 | "The address form asks for the same address twice." | interview #3 | 2026-12-01 | The participant described entering the delivery address twice. | The duplicate field is a drop-off cause [assumption: reported twice] | high |',
  '| E2 | "I always call support to check the order." | ticket #4821 | 2026-12-03 | The customer called support for order status. | Status is not visible in the portal | medium |',
  "",
  "## Findings",
  "- F1: The duplicate address field appears in interviews; see E1, E2.",
  "",
  "## Opportunities for product-discovery",
  "- Shorten the address step; evidence E1.",
  "",
  "## Open questions",
  "| # | Question | Next validation |",
  "|---|---|---|",
  "| 1 | Is the drop-off the same on mobile? | Review mobile analytics |",
  "",
].join("\n");

const JOURNEY = [
  "# Warehouse manager — customer journey map",
  "",
  "- Persona / actor: Warehouse manager",
  "- Scenario / goal: Confirm an order and check its status",
  "- Synthesis: 2026-12-14-checkout.md",
  "",
  "## Stages",
  "| Stage | Touchpoint | Customer action | Pain | Evidence | Opportunity |",
  "|---|---|---|---|---|---|",
  "| J1 Confirm | Portal | Confirms the order | Address entered twice | E1 | One address field |",
  "| J2 Status | Phone | Calls support | Status not visible | E2 | Show status in portal |",
  "",
  "## Moments of truth",
  "- J1 Confirm — entering the address; evidence E1.",
  "",
  "## What to validate next",
  "- Mobile duplicate address check; owner: PM; evidence E1.",
  "",
].join("\n");

function fixture(files) {
  const dir = mkdtempSync(join(tmpdir(), "research-check-"));
  for (const [name, content] of Object.entries(files)) writeFileSync(join(dir, name), content);
  return { dir, cleanup: () => rmSync(dir, { recursive: true, force: true }) };
}

test("research-check: a clean synthesis passes and exits 0", () => {
  const f = fixture({ "2026-12-14-checkout.md": SYNTHESIS });
  try {
    assert.deepEqual(checkResearch(SYNTHESIS, { file: join(f.dir, "2026-12-14-checkout.md") }).findings, []);
    const res = spawnSync(process.execPath, [SCRIPT, join(f.dir, "2026-12-14-checkout.md")], { encoding: "utf8" });
    assert.equal(res.status, 0, res.stdout + res.stderr);
    assert.match(res.stdout, /clean/);
  } finally {
    f.cleanup();
  }
});

test("research-check: synthesis gaps are all named", () => {
  const bad = SYNTHESIS
    .replace("- Method: interviews\n", "")
    .replace("| ticket #4821 |", "|  |")
    .replace("| Status is not visible in the portal | medium |", "| Status is not visible in the portal | certain |")
    .replace("- F1: The duplicate address field appears in interviews; see E1, E2.", "- F1: The duplicate address field appears in interviews; see E9.")
    .replace("| 1 | Is the drop-off the same on mobile? | Review mobile analytics |", "| 1 | TBD | Review mobile analytics |");
  const findings = checkResearch(bad, { file: "2026-12-14-checkout.md" }).findings.join("\n");
  assert.match(findings, /missing header field: Method/);
  assert.match(findings, /evidence "E2": missing source/);
  assert.match(findings, /confidence "certain" is not high \/ medium \/ low/);
  assert.match(findings, /finding references missing evidence "E9"/);
  assert.match(findings, /bare TBD/);
});

test("research-check: a clean journey linked to the synthesis exits 0", () => {
  const f = fixture({ "2026-12-14-checkout.md": SYNTHESIS, "2026-12-14-checkout-journey.md": JOURNEY });
  try {
    const file = join(f.dir, "2026-12-14-checkout-journey.md");
    assert.equal(checkResearch(JOURNEY, { file }).kind, "journey");
    assert.deepEqual(checkResearch(JOURNEY, { file }).findings, []);
    const res = spawnSync(process.execPath, [SCRIPT, file], { encoding: "utf8" });
    assert.equal(res.status, 0, res.stdout + res.stderr);
  } finally {
    f.cleanup();
  }
});

test("research-check: journey gaps — missing synthesis, unknown evidence ID, missing section", () => {
  const bad = JOURNEY
    .replace("- Synthesis: 2026-12-14-checkout.md", "- Synthesis: missing.md")
    .replace("## Moments of truth\n- J1 Confirm — entering the address; evidence E1.\n", "")
    .replace("- Persona / actor: Warehouse manager", "- Persona / actor: ");
  const f = fixture({ "2026-12-14-checkout-journey.md": bad });
  try {
    const text = checkResearch(bad, { file: join(f.dir, "2026-12-14-checkout-journey.md") }).findings.join("\n");
    assert.match(text, /synthesis file "missing\.md" does not exist/);
    assert.match(text, /missing Moments of truth section/);
    assert.match(text, /missing header field: Persona \/ actor/);
    const badJourney = JOURNEY.replace("| E2 | Show status in portal |", "| E9 | Show status in portal |");
    const f2 = fixture({ "2026-12-14-checkout.md": SYNTHESIS, "2026-12-14-checkout-journey.md": badJourney });
    try {
      const text2 = checkResearch(badJourney, { file: join(f2.dir, "2026-12-14-checkout-journey.md") }).findings.join("\n");
      assert.match(text2, /evidence "E9" is not in the synthesis/);
      const res = spawnSync(process.execPath, [SCRIPT, join(f2.dir, "2026-12-14-checkout-journey.md")], { encoding: "utf8" });
      assert.equal(res.status, 1);
    } finally {
      f2.cleanup();
    }
  } finally {
    f.cleanup();
  }
});
