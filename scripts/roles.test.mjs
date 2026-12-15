/**
 * Tests for roles.mjs — the role map behind the role plugins and the `role:` profile
 * of the skill-gate. The map's own health against the disk tree is compliance's job
 * (npm run compliance); these are the unit contracts of the map's functions.
 * Run: node --test scripts/roles.test.mjs
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { existsSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import {
  isCliInvocation,
  knownSkills,
  pluginSkills,
  ROLE_MAP,
  roleNames,
  roleOf,
  rolePluginManifests,
  validateRoleMap,
} from "./roles.mjs";

const REPO_ROOT = fileURLToPath(new URL("..", import.meta.url));

const diskSkills = () =>
  readdirSync(join(REPO_ROOT, "skills"), { withFileTypes: true })
    .filter((e) => e.isDirectory() && existsSync(join(REPO_ROOT, "skills", e.name, "SKILL.md")))
    .map((e) => e.name)
    .sort();

test("validateRoleMap: the real map covers the disk tree exactly — no orphans, no ghosts, no doubles", () => {
  assert.deepEqual(validateRoleMap(diskSkills()), []);
});

test("validateRoleMap: names the three defect classes", () => {
  // a mapped skill missing from disk — synthetic disk, so every real map name is a ghost
  const ghost = validateRoleMap(["alpha", "beta"]);
  assert.ok(
    ghost.some((f) => f === 'roles map: "brainstorm" is assigned to analyst but skills/brainstorm/SKILL.md does not exist'),
  );
  // a disk skill assigned nowhere — the real tree plus one stranger
  const unassigned = validateRoleMap([...diskSkills(), "delta"]);
  assert.ok(
    unassigned.some((f) => f === "roles map: skills/delta is not assigned — add it to scripts/roles.mjs"),
  );
  // one skill in two roles — the map is module state: mutate, assert, restore
  ROLE_MAP.roles.qa.push("lazy");
  try {
    const doubled = validateRoleMap(diskSkills());
    assert.ok(
      doubled.some((f) => f === 'roles map: "lazy" is assigned to both dev and qa'),
    );
  } finally {
    ROLE_MAP.roles.qa.pop();
  }
});

test("pluginSkills: the role's skills in cycle order + shared; unknown role → null", () => {
  for (const role of roleNames()) {
    const skills = pluginSkills(role);
    for (const shared of ROLE_MAP.shared) {
      assert.ok(skills.includes(shared), `${role}: shared "${shared}" rides along`);
    }
    assert.ok(skills.includes(`role-${role}`), `${role}: its own entry skill`);
    assert.deepEqual(skills.slice(-ROLE_MAP.shared.length), ROLE_MAP.shared, "shared appended last");
  }
  assert.equal(pluginSkills("nope"), null);
});

test("pluginSkills: no role ships another role's entry skill or its skills", () => {
  const shared = new Set(ROLE_MAP.shared);
  for (const role of roleNames()) {
    const mine = new Set(pluginSkills(role));
    for (const other of roleNames()) {
      if (other === role) continue;
      assert.ok(!mine.has(`role-${other}`), `${role} must not ship role-${other}`);
      for (const skill of pluginSkills(other)) {
        if (shared.has(skill)) continue;
        assert.ok(!mine.has(skill), `${role} must not ship ${skill} (${other}'s)`);
      }
    }
  }
});

test("roleOf: a role skill, a shared skill, and a third-party unknown", () => {
  assert.equal(roleOf("brainstorm"), "analyst");
  assert.equal(roleOf("bug-hunt"), "qa");
  assert.equal(roleOf("dispatch"), "shared");
  assert.equal(roleOf("scouts"), "shared");
  assert.equal(roleOf("some-other-skill"), null);
  assert.equal(knownSkills().includes("some-other-skill"), false);
});

test("roleOf: the writer role owns its own and the relocated skills", () => {
  assert.equal(roleOf("delivery-report"), "writer");
  assert.equal(roleOf("tc-from-code"), "writer");
  assert.equal(roleOf("role-writer"), "writer");
  assert.equal(roleOf("tech-writer"), "writer");
  assert.equal(roleOf("docs-sanity"), "writer");
  assert.equal(roleOf("trace-audit"), "writer");
  // the analyst role is now pure — nothing of the writer's set leaks back
  for (const skill of ["delivery-report", "tc-from-code", "tech-writer", "docs-sanity", "trace-audit"]) {
    assert.notEqual(roleOf(skill), "analyst", skill);
  }
});

test("rolePluginManifests: specialist-<role>, the version, skills path; the two host manifests are identical", () => {
  for (const role of roleNames()) {
    const m = rolePluginManifests(role, "9.9.9");
    assert.equal(m.claude.name, `specialist-${role}`);
    assert.equal(m.claude.version, "9.9.9");
    assert.equal(m.claude.skills, "./skills");
    assert.ok(m.claude.description.length > 0);
    assert.deepEqual(m.codex, m.claude);
  }
  assert.equal(rolePluginManifests("nope", "1.0.0"), null);
});

test("isCliInvocation: the entry point is recognized by identity, not by spelling", () => {
  const moduleUrl = pathToFileURL(join(REPO_ROOT, "scripts", "roles.mjs")).href;
  assert.equal(isCliInvocation(join(REPO_ROOT, "scripts", "roles.mjs"), moduleUrl, "win32"), true);
  assert.equal(isCliInvocation(join(REPO_ROOT, "scripts", "other.mjs"), moduleUrl, "win32"), false);
  assert.equal(isCliInvocation(null, moduleUrl, "win32"), false);
  assert.equal(isCliInvocation("", moduleUrl, "win32"), false);
});

test("isCliInvocation: the casing difference is absorbed on Windows only", () => {
  const moduleUrl = pathToFileURL(join(REPO_ROOT, "scripts", "roles.mjs")).href;
  const shouted = join(REPO_ROOT, "SCRIPTS", "roles.mjs");
  assert.equal(isCliInvocation(shouted, moduleUrl, "win32"), true);
  assert.equal(isCliInvocation(shouted, moduleUrl, "linux"), false);
});

test("isCliInvocation: the CLI lists the role when the path is spelled in another case", () => {
  if (process.platform !== "win32") return; // the casing difference is a Windows fact
  const out = execFileSync(process.execPath, [join(REPO_ROOT, "SCRIPTS", "roles.mjs"), "qa"], {
    encoding: "utf8",
  });
  assert.equal(out.trim().split("\n").length, pluginSkills("qa").length);
});

test("the map: kb-index and test-design are shared — the CLIs the roles call", () => {
  assert.equal(roleOf("kb-index"), "shared");
  assert.equal(roleOf("test-design"), "shared");
  for (const role of roleNames()) {
    assert.ok(pluginSkills(role).includes("kb-index"), `${role} ships kb-index`);
    assert.ok(pluginSkills(role).includes("test-design"), `${role} ships test-design`);
  }
});

test("the map: the role lists hold the expected counts", () => {
  assert.equal(ROLE_MAP.roles.analyst.length, 19);
  assert.equal(ROLE_MAP.roles.architect.length, 6);
  assert.equal(ROLE_MAP.roles.dev.length, 8);
  assert.equal(ROLE_MAP.roles.writer.length, 6);
  assert.equal(ROLE_MAP.roles.qa.length, 29);
  assert.equal(ROLE_MAP.shared.length, 8);
});
