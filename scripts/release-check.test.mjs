/**
 * release-check.test.mjs — the release checks without a repository and without a
 * Windows checkout: the git calls arrive through an injected `run`.
 */
import assert from "node:assert/strict";
import { test } from "node:test";

import { crFindings, ignoreProbeFindings, tagFindings } from "./release-check.mjs";

/**
 * A `run` that answers from a table — the shape of the real git calls, without
 * git. The key is the path a check-ignore asks about, or "status".
 * @param {Record<string, object>} table the key → result table
 * @returns {{run: Function, calls: string[]}}
 */
function fakeRun(table) {
  const calls = [];
  const run = (cmd, args) => {
    calls.push(`${cmd} ${args.join(" ")}`);
    const key = args[0] === "check-ignore" ? args[args.length - 1] : args[0];
    return { status: 0, stdout: "", stderr: "", ...(table[key] ?? { status: 1 }) };
  };
  return { run, calls };
}

/** The git answers of a checkout whose ignore rules behave. */
function cleanTable(overrides = {}) {
  return {
    "probe/": { status: 1 },
    "node_modules/": { status: 0 },
    ".DS_Store": { status: 0 },
    status: { status: 0, stdout: "?? probe/probe.txt\n" },
    ...overrides,
  };
}

test("tagFindings: a tag that matches every manifest is clean", () => {
  assert.deepEqual(tagFindings({ "package.json": "0.62.0", "plugin.json": "0.62.0" }, "v0.62.0"), []);
});

test("tagFindings: a tag that differs from one manifest is a finding naming the file", () => {
  const findings = tagFindings({ "package.json": "0.62.0", "plugin.json": "0.61.0" }, "v0.62.0");
  assert.equal(findings.length, 1);
  assert.match(findings[0], /plugin\.json/);
  assert.match(findings[0], /0\.61\.0/);
});

test("tagFindings: a tag that is not a version is a finding", () => {
  assert.equal(tagFindings({ "package.json": "0.62.0" }, "release").length, 1);
});

test("crFindings: an ignore file without CR is clean", () => {
  assert.deepEqual(crFindings("node_modules/\n\n*.log\n"), []);
});

test("crFindings: a CRLF ignore file is a finding that names the empty-pattern line", () => {
  const findings = crFindings("node_modules/\r\n\r\n*.log\r\n");
  assert.equal(findings.length, 1);
  assert.match(findings[0], /empty pattern/);
});

test("crFindings: a CR inside a rule is a finding that names the broken rule", () => {
  const findings = crFindings("node_modules/\r\n");
  assert.equal(findings.length, 1);
  assert.match(findings[0], /no longer matches/);
});

test("ignoreProbeFindings: a fresh directory git sees, with the rules that must stay, is clean", () => {
  const { run } = fakeRun(cleanTable());
  assert.deepEqual(
    ignoreProbeFindings({ run, probeFile: "probe/probe.txt", probeDir: "probe" }),
    [],
  );
});

test("ignoreProbeFindings: a fresh directory git ignores is a finding", () => {
  const { run } = fakeRun(cleanTable({ "probe/": { status: 0 } }));
  const findings = ignoreProbeFindings({ run, probeFile: "probe/probe.txt", probeDir: "probe" });
  assert.ok(findings.some((f) => /probe\/ is ignored/.test(f)));
});

test("ignoreProbeFindings: a fresh directory git does not list is a finding", () => {
  const { run } = fakeRun(cleanTable({ status: { status: 0, stdout: "" } }));
  const findings = ignoreProbeFindings({ run, probeFile: "probe/probe.txt", probeDir: "probe" });
  assert.ok(findings.some((f) => /does not appear in git status/.test(f)));
});

test("ignoreProbeFindings: a path that must stay ignored but is not is a finding", () => {
  const { run } = fakeRun(cleanTable({ "node_modules/": { status: 1 } }));
  const findings = ignoreProbeFindings({ run, probeFile: "probe/probe.txt", probeDir: "probe" });
  assert.ok(findings.some((f) => /node_modules\/ is no longer ignored/.test(f)));
});

test("ignoreProbeFindings: the probe asks git about the fresh directory and the paths that must stay", () => {
  const { run, calls } = fakeRun(cleanTable());
  ignoreProbeFindings({ run, probeFile: "probe/probe.txt", probeDir: "probe" });
  assert.ok(calls.includes("git check-ignore -q -- probe/"));
  assert.ok(calls.includes("git check-ignore -q -- node_modules/"));
  assert.ok(calls.some((c) => c.startsWith("git status --porcelain")));
});
