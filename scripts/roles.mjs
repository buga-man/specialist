/**
 * roles.mjs — the single source of truth for the role split of the specialist
 * framework: which skill ships in which role plugin, and what the generated
 * plugin manifests say. Consumers:
 *   - scripts/compliance.mjs — validates the map against skills/ on disk and
 *     regenerates the committed roles/ trees with --fix;
 *   - scripts/copy-skills.sh --role <role> — takes the skill list from this CLI;
 *   - hooks/lib/skill-gate-core.mjs — the `role:` profile of .spec-gate decides
 *     out-of-role blocks from the same map (no second list to drift).
 *
 * Pure data and pure functions only — no I/O here (the house rule for cores).
 * CLI: node scripts/roles.mjs <role> — prints the plugin's skill names, one per
 * line; no argument prints usage. Exit codes: 0 — listed, 2 — unknown role.
 */
import { pathToFileURL } from "node:url";

/** The role → skills map. A role list is also its working-cycle order (docs and
 *  the generated README show it). Every skill from skills/ must appear exactly
 *  once — in one role or in shared (compliance enforces it). `shared` ships in
 *  every role plugin and in the full bundle: the router must be present exactly
 *  wherever the framework is. */
export const ROLE_MAP = {
  roles: {
    analyst: [
      "project-brief",
      "requirements-intake",
      "product-discovery",
      "brainstorm",
      "system-analysis",
      "process-map",
      "research-synthesis",
      "readiness-check",
      "decision-log",
      "product-glossary",
      "opportunity-scan",
      "value-review",
      "portfolio-review",
      "launch-plan",
      "business-case",
      "business-signoff",
      "stakeholder-update",
      "product-index",
      "role-analyst",
    ],
    architect: [
      "system-thinking",
      "arch-prototyping",
      "decompositor",
      "adr",
      "arch-review",
      "role-architect",
    ],
    dev: [
      "implementation-plan",
      "change-impact",
      "spec-implementation",
      "codestyle",
      "lazy",
      "root-cause",
      "refactor",
      "role-dev",
    ],
    writer: [
      "delivery-report",
      "tc-from-code",
      "tech-writer",
      "docs-sanity",
      "trace-audit",
      "role-writer",
    ],
    qa: [
      "test-analysis",
      "spec-review",
      "stand-acceptance",
      "code-review",
      "bug-hunt",
      "defect-triage",
      "role-qa",
      "qa-analyze-test-run",
      "qa-test-run-triage",
      "qa-fail-cluster",
      "qa-requirement-questions",
      "qa-failure-triage",
      "qa-playwright-py-writer",
      "qa-pytest-writer",
      "qa-data-factory",
      "qa-diagram-generator",
      "qa-flaky-detector",
      "qa-test-healer",
      "qa-test-reviewer",
      "qa-review-tc",
      "qa-nfr-test-writer",
      "qa-visual-regression-writer",
      "qa-manual-test-designer",
      "qa-testcase-from-ui",
      "qa-browser-data-collector",
      "qa-changelog-analyzer",
      "qa-nfr-analyst",
      "qa-plan-creator",
      "qa-environment-checker",
      "qa-bug-ticket-creator",
      "qa-verify-requirements",
      "qa-api-contract-curator",
    ],
  },
  // kb-index and test-design are shared: bootstrap (in every role) runs kb.mjs build,
  // docs-sanity (writer) runs the kb-index audit, tc-from-code (writer) runs cases.mjs
  // check, and sh-traceability (shared) links the TEST-ID registry test-design owns.
  // A CLI its role does not ship is an unrunnable step (the F-10 gate).
  shared: [
    "dispatch",
    "bootstrap",
    "scouts",
    "retro",
    "sh-traceability",
    "sh-tracker",
    "kb-index",
    "test-design",
  ],
};

/** The marketplace/plugin manifest description of each role plugin. Also the
 *  mission line of the generated roles/<role>/README.md. */
export const ROLE_DESCRIPTIONS = {
  analyst:
    "The analyst role of the specialist framework — a project idea to a brief and docs-only workspace (project-brief), " +
    "requirements intake from documents and correspondence (requirements-intake), a business goal to ranked product " +
    "initiatives and the roadmap (product-discovery), a raw task to a business spec and the as-is system picture behind " +
    "it (brainstorm, system-analysis), evidence-backed process maps (process-map), research synthesis and journey maps " +
    "(research-synthesis), readiness checks before handoff (readiness-check), decision and assumption logs (decision-log), " +
    "the product glossary (product-glossary), product improvement candidates (opportunity-scan), the value loop after " +
    "release (value-review), portfolio reviews and the measurement calendar (portfolio-review), launch plans (launch-plan), " +
    "business cases (business-case), business sign-off checklists (business-signoff), stakeholder updates " +
    "(stakeholder-update), product-layer federation (product-index), and the knowledge index that keeps the project's " +
    "documentation navigable. " +
    "Skills-only plugin; the guards ship with the full specialist bundle.",
  writer:
    "The writer role of the specialist framework — after the implementation lands: the " +
    "as-built delivery report (what each feature added, the impact it carries), test " +
    "cases derived from the implemented logic, the docs audit and the end-user manual, " +
    "corpus hygiene sweeps, and the traceability audit. The delivery report feeds the " +
    "spec audit; acceptance stays with qa. Skills-only plugin; the guards ship with the " +
    "full specialist bundle.",
  architect:
    "The architect role of the specialist framework — the business spec to system truth: " +
    "implementation specs (repositories, contracts, blast radius), per-repository specs, " +
    "decision records for what outlives the feature, feasibility prototyping for the " +
    "forks analysis cannot settle, and design-conformance review. The " +
    "business spec binds the architect; the system and repo specs bind dev; the plan is " +
    "its argument. Skills-only plugin; the guards ship with the full specialist bundle.",
  dev:
    "The developer role of the specialist framework — a repo spec to spec-driven code: " +
    "implementation plans, tests-first minimal implementation, conventions, bug " +
    "root-causing, and standalone behavior-preserving refactoring. Skills-only " +
    "plugin; the guards ship with the full specialist bundle.",
  qa:
    "The QA/reviewer role of the specialist framework — spec-side test analysis (holes, " +
    "missed criteria, corner cases), test design, acceptance against the specs, " +
    "live-stand acceptance, quality review, adversarial bug and security hunting, " +
    "defect triage. Skills-only plugin; the guards ship with the full specialist bundle.",
};

