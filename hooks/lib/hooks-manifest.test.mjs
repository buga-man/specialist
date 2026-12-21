/**
 * Tests for the host manifests and hook registrations: every hook command must point at
 * an existing adapter, and every host manifest (Codex agent plugin, Claude Code plugin,
 * marketplace, pi package, ZCode plugin, omp package key) must reference paths that exist.
 * Run: node --test hooks/lib/hooks-manifest.test.mjs
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { join } from "node:path";
import { roleNames } from "../../scripts/roles.mjs";

const REPO_ROOT = fileURLToPath(new URL("../..", import.meta.url));
const readJSON = (rel) => JSON.parse(readFileSync(join(REPO_ROOT, rel), "utf8"));

function commandHandlers(manifest) {
  const out = [];
  for (const [, groups] of Object.entries(manifest.hooks ?? {})) {
    for (const group of groups) {
      for (const handler of group.hooks ?? []) {
        if (handler.type === "command") out.push(handler.command);
      }
    }
  }
  return out;
}

test("hook registrations: every command is a node call into hooks/lib and the file exists", () => {
  for (const file of ["hooks/hooks.json", "hooks/hooks-codex.json"]) {
    const manifest = readJSON(file);
    assert.ok(manifest.hooks && Object.keys(manifest.hooks).length > 0, `${file}: hooks present`);
    const commands = commandHandlers(manifest);
    assert.ok(commands.length > 0, `${file}: has command handlers`);
    for (const command of commands) {
      assert.match(
        command,
        /^node "\$\{CLAUDE_PLUGIN_ROOT\}\/hooks\/lib\/[a-z0-9-]+\.mjs"$/,
        `${file}: unexpected command shape: ${command}`,
      );
      const adapter = command.replace(/^node "\$\{CLAUDE_PLUGIN_ROOT\}\//, "").replace(/"$/, "");
      assert.ok(existsSync(join(REPO_ROOT, adapter)), `${file}: adapter exists: ${adapter}`);
    }
  }
});

test("hooks-minimax.json: every command is a node call into a *-minimax bridge adapter, the file exists, commandWindows mirrors it", () => {
  const manifest = readJSON("hooks/hooks-minimax.json");
  assert.ok(manifest.hooks && Object.keys(manifest.hooks).length > 0, "hooks present");
  let count = 0;
  for (const [, groups] of Object.entries(manifest.hooks)) {
    for (const group of groups) {
      for (const handler of group.hooks ?? []) {
        assert.equal(handler.type, "command");
        assert.match(
          handler.command,
          /^node "\$\{PLUGIN_ROOT\}\/hooks\/lib\/[a-z0-9-]+-minimax\.mjs"$/,
          `unexpected command shape: ${handler.command}`,
        );
        assert.equal(
          handler.commandWindows,
          handler.command.replaceAll("/", "\\"),
          `commandWindows must mirror the command with native separators: ${handler.command}`,
        );
        const adapter = handler.command
          .replace(/^node "\$\{PLUGIN_ROOT\}\//, "")
          .replace(/"$/, "");
        assert.ok(existsSync(join(REPO_ROOT, adapter)), `adapter exists: ${adapter}`);
        const bridge = readFileSync(join(REPO_ROOT, adapter), "utf8");
        assert.match(bridge, /runMinimaxAdapter\("/, `${adapter}: delegates through minimax-kit`);
        count++;
      }
    }
  }
  assert.ok(count > 0 && count <= 64, "handler count within the MiniMax 64-handler cap");
});

test("hooks-minimax.json: MiniMax caps every handler at 10 seconds — timeouts are integers 1..10", () => {
  const manifest = readJSON("hooks/hooks-minimax.json");
  const timeouts = [];
  for (const [, groups] of Object.entries(manifest.hooks)) {
    for (const group of groups) {
      for (const handler of group.hooks ?? []) {
        if (handler.type === "command") timeouts.push(handler.timeout);
      }
    }
  }
  assert.ok(timeouts.length > 0, "registrations present");
  for (const t of timeouts) {
    assert.ok(Number.isInteger(t) && t >= 1 && t <= 10, `timeout ${t} outside the MiniMax 1..10 s window`);
  }
});

test("hooks-minimax.json: matchers speak the native lowercase tool names, never Claude aliases", () => {
  const manifest = readJSON("hooks/hooks-minimax.json");
  const pre = (manifest.hooks.PreToolUse ?? []).map((g) => g.matcher ?? "").join("|");
  const post = (manifest.hooks.PostToolUse ?? []).map((g) => g.matcher ?? "").join("|");
  for (const native of ["bash", "edit", "write", "skill"]) {
    assert.ok(new RegExp(`(^|[|,])${native}($|[|,])`).test(pre), `PreToolUse matcher names ${native}`);
  }
  assert.match(post, /(^|\|)bash($|\|)/);
  assert.match(post, /edit/);
  assert.match(post, /write/);
  assert.doesNotMatch(pre, /Bash|Edit|Write|Skill|MultiEdit|NotebookEdit/, "no Claude Code aliases in MiniMax matchers");
  assert.doesNotMatch(post, /Bash|Edit|Write|MultiEdit|NotebookEdit/);
});

test("hooks-codex.json uses the Codex-specific adapters and never the Skill tool", () => {
  const codex = readJSON("hooks/hooks-codex.json");
  const commands = commandHandlers(codex).join("\n");
  assert.match(commands, /spec-gate\.mjs/);
  assert.match(commands, /secrets-guard\.mjs/);
  assert.match(commands, /edit-guard-codex\.mjs/);
  assert.match(commands, /git-watch-codex\.mjs/);
  assert.match(commands, /kb-gate-codex\.mjs/);
  assert.doesNotMatch(commands, /skill-gate\.mjs/); // Codex has no Skill tool
});

/** The guard families (adapter basenames, the -codex / -minimax suffix folded away —
 *  the twins are one guard per the house architecture) registered per event in a manifest. */
