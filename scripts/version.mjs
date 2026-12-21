#!/usr/bin/env node
/**
 * version.mjs — the single-source version bump. The version lives in package.json and
 * is mirrored into the five static host manifests; the role plugins' manifests are not
 * touched here — they are derived artifacts that scripts/compliance.mjs regenerates
 * from package.json (run it right after this).
 *
 * Mirrored files (every occurrence of `"OLD"` → `"NEW"`):
 *   - package.json (pi)
 *   - plugin.json (Codex)
 *   - .claude-plugin/plugin.json (Claude Code)
 *   - .zcode-plugin/plugin.json (ZCode)
 *   - .minimax-plugin/plugin.json (MiniMax Code)
 *   - .claude-plugin/marketplace.json — 8 fields: the bundle entry, the five role
 *     entries, metadata, and the root version
 *
 * The same-version-everywhere rule is enforced by hooks/lib/hooks-manifest.test.mjs
 * (npm test); this script is what keeps it true without a hand dance across five files.
 *
 * The bump is ATOMIC (2026-12-11): every rewrite is computed before anything is
 * written, and one manifest that no longer carries the old version aborts the whole
 * bump — the tree stays untouched. The earlier loop wrote file after file and only
 * then reported the drift, leaving the tree half-updated and the version test failing
 * with an opaque mismatch.
 *
 * The bump only moves FORWARD: the target must be strictly greater than the current
 * version, compared semver-wise (major, then minor, then patch — `0.10.0` is above
 * `0.9.0`, a string compare would say otherwise). A downgrade is refused; the same
 * version is a no-op reported as a finding.
 *
 * Exit codes: 0 — bumped, 1 — findings (a manifest without the old version, a
 * downgrade, or the target equals the current), 2 — usage error.
 *
 * Run: node scripts/version.mjs set <major.minor.patch>
 */
import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { join } from "node:path";

const REPO_ROOT = fileURLToPath(new URL("..", import.meta.url)); // this file sits in <root>/scripts/

export const VERSION_FILES = [
  "package.json",
  "plugin.json",
  ".claude-plugin/plugin.json",
  ".zcode-plugin/plugin.json",
  ".minimax-plugin/plugin.json",
  ".claude-plugin/marketplace.json",
];

const SEMVER_RE = /^\d+\.\d+\.\d+$/;

/** Replace every quoted occurrence of the old version with the new one. Quoted-only:
 *  these are JSON manifests, and the quotes keep an accidental substring match
 *  (a changelog line, a dependency range) out of the rewrite. */
export function applyVersion(text, oldVersion, newVersion) {
  const needle = `"${oldVersion}"`;
  const count = text.split(needle).length - 1;
  return { text: count ? text.split(needle).join(`"${newVersion}"`) : text, count };
}

/** Compare two versions numerically — major, then minor, then patch. Returns -1, 0
 *  or 1. Numeric, not lexicographic: `0.10.0` is above `0.9.0`, a string compare
 *  would put it below. */
export function compareVersions(a, b) {
  const pa = String(a).split(".").map(Number);
  const pb = String(b).split(".").map(Number);
  for (let i = 0; i < 3; i++) {
    const x = pa[i] ?? 0;
    const y = pb[i] ?? 0;
    if (x !== y) return x < y ? -1 : 1;
  }
  return 0;
}

/** The whole bump, over a tree root: the rewrite of every manifest is computed
 *  FIRST, and only a bump with no findings touches the disk. Returns
 *  { findings, written, note } — `written` lists the files actually rewritten,
 *  `note` carries the message of a refused bump (same version, downgrade).
 *  The root is a parameter so the test can run the real thing over a copy of the
 *  tree (a drift must leave the copy byte-identical). */
export function bumpVersion(root, current, target) {
  const order = compareVersions(target, current);
  if (order === 0) {
    return { findings: [], written: [], note: `version: ${target} is already the current version` };
  }
  if (order < 0) {
    return {
      findings: [],
      written: [],
      note: `version: ${target} is older than the current ${current} — a version bump only moves forward`,
    };
  }

  const findings = [];
  const writes = [];
  for (const rel of VERSION_FILES) {
    const path = join(root, rel);
    const { text, count } = applyVersion(readFileSync(path, "utf8"), current, target);
    if (!count) {
      findings.push(`${rel}: no "${current}" found — the manifest drifted from package.json`);
      continue;
    }
    writes.push({ rel, path, text, count });
  }
  // Atomic: one drifted manifest aborts the whole bump — nothing is written.
  if (findings.length) return { findings, written: [], note: null };

  for (const write of writes) writeFileSync(write.path, Buffer.from(write.text, "utf8"));
  return { findings: [], written: writes.map((w) => ({ rel: w.rel, count: w.count })), note: null };
}

function main() {
  const [command, target] = process.argv.slice(2);
  if (command !== "set" || !target || !SEMVER_RE.test(target)) {
    process.stdout.write(
      Buffer.from(
        "usage: node scripts/version.mjs set <major.minor.patch>\n" +
          "  rewrites the version in the five static manifests; the role manifests follow\n" +
          "  via: node scripts/compliance.mjs --fix\n",
        "utf8",
      ),
    );
    process.exit(2);
  }

  const current = JSON.parse(readFileSync(join(REPO_ROOT, "package.json"), "utf8")).version;
  const { findings, written, note } = bumpVersion(REPO_ROOT, current, target);
  if (note) {
    process.stdout.write(Buffer.from(note + "\n", "utf8"));
    process.exit(1);
  }
  if (findings.length) {
    process.stdout.write(
      Buffer.from(findings.map((f) => `- ${f}`).join("\n") + `\n${findings.length} finding(s)\n`, "utf8"),
    );
    process.exit(1);
  }
  for (const file of written) {
    process.stdout.write(Buffer.from(`${file.rel}: ${file.count} × ${current} → ${target}\n`, "utf8"));
  }
  process.stdout.write(
    Buffer.from(`version: ${current} → ${target}; now run: node scripts/compliance.mjs --fix\n`, "utf8"),
  );
}

// The script runs both as an import and as a CLI — main() only when executed.
if (fileURLToPath(import.meta.url) === process.argv[1]) {
  main();
}