/** The role names, in map order. */
export function roleNames() {
  return Object.keys(ROLE_MAP.roles);
}

/** The skill names a role plugin ships (its role skills in cycle order + shared),
 *  or null for an unknown role. */
export function pluginSkills(role) {
  const list = ROLE_MAP.roles[role];
  if (!list) return null;
  return [...list, ...ROLE_MAP.shared];
}

/** Every specialist skill name the map knows (roles + shared), sorted. */
export function knownSkills() {
  return [...new Set([...Object.values(ROLE_MAP.roles).flat(), ...ROLE_MAP.shared])].sort();
}

/** Where a skill is assigned — a role name, "shared", or null for a skill the map
 *  does not know (a third-party skill: the role gate lets it through). */
export function roleOf(skill) {
  for (const [role, list] of Object.entries(ROLE_MAP.roles)) {
    if (list.includes(skill)) return role;
  }
  if (ROLE_MAP.shared.includes(skill)) return "shared";
  return null;
}

/** Map validation against the on-disk skill list: every disk skill assigned
 *  exactly once (a role or shared), every mapped skill present on disk.
 *  Returns findings — [] when the map is sound. */
export function validateRoleMap(diskSkillNames) {
  const findings = [];
  const disk = new Set(diskSkillNames);
  const assignment = new Map();
  for (const [where, list] of [
    ...Object.entries(ROLE_MAP.roles),
    ["shared", ROLE_MAP.shared],
  ]) {
    for (const skill of list) {
      const count = assignment.get(skill);
      if (count) {
        findings.push(`roles map: "${skill}" is assigned to both ${count} and ${where}`);
      } else {
        assignment.set(skill, where);
      }
      if (!disk.has(skill)) {
        findings.push(`roles map: "${skill}" is assigned to ${where} but skills/${skill}/SKILL.md does not exist`);
      }
    }
  }
  for (const skill of disk) {
    if (!assignment.has(skill)) {
      findings.push(`roles map: skills/${skill} is not assigned — add it to scripts/roles.mjs`);
    }
  }
  return findings;
}

/** The plugin manifest objects of a role plugin: `.claude-plugin/plugin.json`
 *  (Claude Code and ZCode read the marketplace source dir) and the root
 *  `plugin.json` (Codex) — identical content, roles carry no hooks. Null for an
 *  unknown role. */
export function rolePluginManifests(role, version) {
  const description = ROLE_DESCRIPTIONS[role];
  if (!description) return null;
  const manifest = {
    name: `specialist-${role}`,
    description,
    version,
    author: { name: "Specialist" },
    skills: "./skills",
  };
  return { claude: manifest, codex: manifest };
}

/** Is this module the script the user actually invoked? The check is by identity
 *  (the resolved URL of the entry point), not by spelling: a suffix match on the
 *  invocation path is case-sensitive, so `node SCRIPTS/roles.mjs qa` (any other
 *  casing of the directory) skipped the CLI block entirely — zero lines, exit 0,
 *  a silent success. On Windows the drive letter and the path casing differ
 *  between the two spellings, so the comparison is done on the lowercased URL
 *  (Windows paths are case-insensitive). */
export function isCliInvocation(argvPath, moduleUrl, platform = process.platform) {
  if (!argvPath) return false;
  try {
    const invoked = pathToFileURL(argvPath).href;
    if (invoked === moduleUrl) return true;
    return platform === "win32" && invoked.toLowerCase() === moduleUrl.toLowerCase();
  } catch {
    return false;
  }
}

// The module runs both as an import and as a CLI — the listing only when executed.
if (isCliInvocation(process.argv[1], import.meta.url)) {
  const role = process.argv[2];
  const skills = role ? pluginSkills(role) : null;
  if (!skills) {
    process.stdout.write(
      Buffer.from(
        "usage: node scripts/roles.mjs <role>\n" +
          `  <role>  one of: ${roleNames().join(", ")} — prints the plugin's skill names\n`,
        "utf8",
      ),
    );
    process.exit(2);
  }
  process.stdout.write(Buffer.from(skills.join("\n") + "\n", "utf8"));
}
