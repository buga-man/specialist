/**
 * Tests for skills/qa-api-contract-curator/scripts/check-openapi.mjs — the OpenAPI
 * 3.x structure validator (JSON + column-0 YAML scan).
 * Run: node --test skills/qa-api-contract-curator/scripts/check-openapi.test.mjs
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { checkOpenapi } from "./check-openapi.mjs";

const SCRIPT = fileURLToPath(new URL("./check-openapi.mjs", import.meta.url));

const YAML = [
  "openapi: 3.0.3",
  "info:",
  "  title: Sample API",
  "  version: 1.0.0",
  "paths: {}",
  "",
].join("\n");

const JSON_VALID = JSON.stringify({
  openapi: "3.1.0",
  info: { title: "Sample API", version: "1.0.0" },
  paths: {},
});

function runCli(text) {
  const dir = mkdtempSync(join(tmpdir(), "check-openapi-"));
  try {
    const file = join(dir, "openapi.yaml");
    writeFileSync(file, text);
    return spawnSync(process.execPath, [SCRIPT, file], { encoding: "utf8" });
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

test("check-openapi: valid YAML passes (CLI exits 0)", () => {
  assert.deepEqual(checkOpenapi(YAML), []);
  const r = runCli(YAML);
  assert.equal(r.status, 0, r.stdout + r.stderr);
});

test("check-openapi: valid JSON passes", () => {
  assert.deepEqual(checkOpenapi(JSON_VALID), []);
});

test("check-openapi: missing paths is a finding (CLI exits 1)", () => {
  const text = YAML.replace("paths: {}\n", "");
  const findings = checkOpenapi(text);
  assert.equal(findings.length, 1);
  assert.match(findings[0], /paths/);
  const r = runCli(text);
  assert.equal(r.status, 1);
  assert.match(r.stdout, /paths/);
});

test("check-openapi: Swagger 2.0 fails", () => {
  const findings = checkOpenapi("swagger: '2.0'\ninfo:\n  title: Old\n  version: 1.0\npaths: {}\n");
  assert.equal(findings.length, 1);
  assert.match(findings[0], /missing required key: openapi/);
});

test("check-openapi: malformed JSON names the parse error", () => {
  const findings = checkOpenapi('{"openapi": "3.0.0",');
  assert.equal(findings.length, 1);
  assert.match(findings[0], /malformed JSON/);
});

test("check-openapi: YAML info without version is a finding", () => {
  const text = YAML.replace("  version: 1.0.0\n", "");
  const findings = checkOpenapi(text);
  assert.equal(findings.length, 1);
  assert.match(findings[0], /info\.version/);
});

test("check-openapi: a nested title under components does not satisfy the info check", () => {
  const text = [
    "openapi: 3.0.3",
    "info:",
    "  version: 1.0.0",
    "components:",
    "  schemas:",
    "    Thing:",
    "      title: Nested title",
    "paths: {}",
    "",
  ].join("\n");
  const findings = checkOpenapi(text);
  assert.equal(findings.length, 1);
  assert.match(findings[0], /info\.title/);
});