function guardFamilies(file) {
  const manifest = readJSON(file);
  const byEvent = {};
  for (const [event, groups] of Object.entries(manifest.hooks ?? {})) {
    const families = new Set();
    for (const group of groups) {
      for (const handler of group.hooks ?? []) {
        if (handler.type !== "command") continue;
        const adapter = handler.command.replace(/^.*\/hooks\/lib\//, "").replace(/"$/, "").replace(/\.mjs$/, "");
        families.add(adapter.replace(/(?:-codex|-minimax)$/, ""));
      }
    }
    byEvent[event] = [...families].sort();
  }
  return byEvent;
}

// The Codex manifest's documented absences, encoded exactly: bash-policy is
// Claude Code/ZCode-only (Codex approval stays with its own config) and skill-gate
// guards the Skill tool, which Codex does not have. Any OTHER family missing from
// one manifest fails this test — a future guard must ship to both hosts (or the
// absence must be consciously encoded here).
const CODEX_ABSENCES = ["bash-policy", "skill-gate"];

test("guard-set parity: every guard family on one host is on the other — except the documented Codex absences", () => {
  const claude = guardFamilies("hooks/hooks.json");
  const codex = guardFamilies("hooks/hooks-codex.json");
  const events = [...new Set([...Object.keys(claude), ...Object.keys(codex)])].sort();
  assert.ok(events.length > 0, "both manifests register hooks");

  for (const event of events) {
    const onClaude = new Set(claude[event] ?? []);
    const onCodex = new Set(codex[event] ?? []);
    const claudeOnly = [...onClaude].filter((f) => !onCodex.has(f)).sort();
    const codexOnly = [...onCodex].filter((f) => !onClaude.has(f)).sort();

    assert.deepEqual(
      codexOnly,
      [],
      `${event}: a guard registered only on Codex — register it in hooks.json too (or encode the absence here)`,
    );
    // The allowed diff is exactly the documented absences — no more, no fewer. If
    // Codex later gains one of them, the diff shrinks and this fails: update the
    // encoding consciously.
    assert.deepEqual(
      claudeOnly,
      CODEX_ABSENCES.filter((f) => onClaude.has(f)).sort(),
      `${event}: the only Claude-side-only guards may be the documented Codex absences (${CODEX_ABSENCES.join(", ")})`,
    );
  }

  // The documented absences are real today: both sit on Claude's PreToolUse and in
  // no Codex event. If they disappear from hooks.json, the parity encoding above
  // collapses to an empty diff — this keeps the documentation honest.
  assert.ok(CODEX_ABSENCES.every((f) => (claude.PreToolUse ?? []).includes(f)), "the absences exist on Claude");
  assert.ok(
    CODEX_ABSENCES.every((f) => !Object.values(codex).some((fams) => fams.includes(f))),
    "the absences are absent on Codex",
  );
});

// MiniMax Code caps every hook handler at 10 seconds (15 s per ordinary event), so
// suite-gate — a project's whole test suite at the commit boundary, budgeted up to
// 600 s on the other hosts — cannot be registered there. That is the documented
// absence; every OTHER family must be present on MiniMax Code too.
const MINIMAX_ABSENCES = ["suite-gate"];

test("guard-set parity: MiniMax Code carries every guard family except the documented 10-second absence", () => {
  const claude = guardFamilies("hooks/hooks.json");
  const minimax = guardFamilies("hooks/hooks-minimax.json");
  const events = [...new Set([...Object.keys(claude), ...Object.keys(minimax)])].sort();
  assert.ok(events.length > 0, "both manifests register hooks");
  for (const event of events) {
    const onClaude = new Set(claude[event] ?? []);
    const onMinimax = new Set(minimax[event] ?? []);
    const claudeOnly = [...onClaude].filter((f) => !onMinimax.has(f)).sort();
    const minimaxOnly = [...onMinimax].filter((f) => !onClaude.has(f)).sort();
    assert.deepEqual(minimaxOnly, [], `${event}: a guard registered only on MiniMax Code`);
    assert.deepEqual(
      claudeOnly,
      MINIMAX_ABSENCES.filter((f) => onClaude.has(f)).sort(),
      `${event}: the only Claude-side-only guards may be the documented MiniMax absences (${MINIMAX_ABSENCES.join(", ")})`,
    );
  }
  assert.ok(MINIMAX_ABSENCES.every((f) => (claude.PreToolUse ?? []).includes(f)), "the absence exists on Claude");
  assert.ok(
    MINIMAX_ABSENCES.every((f) => !Object.values(minimax).some((fams) => fams.includes(f))),
    "the absence is absent on MiniMax Code",
  );
});

test("NotebookEdit asymmetry is intent: gated pre-hoc, never formatted post-hoc", () => {
  // A notebook edit is gated BEFORE it happens (spec-gate scope, config-guard) via the
  // PreToolUse matcher, but never gets the post-edit pipeline (edit-guard's formatter,
  // linter, semgrep): on purpose. A .ipynb is JSON with embedded outputs — prettier's
  // extension set does not carry it, the linters do not target it, and re-running the
  // merged pipeline over the raw JSON risks mangling outputs for no gain. Both manifests
  // encode the same asymmetry (Codex adds apply_patch on both sides — its own patch
  // tool, which IS a text-editing payload the pipeline covers).
  for (const file of ["hooks/hooks.json", "hooks/hooks-codex.json"]) {
    const manifest = readJSON(file);
    const preMatchers = (manifest.hooks.PreToolUse ?? []).map((g) => g.matcher ?? "").join("|");
    assert.match(preMatchers, /NotebookEdit/, `${file}: the PreToolUse edit matcher gates notebooks`);

    const editGroups = (manifest.hooks.PostToolUse ?? []).filter((g) => /Edit/.test(g.matcher || ""));
    assert.equal(editGroups.length, 1, `${file}: one post-edit matcher group`);
    const postMatcher = editGroups[0].matcher ?? "";
    assert.doesNotMatch(
      postMatcher,
      /NotebookEdit/,
      `${file}: the post-edit pipeline skips notebooks — a notebook edit is gated pre-hoc and never formatted post-hoc, on purpose`,
    );
  }
});

test("post-edit guards: exactly one merged edit-guard command per host — no concurrent format/lint processes", () => {
  const cases = [
    ["hooks/hooks.json", "edit-guard.mjs"],
    ["hooks/hooks-codex.json", "edit-guard-codex.mjs"],
  ];
  for (const [file, adapter] of cases) {
    const manifest = readJSON(file);
    const editGroups = (manifest.hooks.PostToolUse ?? []).filter((g) => /Edit/.test(g.matcher || ""));
    assert.equal(editGroups.length, 1, `${file}: one edit matcher group`);
    const commands = commandHandlers({ hooks: { PostToolUse: editGroups } });
    assert.equal(commands.length, 1, `${file}: exactly one command hook on the edit event`);
    assert.match(commands[0], new RegExp(adapter));
  }
});

test("host manifests: names are aligned and referenced paths exist", () => {
  const codexManifest = readJSON("plugin.json");
  assert.equal(codexManifest.name, "specialist");
  assert.equal(codexManifest.skills, "./skills");
  assert.equal(codexManifest.hooks, "./hooks/hooks-codex.json");
  assert.ok(existsSync(join(REPO_ROOT, codexManifest.skills)));
  assert.ok(existsSync(join(REPO_ROOT, codexManifest.hooks)));

  const ccPlugin = readJSON(".claude-plugin/plugin.json");
  assert.equal(ccPlugin.name, "specialist");
  assert.ok(existsSync(join(REPO_ROOT, "hooks/hooks.json")));

  const marketplace = readJSON(".claude-plugin/marketplace.json");
  assert.equal(marketplace.name, "specialist");
  assert.equal(marketplace.plugins[0].name, "specialist");
  assert.equal(marketplace.plugins[0].source, "./");

  // The role plugins: skills-only siblings of the full bundle, generated from the
  // roles map into roles/<role>/ (compliance flags drift; this checks the wiring —
  // the marketplace entry resolves to a directory with a plugin manifest). The role
  // names derive from the roles map — no second list to drift.
  const roles = roleNames();
  assert.ok(roles.length >= 5, "the roles map knows the five roles");
  assert.equal(marketplace.plugins.length, 1 + roles.length, "the bundle + one plugin per role");
  marketplace.plugins.slice(1).forEach((entry, i) => {
    const role = roles[i];
    assert.equal(entry.name, `specialist-${role}`, `marketplace entry ${i + 1}`);
    assert.equal(entry.source, `./roles/${role}`);
    assert.ok(existsSync(join(REPO_ROOT, "roles", role, ".claude-plugin", "plugin.json")), `${role} manifest`);
    assert.ok(existsSync(join(REPO_ROOT, "roles", role, "plugin.json")), `${role} Codex manifest`);
    assert.ok(existsSync(join(REPO_ROOT, "roles", role, "skills")), `${role} skills tree`);
  });

  const piPackage = readJSON("package.json");
  assert.equal(piPackage.name, "specialist");
  assert.deepEqual(piPackage.pi.skills, ["./skills"]);
  assert.deepEqual(piPackage.pi.extensions, ["./extensions"]);
  assert.ok(existsSync(join(REPO_ROOT, "skills")));
  assert.ok(existsSync(join(REPO_ROOT, "extensions")));

  assert.ok(existsSync(join(REPO_ROOT, "plugins/opencode/index.ts")), "OpenCode plugin entry");

  // ZCode is protocol-compatible with Claude Code for hooks (the same seven events, the
  // same SessionStart matchers, ${CLAUDE_PLUGIN_ROOT}, exit 2 = block), so it reuses
  // hooks.json and the Claude Code adapters — no ZCode-specific manifest wiring.
  const zcodePlugin = readJSON(".zcode-plugin/plugin.json");
  assert.equal(zcodePlugin.name, "specialist");
  assert.equal(zcodePlugin.skills, "./skills");
  assert.equal(zcodePlugin.hooks, "./hooks/hooks.json");
  assert.ok(existsSync(join(REPO_ROOT, zcodePlugin.skills)));
  assert.ok(existsSync(join(REPO_ROOT, zcodePlugin.hooks)));

  // MiniMax Code native manifest (.minimax-plugin/plugin.json): explicit skill paths,
  // the MiniMax hook registration, icons inside the package.
  const minimax = readJSON(".minimax-plugin/plugin.json");
  assert.equal(minimax.schemaVersion, 1);
  assert.equal(minimax.name, "specialist");
  assert.equal(minimax.category, "Code");
  assert.deepEqual(minimax.apps, []);
  assert.deepEqual(minimax.mcpServers, []);
  assert.ok(Array.isArray(minimax.exampleQueries) && minimax.exampleQueries.length > 0);
  assert.deepEqual(minimax.hooks, ["hooks/hooks-minimax.json"]);
  assert.ok(existsSync(join(REPO_ROOT, minimax.hooks[0])), "MiniMax hook manifest exists");
  for (const iconField of ["icon", "darkIcon"]) {
    assert.match(minimax[iconField], /\.png$/, `${iconField} is a png`);
    assert.ok(existsSync(join(REPO_ROOT, minimax[iconField])), `${iconField} exists`);
  }
  const onDisk = readdirSync(join(REPO_ROOT, "skills"), { withFileTypes: true })
    .filter((d) => d.isDirectory() && existsSync(join(REPO_ROOT, "skills", d.name, "SKILL.md")))
    .map((d) => `skills/${d.name}/SKILL.md`)
    .sort();
  assert.deepEqual(minimax.skills, onDisk, "MiniMax manifest lists exactly the skills on disk");
});

test("timeouts: every registration in both manifests sets a numeric timeout — a hung tool must never stall a turn", () => {
  for (const file of ["hooks/hooks.json", "hooks/hooks-codex.json"]) {
    const manifest = readJSON(file);
    const timeouts = [];
    for (const [, groups] of Object.entries(manifest.hooks)) {
      for (const group of groups) {
        for (const handler of group.hooks ?? []) {
          if (handler.type === "command") timeouts.push(handler.timeout);
        }
      }
    }
    assert.ok(timeouts.length > 0, `${file}: registrations present`);
    for (const t of timeouts) {
      assert.ok(Number.isFinite(t) && t >= 10 && t <= 600, `${file}: timeout ${t}`);
    }
  }
});

test("SessionStart matchers include the compaction re-orientation on both hosts", () => {
  for (const file of ["hooks/hooks.json", "hooks/hooks-codex.json"]) {
    const manifest = readJSON(file);
    const matchers = (manifest.hooks.SessionStart ?? []).map((g) => g.matcher).join("|");
    assert.match(matchers, /clear/, `${file}: clear`);
    assert.match(matchers, /compact/, `${file}: compact`);
  }
});

test("omp-only surfaces: the omp layer rides the omp manifest key alone — base hosts stay clean", () => {
  const pkg = readJSON("package.json");

  // The omp layer exists and is wired: the command modules are listed in the omp
  // manifest key and resolve to real files; the rule and prompt trees omp loads
  // conventionally (the only host that scans rules/ and prompts/) are present.
  assert.ok(Array.isArray(pkg.omp.commands) && pkg.omp.commands.length > 0, "omp.commands listed");
  for (const entry of pkg.omp.commands) {
    assert.match(entry, /^\.\/omp\/commands\/[^/]+\.ts$/, `omp command path shape: ${entry}`);
    assert.ok(existsSync(join(REPO_ROOT, entry)), `omp command file exists: ${entry}`);
  }
  assert.ok(existsSync(join(REPO_ROOT, "rules")), "rules/ present (omp-only conventional load)");
  assert.ok(existsSync(join(REPO_ROOT, "prompts")), "prompts/ present (omp-only conventional load)");

  // The pi manifest twin stays base (skills + extensions only) — the layer must not
  // leak to the host that shares the extensions tree.
  assert.equal(pkg.pi.commands, undefined, "pi key carries no commands");
  assert.deepEqual(Object.keys(pkg.pi).sort(), ["extensions", "skills"], "pi key stays base");

  // The leak-prone conventional plugin dirs stay absent from the repo root: Claude
  // Code and ZCode read commands/ and agents/ from plugin packages, so an omp
  // command shipped there would ride every marketplace install.
  for (const leak of ["commands", "agents"]) {
    assert.ok(!existsSync(join(REPO_ROOT, leak)), `no root-level ${leak}/ (Claude Code and ZCode would load it)`);
  }

  // The omp fork of the settle gate stays wired and bounded: the session_stop fork
  // exists and carries the settle budget (source probe — the TS branches have no
  // executable tests here).
  const kbGate = readFileSync(join(REPO_ROOT, "extensions", "kb-gate.ts"), "utf8");
  assert.match(kbGate, /session_stop/, "kb-gate registers the omp settle fork");
  assert.match(kbGate, /SETTLE_BUDGET/, "kb-gate bounds the omp continuation chain");
});

test("versions: every manifest field carries the same version (the version-sync rule, enforced)", () => {
  const marketplace = readJSON(".claude-plugin/marketplace.json");
  const versions = {
    "claude-plugin/plugin.json": readJSON(".claude-plugin/plugin.json").version,
    "plugin.json (Codex)": readJSON("plugin.json").version,
    "package.json (pi)": readJSON("package.json").version,
    "zcode-plugin/plugin.json (ZCode)": readJSON(".zcode-plugin/plugin.json").version,
    ".minimax-plugin/plugin.json (MiniMax Code)": readJSON(".minimax-plugin/plugin.json").version,
    "marketplace.json metadata": marketplace.metadata?.version,
    "marketplace.json plugins[0]": marketplace.plugins?.[0]?.version,
    "marketplace.json root": marketplace.version,
  };
  // The role plugins' generated manifests ride the same version (compliance rebuilds
  // them from package.json — this keeps the rule honest after a bump). The names come
  // from the roles map, like everywhere else.
  for (const role of roleNames()) {
    versions[`roles/${role}/plugin.json`] = readJSON(`roles/${role}/plugin.json`).version;
    versions[`roles/${role}/.claude-plugin/plugin.json`] = readJSON(
      `roles/${role}/.claude-plugin/plugin.json`,
    ).version;
  }
  marketplace.plugins.slice(1).forEach((entry, i) => {
    versions[`marketplace.json plugins[${i + 1}] (${entry.name})`] = entry.version;
  });
  for (const [place, version] of Object.entries(versions)) {
    assert.ok(typeof version === "string" && /^\d+\.\d+\.\d+$/.test(version), `${place}: ${version}`);
  }
  const unique = new Set(Object.values(versions));
  assert.equal(unique.size, 1, `versions diverged: ${JSON.stringify(versions)}`);
});
