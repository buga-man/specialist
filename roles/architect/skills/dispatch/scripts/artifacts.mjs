/**
 * artifacts.mjs — the single source of truth for the specialist artifact geography.
 *
 * The hierarchy has two axes:
 *   - the role zone (owner) — who writes an artifact kind;
 *   - the chain folder — docs/chains/<slug>/ — one feature's dossier: the spec,
 *     the system spec, the repo specs, the plans, the reports and the cases of one
 *     topic live together, linked by the folder instead of a filename glob.
 *
 * Every path template here is the registry the hooks, the skill scripts and the
 * skills' documentation resolve through. The legacy flat layout (docs/specs,
 * docs/plans, docs/tests, docs/qa) stays readable: hooks scan both layouts and
 * prefer the chain folder on a date tie, so a repository migrates chain by chain.
 *
 * Pure data and pure functions only — no I/O here (the house rule for cores).
 * CLI: none.
 */

/** The chain folders root: one directory per feature slug (YYYY-MM-DD-<topic>). */
export const CHAINS_ROOT = "docs/chains";

/** The legacy flat layout, still read for chains not yet migrated. */
export const LEGACY_DIRS = {
  specs: "docs/specs",
  plans: "docs/plans",
  tests: "docs/tests",
  qa: "docs/qa",
};

/**
 * The artifact kinds. Field meaning:
 *   kind     — the stable identifier the code and the documentation use;
 *   owner    — the role that writes it (the write zone);
 *   producer — the skill that produces it;
 *   scope    — "chain": lives in docs/chains/<slug>/; "global": a cross-feature corpus;
 *   path     — the template relative to the chain folder (scope chain) or to the repo root;
 *   legacy   — the pre-chain flat paths, read for backward compatibility.
 *
 * Placeholders: {slug} — the chain slug (YYYY-MM-DD-<topic>), {repo} — the repository
 * name, {date} — YYYY-MM-DD, {topic} — a topic slug, {process}, {nnnn}, {slug}.
 */
