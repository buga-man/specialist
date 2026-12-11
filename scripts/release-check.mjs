#!/usr/bin/env node
/**
 * release-check.mjs — the two release checks a local `npm test` cannot make: the
 * tag of a release against the version in the manifests, and the ignore rules of a
 * checkout against a fresh directory.
 *
 * 1. The tag. `scripts/version.mjs` writes the version into five manifests, and
 *    nothing compared them with the pushed tag: a tag could name a version the
 *    plugin does not carry, and the release would ship under a number nobody can
 *    install.
 * 2. The ignore rules. Git reads a line that holds only CR as an empty pattern,
 *    and an empty pattern matches every directory. A CRLF `.gitignore` — what a
 *    Windows checkout with core.autocrlf=true produces — therefore made git
 *    answer "ignored" for any new directory: `git check-ignore -- skills/new-skill/`
 *    matched the empty pattern of the blank line (the 0.62.0 review, F-04). The
 *    defect lived in the checkout, so only a checkout catches it: the probe asks
 *    git about a fresh directory, in the working tree CI checked out.
 *
 * Both checks are pure over their inputs: the git calls arrive through an injected
 * `run`, so the tests need neither a repository nor a Windows checkout.
 *
 * Exit codes: 0 — clean, 1 — findings, 2 — a usage error.
 * Run: node scripts/release-check.mjs tag | ignore
 */
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

import { VERSION_FILES } from "./version.mjs";

const REPO_ROOT = fileURLToPath(new URL("..", import.meta.url));

/** The ignore file the CR defect lived in. */
export const GITIGNORE = ".gitignore";

/** The rules the ignore file must keep — the fix must not empty the file. */
export const MUST_BE_IGNORED = ["node_modules/", ".DS_Store"];

/**
 * The findings of a tag that does not match the versions in the manifests.
 * @param {Record<string, string>} manifests the file → version map
 * @param {string} tag the tag, with or without the leading v
 * @returns {string[]} the findings; empty when the tag matches everywhere
 */
export function tagFindings(manifests, tag) {
  const wanted = String(tag ?? "").trim().replace(/^v/, "");
  if (!/^\d+\.\d+\.\d+$/.test(wanted)) {
    return [`the tag "${tag}" is not a major.minor.patch version`];
  }
  const findings = [];
  for (const [file, version] of Object.entries(manifests ?? {})) {
    if (version !== wanted) {
      findings.push(`${file}: version ${version ?? "(none)"} does not match the tag v${wanted}`);
    }
  }
  return findings;
}

/**
 * The versions of the manifests that carry the version.
 * @param {string} root the repository root
 * @param {string[]} files the manifest paths, relative to the root
 * @returns {Record<string, string>} the file → version map; a manifest that is
 *   missing or unreadable maps to "(none)" — the tag check reports it
 */
export function manifestVersions(root, files) {
  const versions = {};
  for (const rel of files) {
    const path = join(root, rel);
    if (!existsSync(path)) {
      versions[rel] = "(none)";
      continue;
    }
    try {
      versions[rel] = JSON.parse(readFileSync(path, "utf8")).version ?? "(none)";
    } catch {
      versions[rel] = "(none)";
    }
  }
  return versions;
}

/**
 * The findings of an ignore file that holds CR characters: git reads the CR as
 * part of the pattern, and a line that holds only CR is an empty pattern — an
 * empty pattern matches every directory.
 * @param {string} text the file as it sits in the working tree
 * @param {string} label how the file is named in the finding
 * @returns {string[]} the findings; empty when the file holds no CR
 */
export function crFindings(text, label = GITIGNORE) {
  const source = String(text ?? "");
  if (!source.includes("\r")) return [];
  const crOnly = source
    .split("\n")
    .filter((line) => line.includes("\r") && line.replace(/\r/g, "").trim() === "").length;
  const why = crOnly
    ? `${crOnly} line(s) hold only CR — git reads such a line as an empty pattern, and an empty pattern matches every directory`
    : "git reads the CR as part of the pattern, so the rule no longer matches the path it names";
  return [`${label}: the file holds CR characters — ${why}`];
}

/**
 * The findings of the ignore probe: a fresh directory must be visible to git, and
 * the rules the ignore file exists for must still ignore what they ignored.
 * @param {object} deps
 * @param {(cmd: string, args: string[]) => {status: number|null, stdout: string}} deps.run
 * @param {string} deps.probeFile the file inside the fresh directory
 * @param {string} deps.probeDir the fresh directory
 * @param {string[]} deps.mustBeIgnored the paths that must stay ignored
 * @returns {string[]} the findings; empty when the rules behave
 */
