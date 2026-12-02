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
 *   - .claude-plugin/marketplace.json — 7 fields: the bundle entry, the four role
 *     entries, metadata, and the root version
 *
 * The same-version-everywhere rule is enforced by hooks/lib/hooks-manifest.test.mjs
 * (npm test); this script is what keeps it true without a hand dance across five files.
 *
 * Exit codes: 0 — bumped, 1 — findings (a manifest without the old version, or the
 * target equals the current), 2 — usage error.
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

function main() {
  const [command, target] = process.argv.slice(2);
  if (command !== "set" || !target || !SEMVER_RE.test(target)) {
    process.stdout.write(
      "usage: node scripts/version.mjs set <major.minor.patch>\n" +
        "  rewrites the version in the five static manifests; the role manifests follow\n" +
        "  via: node scripts/compliance.mjs --fix\n",
    );
    process.exit(2);
  }

  const current = JSON.parse(readFileSync(join(REPO_ROOT, "package.json"), "utf8")).version;
  if (target === current) {
    process.stdout.write(`version: ${target} is already the current version\n`);
    process.exit(1);
  }

  const findings = [];
  for (const rel of VERSION_FILES) {
    const path = join(REPO_ROOT, rel);
    const { text, count } = applyVersion(readFileSync(path, "utf8"), current, target);
    if (!count) {
      findings.push(`${rel}: no "${current}" found — the manifest drifted from package.json`);
      continue;
    }
    writeFileSync(path, Buffer.from(text, "utf8"));
    console.log(`${rel}: ${count} × ${current} → ${target}`);
  }
  if (findings.length) {
    process.stdout.write(findings.map((f) => `- ${f}`).join("\n") + `\n${findings.length} finding(s)\n`);
    process.exit(1);
  }
  console.log(`version: ${current} → ${target}; now run: node scripts/compliance.mjs --fix`);
}

// The script runs both as an import and as a CLI — main() only when executed.
if (fileURLToPath(import.meta.url) === process.argv[1]) {
  main();
}