export const ARTIFACTS = [
  // ---- the chain dossier: docs/chains/<slug>/ -------------------------------
  {
    kind: "business-spec",
    owner: "analyst",
    producer: "brainstorm",
    scope: "chain",
    path: "spec.md",
    legacy: ["docs/specs/{slug}.md"],
  },
  {
    kind: "system-spec",
    owner: "architect",
    producer: "system-thinking",
    scope: "chain",
    path: "system.md",
    legacy: ["docs/specs/{slug}-implementation.md"],
  },
  {
    kind: "context-doc",
    owner: "analyst",
    producer: "system-analysis",
    scope: "chain",
    path: "context.md",
    legacy: ["docs/specs/{slug}-context.md"],
  },
  {
    kind: "repo-spec",
    owner: "architect",
    producer: "decompositor",
    scope: "chain",
    path: "repos/{repo}.md",
    legacy: ["docs/specs/{slug}-{repo}.md"],
  },
  {
    kind: "plan",
    owner: "dev",
    producer: "implementation-plan",
    scope: "chain",
    path: "plans/{repo}.md",
    legacy: ["docs/plans/{slug}-{repo}.md"],
  },
  {
    kind: "quick-plan",
    owner: "dev",
    producer: "spec-implementation",
    scope: "chain",
    path: "plans/quick.md",
    legacy: ["docs/plans/{slug}-quick.md"],
  },
  {
    kind: "refactor-plan",
    owner: "dev",
    producer: "refactor",
    scope: "chain",
    path: "plans/refactor.md",
    legacy: ["docs/plans/{slug}-refactor.md"],
  },
  {
    kind: "review-report",
    owner: "qa",
    producer: "spec-review",
    scope: "chain",
    path: "reports/{repo}-review.md",
    legacy: ["docs/specs/{slug}-{repo}-review.md"],
  },
  {
    kind: "quality-report",
    owner: "qa",
    producer: "review-code",
    scope: "chain",
    path: "reports/{repo}-quality.md",
    legacy: ["docs/specs/{slug}-{repo}-quality.md"],
  },
  {
    kind: "audit-report",
    owner: "qa",
    producer: "review-code (hunt mode)",
    scope: "chain",
    path: "reports/{repo}-audit.md",
    legacy: ["docs/specs/{slug}-{repo}-audit.md"],
  },
  {
    kind: "arch-report",
    owner: "qa",
    producer: "arch-review",
    scope: "chain",
    path: "reports/{repo}-arch.md",
    legacy: ["docs/specs/{slug}-{repo}-arch.md"],
  },
  {
    kind: "gaps-report",
    owner: "qa",
    producer: "test-design",
    scope: "chain",
    path: "reports/gaps.md",
    legacy: ["docs/qa/{slug}-gaps.md"],
  },
  {
    kind: "triage-report",
    owner: "qa",
    producer: "triage",
    scope: "chain",
    path: "reports/triage.md",
    legacy: ["docs/qa/{slug}-triage.md"],
  },
  {
    kind: "retro-report",
    owner: "writer",
    producer: "retro",
    scope: "chain",
    path: "reports/retro.md",
    legacy: ["docs/specs/{slug}-retro.md"],
  },
  {
    kind: "cases",
    owner: "qa",
    producer: "test-design",
    scope: "chain",
    path: "tests/cases-{repo}.md",
    legacy: ["docs/tests/{slug}-{repo}-cases.md"],
  },

  // ---- cross-feature corpora: unchanged between the layouts ----------------
  {
    kind: "adr",
    owner: "architect",
    producer: "decision-record (technical mode)",
    scope: "global",
    path: "docs/decisions/{nnnn}-{slug}.md",
    legacy: [],
  },
  {
    kind: "trace-report",
    owner: "writer",
    producer: "docs-audit",
    scope: "global",
    path: "docs/audits/{date}-pipeline-trace.md",
    legacy: ["docs/specs/{date}-pipeline-trace.md"],
  },
  {
    kind: "delivery-report",
    owner: "writer",
    producer: "delivery-report",
    scope: "global",
    path: "docs/audits/{date}-delivery-{topic}.md",
    legacy: [],
  },
  {
    kind: "doc-sync-audit",
    owner: "writer",
    producer: "docs-audit",
    scope: "global",
    path: "docs/audits/{date}-doc-sync.md",
    legacy: [],
  },
  {
    kind: "corpus-sanity",
    owner: "writer",
    producer: "docs-audit",
    scope: "global",
    path: "docs/kb/{date}-corpus-sanity.md",
    legacy: [],
  },
  {
    kind: "process-map",
    owner: "analyst",
    producer: "system-analysis",
    scope: "global",
    path: "docs/product/processes/{date}-{process}.md",
    legacy: [],
  },
];

/** The descriptor of one kind, or null. */
export function getArtifact(kind) {
  return ARTIFACTS.find((a) => a.kind === kind) ?? null;
}

/** The directory of one chain dossier. */
export function chainDir(slug) {
  assertLabel(slug, "slug");
  return CHAINS_ROOT + "/" + slug;
}

function assertLabel(value, name) {
  if (typeof value !== "string" || !value || value.includes("/") || value.includes("\\")) {
    throw new Error("artifacts: missing or invalid {" + name + "}");
  }
}

/** Fills {name} placeholders from vars; throws a named error when one is missing. */
export function fillTemplate(template, vars = {}) {
  return String(template).replace(/\{([a-z][a-z0-9]*)\}/g, (_, name) => {
    const value = vars[name];
    if (typeof value !== "string" || !value) throw new Error("artifacts: missing {" + name + "}");
    return value;
  });
}

/** The canonical path of an artifact kind. Chain kinds resolve inside docs/chains/<slug>/. */
export function artifactPath(kind, vars = {}) {
  const spec = getArtifact(kind);
  if (!spec) throw new Error('artifacts: unknown kind "' + kind + '"');
  if (spec.scope === "chain") return chainDir(vars.slug) + "/" + fillTemplate(spec.path, vars);
  return fillTemplate(spec.path, vars);
}

/** Every variable name a template reads. */
function varsOf(template) {
  return [...String(template).matchAll(/\{([a-z][a-z0-9]*)\}/g)].map((m) => m[1]);
}

