/**
 * Tests for skills/stakeholder-update/scripts/update-check.mjs.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { checkUpdate } from "./update-check.mjs";

const HERE = dirname(fileURLToPath(import.meta.url));
const SCRIPT = join(HERE, "update-check.mjs");

const CLEAN = [
  "# Product — status update",
  "",
  "- Date: 2026-12-14",
  "- Period: 2026-12-01..2026-12-14",
  "- Audience: Steering committee",
  "",
  "## Summary",
  "Checkout shortening shipped and the measurement date is set.",
  "",
  "## Done",
  "- Shortened checkout to two steps — source: [spec](docs/specs/2026-12-14-checkout.md)",
  "",
  "## Next",
  "- Run value review on 2027-01-15 — source: [roadmap](docs/product/roadmap.md)",
  "",
  "## Blocked",
  "- Nothing blocked.",
  "",
  "## Decisions needed",
  "- Approve the next discovery pass — owner: CFO",
  "",
  "## Sources",
  "- [Roadmap](docs/product/roadmap.md)",
  "",
].join("\n");

const BROKEN = [
  "# Product — status update",
  "",
  "- Date: 2026-12-14",
  "- Period: 2026-12-01..2026-12-14",
  "- Audience: Steering committee",
  "",
  "## Summary",
  "Work continues. TBD",
  "",
  "## Done",
  "- Shipped the thing",
  "- Shipped another thing — source: [missing](docs/product/missing.md)",
  "",
  "## Next",
  "- Next thing — source: docs/product/roadmap.md",
  "",
  "## Blocked",
  "- Blocked 50% done",
  "",
  "## Decisions needed",
  "- Choose an option",
  "",
  "## Sources",
  "- [Missing](docs/specs/not-there.md)",
  "",
].join("\n");

function fixture(update) {
  const root = mkdtempSync(join(tmpdir(), "update-check-"));
  mkdirSync(join(root, "docs", "product", "updates"), { recursive: true });
  mkdirSync(join(root, "docs", "specs"), { recursive: true });
  writeFileSync(join(root, "docs", "product", "roadmap.md"), "# Roadmap\n");
  writeFileSync(join(root, "docs", "specs", "2026-12-14-checkout.md"), "# Spec\n");
  const file = join(root, "docs", "product", "updates", "2026-12-14-status.md");
  writeFileSync(file, update);
  return { root, file, cleanup: () => rmSync(root, { recursive: true, force: true }) };
}

test("update-check: a clean status update exits 0 and resolves sources from the derived root", () => {
  const f = fixture(CLEAN);
  try {
    assert.deepEqual(checkUpdate(CLEAN, { file: f.file }).findings, []);
    const res = spawnSync(process.execPath, [SCRIPT, f.file], { encoding: "utf8" });
    assert.equal(res.status, 0, res.stdout + res.stderr);
    assert.match(res.stdout, /clean/);
  } finally {
    f.cleanup();
  }
});

test("update-check: names missing sources, missing paths, unsourced percentages, missing owner, bare TBD and broken source links", () => {
  const f = fixture(BROKEN);
  try {
    const text = checkUpdate(BROKEN, { file: f.file }).findings.join("\n");
    assert.match(text, /bare TBD/);
    assert.match(text, /missing source/);
    assert.match(text, /source "docs\/product\/missing\.md" does not exist/);
    assert.match(text, /percentage without a source/);
    assert.match(text, /missing owner/);
    assert.match(text, /source "docs\/specs\/not-there\.md" does not exist/);
    const res = spawnSync(process.execPath, [SCRIPT, f.file], { encoding: "utf8" });
    assert.equal(res.status, 1);
  } finally {
    f.cleanup();
  }
});

test("update-check: a missing section is a finding", () => {
  const noSummary = CLEAN.replace("## Summary\nCheckout shortening shipped and the measurement date is set.\n\n", "");
  const r = checkUpdate(noSummary, { root: ".", file: "" }).findings.join("\n");
  assert.match(r, /missing summary section/);
});

test("update-check: prose without bullets in Done and Next avoids the source rule", () => {
  const f = fixture(CLEAN);
  try {
    const prose = CLEAN
      .replace("- Shortened checkout to two steps — source: [spec](docs/specs/2026-12-14-checkout.md)", "Shortened checkout to two steps.")
      .replace("- Run value review on 2027-01-15 — source: [roadmap](docs/product/roadmap.md)", "Run value review on 2027-01-15.");
    writeFileSync(f.file, prose);
    assert.deepEqual(checkUpdate(prose, { file: f.file }).findings, []);
  } finally {
    f.cleanup();
  }
});
