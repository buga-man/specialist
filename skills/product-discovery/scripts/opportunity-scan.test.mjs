/**
 * Tests for skills/product-discovery/scripts/opportunity-scan.mjs (E4).
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { scanOpportunities, findDuplicates } from "./opportunity-scan.mjs";
import { buildProductFixture } from "../../product-index/scripts/lib/product-fixture.mjs";

const HERE = dirname(fileURLToPath(import.meta.url));
const SCRIPT = join(HERE, "opportunity-scan.mjs");

const GIT_ID = ["-c", "user.name=scan-fixture", "-c", "user.email=scan@test.invalid", "-c", "commit.gpgsign=false"];
function git(cwd, args) {
  const res = spawnSync("git", [...GIT_ID, ...args], { cwd, encoding: "utf8" });
  if (res.status !== 0) throw new Error(res.stderr);
}

test("federated: duplication embedded into product-fixture is found with citations and the hypothesis marker", async () => {
  const fx = buildProductFixture();
  try {
    const dup = "def total_price(items):\n    subtotal = sum(item.price for item in items)\n    return subtotal * 1.2\n";
    writeFileSync(join(fx.members.alpha, "src", "pricing.py"), dup);
    writeFileSync(join(fx.members.beta, "src", "pricing.py"), dup);
    const result = await scanOpportunities(fx.root);
    assert.equal(result.status, "ok");
    assert.equal(result.mode, "federated");
    assert.ok(result.candidates.length >= 1);
    const c = result.candidates[0];
    assert.equal(c.category, "duplicated functionality");
    assert.equal(c.kind, "hypothesis");
    assert.equal(c.requiresConfirmation, true);
    assert.equal(c.marker, "requires confirmation from owner");
    const ev = c.evidence.join(" ");
    assert.match(ev, /alpha\/src\/pricing\.py:\d+/);
    assert.match(ev, /beta\/src\/pricing\.py:\d+/);
    assert.ok(!/\d+\s*(?:%|hour|day|rub|usd|\$)/i.test(c.hypothesis));
  } finally {
    fx.cleanup();
  }
});

test("federated: near-identical code across members is also flagged", async () => {
  const fx = buildProductFixture();
  try {
    writeFileSync(
      join(fx.members.alpha, "src", "calc.py"),
      "def calc(items):\n    subtotal = sum(item.price for item in items)\n    tax = subtotal * 0.2\n    return subtotal + tax\n",
    );
    writeFileSync(
      join(fx.members.beta, "src", "calc_copy.py"),
      "def calc(items):\n    subtotal = sum(item.price for item in items)\n    tax = subtotal * 0.2\n    return round(subtotal + tax, 2)\n",
    );
    const result = await scanOpportunities(fx.root);
    const ev = result.candidates.flatMap((c) => c.evidence).join(" ");
    assert.match(ev, /alpha\/src\/calc\.py/);
    assert.match(ev, /beta\/src\/calc_copy\.py/);
  } finally {
    fx.cleanup();
  }
});

test("single repository with kb-index, no .product: scanned with the explicit note", async () => {
  // Native realpath: the Windows CI temp dir sits under the 8.3 short name.
  const dir = realpathSync.native(mkdtempSync(join(tmpdir(), "scan-single-")));
  try {
    git(dir, ["init"]);
    mkdirSync(join(dir, "docs"));
    mkdirSync(join(dir, ".kbindex"));
    writeFileSync(join(dir, "docs", "doc.md"), "# Doc\n\nSome docs.\n");
    writeFileSync(join(dir, ".kbindex.json"), JSON.stringify({ roots: ["docs"] }));
    writeFileSync(join(dir, "src.js"), "export const x = 1;\n");
    const result = await scanOpportunities(dir);
    assert.equal(result.status, "ok");
    assert.equal(result.mode, "single-repository");
    assert.match(result.note, /single repository, no federated search/);
    assert.equal(result.root.replace(/\\/g, "/"), dir.replace(/\\/g, "/"));
    const cli = spawnSync(process.execPath, [SCRIPT, dir, "--json"], { encoding: "utf8" });
    assert.equal(cli.status, 0, cli.stderr);
    const parsed = JSON.parse(cli.stdout);
    assert.equal(parsed.mode, "single-repository");
    assert.match(parsed.note, /single repository/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("no .product and no indexes: honest refusal, explanation, zero findings", async () => {
  const dir = mkdtempSync(join(tmpdir(), "scan-empty-"));
  try {
    writeFileSync(join(dir, "notes.md"), "# idea\n");
    const result = await scanOpportunities(dir);
    assert.equal(result.status, "refusal");
    assert.equal(result.mode, "refusal");
    assert.deepEqual(result.candidates, []);
    assert.match(result.explanation, /No \.product\/product\.json and no repository index/);
    const cli = spawnSync(process.execPath, [SCRIPT, dir], { encoding: "utf8" });
    assert.equal(cli.status, 0);
    assert.match(cli.stdout, /candidates: 0/);
    assert.match(cli.stdout, /refusal/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("findDuplicates: identical content is reported once per pair", () => {
  const body = "export function price(items) {\n  return items.reduce((a, b) => a + b, 0);\n}\n";
  const cands = findDuplicates([
    { member: "a", rel: "src/x.js", content: body, rawLines: body.split("\n") },
    { member: "b", rel: "src/y.js", content: body, rawLines: body.split("\n") },
  ]);
  assert.equal(cands.length, 1);
  assert.deepEqual(cands[0].evidence, ["a/src/x.js:1", "b/src/y.js:1"]);
});