/** The regex of one template: a placeholder matches one path segment (greedy, so the
 *  later literal parts anchor the split — slug includes date dashes). */
function templateRegex(template) {
  let re = "";
  let last = 0;
  for (const m of String(template).matchAll(/\{([a-z][a-z0-9]*)\}/g)) {
    re += escapeRe(template.slice(last, m.index));
    re += "([^/]+)";
    last = m.index + m[0].length;
  }
  re += escapeRe(template.slice(last));
  return new RegExp("^" + re + "$", "i");
}

function escapeRe(s) {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function posix(relPath) {
  return String(relPath ?? "").replace(/\\/g, "/").replace(/^\.\//, "");
}

/** Compiled matchers, most specific first: kinds with a literal suffix (reports,
 *  system spec, quick/refactor plans) win over the generic repo-spec/plan templates. */
const MATCHERS = (() => {
  const out = [];
  for (const spec of ARTIFACTS) {
    const templates = [];
    if (spec.scope === "chain") templates.push({ format: "chain", template: CHAINS_ROOT + "/{slug}/" + spec.path });
    else templates.push({ format: "current", template: spec.path });
    for (const legacy of spec.legacy) templates.push({ format: "legacy", template: legacy });
    for (const t of templates) {
      // What follows the last placeholder disambiguates the flat legacy files
      // (-review.md, -quality.md, -implementation.md…): the longer the suffix, the
      // more specific the template. The business spec's bare `.md` ties with a repo
      // spec's `.md`, so it gets one rank up — a slug without a kind suffix is the
      // business spec, and only a path that names a kind suffix belongs to that kind.
      const lastPlaceholder = t.template.lastIndexOf("}");
      const suffix = lastPlaceholder === -1 ? t.template : t.template.slice(lastPlaceholder + 1);
      const rank = suffix.length * 10 + (spec.kind === "business-spec" ? 1 : 0);
      out.push({ spec, ...t, vars: varsOf(t.template), regex: templateRegex(t.template), rank });
    }
  }
  // Higher rank first; stable sort keeps registry order on ties.
  return out.sort((a, b) => b.rank - a.rank);
})();

/**
 * Classifies a repo-relative path against the registry. Returns
 * { kind, owner, producer, format: "chain" | "legacy" | "current", vars } or null.
 * Ambiguity inside the legacy flat layout is resolved in favor of the kind with the
 * longer literal part; the chain layout is unambiguous by folder.
 */
export function classifyArtifact(relPath) {
  const path = posix(relPath);
  if (!path) return null;
  for (const m of MATCHERS) {
    const hit = m.regex.exec(path);
    if (!hit) continue;
    const vars = {};
    m.vars.forEach((name, i) => (vars[name] = hit[i + 1]));
    return { kind: m.spec.kind, owner: m.spec.owner, producer: m.spec.producer, format: m.format, vars };
  }
  return null;
}

/** True when the path is a plan file under either layout (docs/plans/*.md or
 *  docs/chains/<slug>/plans/*.md). Normalizes slashes; case-insensitive like the
 *  gates' own plan-path checks. */
export function isPlanPath(relPath) {
  const path = posix(relPath);
  // A leading absolute prefix (/proj/docs/...) is accepted: hooks receive absolute
  // paths too, and the plan marker is the /docs/... segment either way.
  return (
    /(?:^|\/)docs\/plans\/[^/]+\.md$/i.test(path) ||
    new RegExp("(?:^|/)" + escapeRe(CHAINS_ROOT) + "/[^/]+/plans/[^/]+\\.md$", "i").test(path)
  );
}

/** The chain slug a path belongs to (docs/chains/<slug>/...), or null. */
export function chainSlugOf(relPath) {
  const path = posix(relPath);
  const prefix = CHAINS_ROOT + "/";
  if (!path.toLowerCase().startsWith(prefix.toLowerCase())) return null;
  const rest = path.slice(prefix.length);
  const slash = rest.indexOf("/");
  return slash > 0 ? rest.slice(0, slash) : null;
}

/** True when the path lives in the chain-folder layout. */
export function isChainPath(relPath) {
  return chainSlugOf(relPath) !== null;
}