export function ignoreProbeFindings({
  run,
  probeFile,
  probeDir,
  mustBeIgnored = MUST_BE_IGNORED,
}) {
  const findings = [];
  // The directory with its trailing slash: that is the form git answers
  // "ignored" for when a blank line of the ignore file became an empty
  // pattern. The file inside stayed visible even then, so the directory is the
  // shape to ask about.
  const ignored = run("git", ["check-ignore", "-q", "--", `${probeDir}/`]);
  if (ignored.status === 0) {
    findings.push(`${probeDir}/ is ignored — the ignore rules swallow a fresh directory`);
  } else if (ignored.status !== 1) {
    findings.push(`git check-ignore failed on ${probeDir}/ (exit ${ignored.status})`);
  }
  const status = run("git", ["status", "--porcelain", "--untracked-files=all", "--", probeDir]);
  if (!String(status.stdout ?? "").includes(probeFile)) {
    findings.push(`${probeFile} does not appear in git status — the working tree does not see it`);
  }
  for (const path of mustBeIgnored) {
    const res = run("git", ["check-ignore", "-q", "--", path]);
    if (res.status !== 0) {
      findings.push(`${path} is no longer ignored — the ignore file lost a rule it must keep`);
    }
  }
  return findings;
}

/**
 * Run a command and return its status and output.
 * @param {string} cmd the command
 * @param {string[]} args the arguments
 * @param {string} cwd the working directory
 * @returns {{status: number|null, stdout: string, stderr: string}}
 */
function run(cmd, args, cwd = REPO_ROOT) {
  const res = spawnSync(cmd, args, { cwd, encoding: "utf8", windowsHide: true });
  return { status: res.status, stdout: res.stdout ?? "", stderr: res.stderr ?? "" };
}

function usage() {
  process.stdout.write(
    Buffer.from(
      "usage: node scripts/release-check.mjs tag [--tag v<major.minor.patch>]\n" +
        "  compares the tag with the version in every manifest\n" +
        "usage: node scripts/release-check.mjs ignore\n" +
        "  probes the ignore rules of this checkout with a fresh directory\n",
      "utf8",
    ),
  );
  process.exit(2);
}

function tagCommand(args) {
  const flag = args.indexOf("--tag");
  const tag =
    (flag >= 0 ? args[flag + 1] : undefined) ??
    process.env.GITHUB_REF_NAME ??
    process.env.GITHUB_REF?.replace(/^refs\/tags\//, "");
  if (!tag) {
    process.stdout.write(
      Buffer.from("release-check: no tag — pass --tag v0.62.0 or set GITHUB_REF_NAME\n", "utf8"),
    );
    process.exit(2);
  }
  const versions = manifestVersions(REPO_ROOT, VERSION_FILES);
  const findings = tagFindings(versions, tag);
  if (findings.length) {
    process.stdout.write(
      Buffer.from(
        findings.map((f) => `- ${f}`).join("\n") + `\n${findings.length} finding(s)\n`,
        "utf8",
      ),
    );
    process.exit(1);
  }
  process.stdout.write(
    Buffer.from(
      `release-check: the tag ${tag} matches the version in ${Object.keys(versions).length} manifests\n`,
      "utf8",
    ),
  );
}

function ignoreCommand() {
  const probeDir = `probe-ignore-${process.pid}`;
  const probeFile = `${probeDir}/probe.txt`;
  const abs = join(REPO_ROOT, probeDir);
  const findings = [];
  try {
    mkdirSync(abs, { recursive: true });
    writeFileSync(join(abs, "probe.txt"), Buffer.from("probe\n", "utf8"));

    // The bytes of the ignore file in the working tree — the defect itself.
    const ignorePath = join(REPO_ROOT, GITIGNORE);
    if (existsSync(ignorePath)) {
      findings.push(...crFindings(readFileSync(ignorePath, "utf8"), `${GITIGNORE} (working tree)`));
    }
    // The bytes of the committed ignore file — a CRLF blob outlives the checkout.
    const blob = run("git", ["show", `:/${GITIGNORE}`]);
    if (blob.status === 0) {
      findings.push(...crFindings(blob.stdout, `${GITIGNORE} (committed)`));
    }
    // The behaviour: git must see the fresh directory, and must keep ignoring
    // the paths the file is there for.
    findings.push(...ignoreProbeFindings({ run, probeFile, probeDir }));
  } finally {
    rmSync(abs, { recursive: true, force: true });
  }
  if (findings.length) {
    process.stdout.write(
      Buffer.from(
        findings.map((f) => `- ${f}`).join("\n") + `\n${findings.length} finding(s)\n`,
        "utf8",
      ),
    );
    process.exit(1);
  }
  process.stdout.write(
    Buffer.from(
      `release-check: the ignore rules of this checkout are clean — ${probeDir}/ is visible to git\n`,
      "utf8",
    ),
  );
}

function main() {
  const [command, ...rest] = process.argv.slice(2);
  if (command === "tag") return tagCommand(rest);
  if (command === "ignore") return ignoreCommand(rest);
  return usage();
}

if (fileURLToPath(import.meta.url) === process.argv[1]) {
  main();
}
