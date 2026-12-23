#!/usr/bin/env node
/**
 * walk.mjs — the mechanical part of the docs-audit trace pass: the broken promises
 * between the pipeline's artifacts that need no judgment to see:
 *
 *   - traceability: every `parent` resolves to an artifact whose `children`
 *     lists it back; every `children` entry and every `related` entry resolves;
 *     the frontmatter `id`
 *     appears in the file's slug; `status: draft` with children or with a plan
 *     carrying closed tasks has outgrown its status;
 *   - orphan criteria: a must criterion without a `Verify:` — the same bar
 *     probe.mjs holds per spec, here walked over the whole tree at once;
 *   - the TEST-ID registry: an ID appearing in more than one cases artifact
 *     (or twice in one) is reuse — IDs are stable, retired, never reused;
 *   - stale blocking: a plan task `- Blocked by: open question #N in <spec>`
 *     whose spec's Open-questions table no longer carries #N is work waiting
 *     on nothing; a blocked-by naming a spec the tree does not carry is a
 *     dead link;
 *   - dead citations: a plan task `- Source: [... spec §N]` citing a section
 *     the cited spec does not carry — the citation resolves to a numbered
 *     heading that exists.
 *
 * The judgment checks of the skill (findings that never closed, the untriaged
 * queue, implementation without review) stay with the agent — this script
 * quotes, it does not judge.
 *
 * Usage: node walk.mjs [docs-root]        (default: docs)
 * Exit codes: 0 — clean or nothing to check, 1 — findings, 2 — usage/IO.
 * Silence is a finding's absence, never evidence of health: an empty or
 * missing directory is reported as "nothing to check", not as "passed".
 */
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";

/** Writes to stdout as UTF-8, whatever the console encoding is. */
function out(text) {
  process.stdout.write(Buffer.from(text, "utf8"));
}

/** Writes to stderr as UTF-8. */
function note(text) {
  process.stderr.write(Buffer.from(text, "utf8"));
}

/** The criteria-section heading, bilingual: the team's working language may be
 *  either. Cyrillic branches are prefix stems, not \b-bounded words — JS \b is
 *  ASCII-only and never fires around Cyrillic letters. */
const CRITERIA_HEADING_RE =
  /^#{1,6}\s*(?:\d+[.\s]*)?\s*(?:acceptance criteria\b|критери[а-яё]*\s+при[ёе]мк|при[ёе]мочн[а-яё]*\s+критери[а-яё]*)/i;

/** The open-questions heading, bilingual for the same reason. */
const OPEN_QUESTIONS_HEADING_RE =
  /^#{1,6}\s*(?:\d+[.\s]*)?\s*(?:open questions\b|открыт[а-яё]*\s+вопрос|нереш[её]н)/i;

const TEST_ID_RE = /\bTEST-[A-Z0-9]+(?:-[A-Z0-9]+)*-\d{3,}\b/g;
const BLOCKED_BY_RE = /^(\s*-\s*Blocked by:\s*open question #(\d+) in (.+?)\s*)$/;
const PLAN_SOURCE_RE = /^-\s*Source:\s*\[(?:repo|system|business) spec §(\d+)\]/i;
const SECTION_HEADING_RE = /^#{2,4}\s+(\d+)\.\s/;

/** The Contracts section heading, bilingual — the same bar as the criteria
 *  heading: prefix stems, not \b. A qualifier before the word is tolerated
 *  ("Repo-side contracts"); sections live at ## or deeper (an H1 ending in
 *  "contracts" is a title, not the section). Cyrillic branches stay prefix
 *  stems (ASCII \b). */
const CONTRACTS_HEADING_RE =
  /^#{2,6}\s*(?:\d+[.\s]*)?\s*(?:.*\s)?(?:contracts\b|контракт[а-яё]*)/i;

/** The §N numbers a plan's task Source lines cite. */
export function citedSections(planText) {
  const nos = [];
  for (const line of String(planText ?? "").split(/\r?\n/)) {
    const m = PLAN_SOURCE_RE.exec(line);
    if (m) nos.push(Number(m[1]));
  }
  return nos;
}

/** The contract names a spec's Contracts section declares: the heads of the
 *  top-level `- ` bullets, cut at the first colon, emphasis stripped — in the
 *  file's own case (the comparison lowercases, the report quotes). [] when
 *  the section is absent or empty. */
export function contractNames(text) {
  const section = sectionLines(String(text ?? "").split(/\r?\n/), CONTRACTS_HEADING_RE);
  if (section === null) return [];
  const names = [];
  for (const line of section) {
    const m = /^- (.+)$/.exec(line);
    if (!m) continue;
    const head = m[1];
    const cut = head.search(/[:：]/);
    const name = (cut === -1 ? head : head.slice(0, cut)).replace(/[*`_]/g, "").trim();
    if (name) names.push(name);
  }
  return names;
}

/** The numbered section headings a spec actually carries. */
export function specSectionNumbers(text) {
  const nos = new Set();
  for (const line of String(text ?? "").split(/\r?\n/)) {
    const m = SECTION_HEADING_RE.exec(line);
    if (m) nos.add(Number(m[1]));
  }
  return nos;
}

/** The keys that take list values — an inline `[a, b]` flow or an indented
 *  YAML block of `- ` items. Every other recognized key is scalar-only. */
const LIST_KEYS = new Set(["children", "depends-on", "related"]);

/** Minimal frontmatter: the traceability fields, inline flow lists
 *  (`children: [a, b]`, `depends-on: []`, `related: []`) and YAML block lists (indented
 *  `- ` items) under the list keys, scalar `key: value` for everything else
 *  (`depends-on: <id>#<section>` — the canonical decompositor scalar form —
 *  stays a string). Block-list items attribute to the key they actually
 *  follow: every recognized key line resets the active key, so an empty
 *  `children: []` stub never swallows the items of a later `depends-on:`.
 *  An empty list value sets `[]` (the consumers here read only
 *  `id`/`parent`/`children`/`related`/`status` and treat `[]` and absent alike;
 *  `depends-on` and `related` themselves are carried verbatim for downstream
 *  readers); an
 *  empty non-list key stays absent. A flow `[a, b]` completes its key —
 *  indented items after it belong to no list. */
export function parseFrontmatter(text) {
  const lines = String(text ?? "").split(/\r?\n/);
  if (lines[0] !== "---") return {};
  const out = {};
  const lists = {}; // key → collected items, when the key's block is open
  let listKey = null; // the key whose `- ` items are being collected
  for (let i = 1; i < lines.length && lines[i] !== "---"; i++) {
    const item = /^\s+-\s+(\S.*)$/.exec(lines[i]);
    if (item && listKey !== null) {
      lists[listKey].push(item[1].trim());
      continue;
    }
    const flow = /^([a-z-]+):\s*\[(.*)\]\s*$/.exec(lines[i]);
    if (flow && LIST_KEYS.has(flow[1])) {
      lists[flow[1]] = flow[2].split(",").map((s) => s.trim()).filter(Boolean);
      listKey = null;
      continue;
    }
    const kv = /^([a-z-]+):\s*(.*)$/.exec(lines[i]);
    if (!kv) continue;
    const key = kv[1];
    const value = kv[2].trim();
    listKey = LIST_KEYS.has(key) && value === "" ? key : null;
    if (listKey !== null) lists[listKey] = [];
    if (value !== "" && !LIST_KEYS.has(key)) out[key] = value;
    if (value !== "" && (key === "depends-on" || key === "related")) out[key] = value; // the scalar form
  }
  Object.assign(out, lists);
  return out;
}

/** The section body under the first heading matching `re`, as lines. */
const sectionLines = (lines, re) => {
  const start = lines.findIndex((l) => re.test(l));
  if (start === -1) return null;
  const end = lines.findIndex((l, i) => i > start && /^#{1,6}\s+/.test(l));
  return lines.slice(start + 1, end === -1 ? lines.length : end);
};

/** The numbers of a spec's open questions: the `| N | …` rows of the
 *  Open-questions table. `null` — no such section in this artifact. */
export function openQuestionNumbers(text) {
  const section = sectionLines(String(text ?? "").split(/\r?\n/), OPEN_QUESTIONS_HEADING_RE);
  if (section === null) return null;
  const numbers = [];
  for (const line of section) {
    if (!line.trimStart().startsWith("|")) continue;
    const first = line.split("|")[1]?.trim();
    if (/^\d+$/.test(first ?? "")) numbers.push(Number(first));
  }
  return numbers;
}

/** The must marker and the Verify label, bilingual: paren-anchored Cyrillic stems
 *  (no \b — ASCII-only; the anchoring keeps (необязательно) from reading as must),
 *  and the Verify stem matches through a leading non-letter — «перепроверка:»
 *  does not count. */
const MUST_RE = /\(\s*(?:must|обязательн[а-яё]*)\s*\)/i;
const VERIFY_RE = /(?:^|[^\p{L}])(?:verify|провер[а-яё]*)\s*:/iu;

/** Every must criterion of `text` without a `Verify:` — { file, no } rows. */
export function mustsWithoutVerify(text) {
  const section = sectionLines(String(text ?? "").split(/\r?\n/), CRITERIA_HEADING_RE);
  if (section === null) return [];
  const out = [];
  let no = null;
  let body = "";
  // A numbered line starts a criterion, the following non-empty lines continue it —
  // a wrapped criterion keeps its (must) marker and Verify tail on the wrap.
  const flush = () => {
    if (no !== null && MUST_RE.test(body) && !VERIFY_RE.test(body)) out.push(no);
  };
  section.forEach((raw, idx) => {
    const m = /^\s*(\d+)\.\s+(.*)$/.exec(raw);
    if (m) {
      flush();
      no = Number(m[1]) || idx + 1;
      body = m[2];
    } else if (no !== null && raw.trim() !== "") {
      body += ` ${raw.trim()}`;
    }
  });
  flush();
  return out;
}

const base = (name) => name.split(/[\\/]/).pop().replace(/\.md$/, "");

/** The slug context of an artifact for the id-in-slug check. Legacy flat files use
 *  their basename; chain-folder artifacts carry an explicit slug (the chain slug,
 *  plus the kind/repo suffix the id convention shares with the legacy layout). */
const slugOf = (f) => f.slug ?? base(f.name);

/** True for the system spec under either layout: the legacy "-implementation" name
 *  or the chain's system.md kind tag. */
const isSystemSpec = (f) => f.kind === "system-spec" || /-implementation/.test(base(f.name));

/**
 * The walk over the artifact tree. Pure — reads nothing; the CLI owns the files.
 * @param {{specs: {name: string, text: string}[], plans: {name: string, text: string}[], tests: {name: string, text: string}[]}} docs
 * @returns {{findings: {location: string, check: string, finding: string}[], artifacts: number}}
 */
export function auditArtifacts(docs) {
  const findings = [];
  const say = (location, check, finding) => findings.push({ location, check, finding });

  const chain = [...docs.specs, ...docs.plans]
    .map((f) => ({ ...f, fm: parseFrontmatter(f.text) }))
    .filter((f) => f.fm.id);
  const byId = new Map(chain.map((f) => [f.fm.id, f]));
  const bySlug = new Map(chain.map((f) => [slugOf(f), f]));
  const relatedEntries = (v) =>
    Array.isArray(v) ? v : typeof v === "string" && v.trim() ? [v.trim()] : [];

  for (const file of chain) {
    const { id, parent, children, related, status } = file.fm;
    if (!slugOf(file).includes(id)) {
      say(file.name, "traceability", `frontmatter id "${id}" is absent from the file's slug — id and file name disagree`);
    }
    if (parent) {
      const upstream = byId.get(parent);
      if (!upstream) {
        say(file.name, "traceability", `parent "${parent}" resolves to no artifact in the tree`);
      } else if (!(upstream.fm.children ?? []).includes(id)) {
        say(upstream.name, "traceability", `children does not list "${id}" — a one-way link (${file.name} points up, nothing points back)`);
      }
    }
    for (const child of children ?? []) {
      if (!byId.has(child)) say(file.name, "traceability", `children entry "${child}" resolves to no artifact — a dead link`);
    }
    for (const entry of relatedEntries(related)) {
      const target = String(entry).split("#")[0].trim();
      if (target && !byId.has(target) && !bySlug.has(target)) {
        say(file.name, "traceability", `related entry "${entry}" resolves to no artifact — a dead link`);
      }
    }
    if (status === "draft") {
      if ((children ?? []).length > 0) {
        say(file.name, "status honesty", `status draft with ${children.length} child artifact(s) — the artifact outgrew its status`);
      }
      const done = docs.plans.find((p) => slugOf(p).includes(id) && /^-\s*Done:/m.test(p.text));
      if (done) {
        say(file.name, "status honesty", `status draft while ${done.name} carries closed tasks — the artifact outgrew its status`);
      }
    }
  }

  for (const spec of docs.specs) {
    for (const no of mustsWithoutVerify(spec.text)) {
      say(spec.name, "orphan criteria", `criterion ${no} (must) has no Verify — it can never produce an evidence-backed verdict`);
    }
  }

  // Contract divergence: a repo spec declaring a contract the system spec
  // (its parent) does not carry is a contract renegotiated below the level
  // that owns contracts — decompositor's own rule, made mechanical.
  for (const file of chain) {
    const upstream = file.fm.parent ? byId.get(file.fm.parent) : null;
    if (!upstream || !isSystemSpec(upstream)) continue;
    const systemNames = new Set(contractNames(upstream.text).map((n) => n.toLowerCase()));
    if (!systemNames.size) continue;
    for (const name of contractNames(file.text)) {
      if (!systemNames.has(name.toLowerCase())) {
        say(file.name, "contract divergence", `repo-side contract "${name}" has no counterpart in the system spec ${upstream.name} — a contract renegotiated below the level that owns contracts`);
      }
    }
  }

  const registry = new Map();
  for (const file of docs.tests) {
    const ids = String(file.text).match(TEST_ID_RE) ?? [];
    for (const id of ids) {
      if (registry.has(id) && registry.get(id) !== file.name) {
        say(file.name, "test-id registry", `TEST-ID ${id} also appears in ${registry.get(id)} — IDs are stable, retired, never reused`);
      } else if (registry.has(id)) {
        say(file.name, "test-id registry", `TEST-ID ${id} appears twice in this artifact — one of the two is drift`);
      } else {
        registry.set(id, file.name);
      }
    }
  }

  for (const plan of docs.plans) {
    // Dead citations: a task Source naming `§N` of the plan's parent spec — the
    // citation resolves to a numbered heading that exists; a section mention
    // co-occurring with the task is not a citation.
    const chainEntry = chain.find((c) => c.name === plan.name && c.fm.id);
    const parent = chainEntry?.fm?.parent ? byId.get(chainEntry.fm.parent) : null;
    const cited = citedSections(plan.text);
    if (parent && cited.length) {
      const nos = specSectionNumbers(parent.text);
      for (const no of cited) {
        if (!nos.has(no)) {
          say(plan.name, "dead citation", `a task cites §${no}, which the parent spec ${parent.name} does not carry — the citation resolves to a numbered heading that exists`);
        }
      }
    }
    for (const line of String(plan.text).split(/\r?\n/)) {
      const m = BLOCKED_BY_RE.exec(line);
      if (!m) continue;
      const [no, ref] = [Number(m[2]), m[3]];
      const refSlug = ref.replace(/\.md$/, "");
      const refBase = base(ref);
      const spec = docs.specs.find((s) => {
        if ([base(s.name), s.name].includes(refSlug)) return true;
        if (base(s.name) === refBase) return true;
        if (!s.slug) return false;
        return s.slug === refSlug || s.slug === refBase || s.slug + ".md" === ref || base(s.slug) === refBase;
      });
      if (!spec) {
        say(plan.name, "stale blocking", `"${line.trim()}" names a spec the tree does not carry — a dead link`);
        continue;
      }
      const open = openQuestionNumbers(spec.text);
      if (open !== null && !open.includes(no)) {
        say(plan.name, "stale blocking", `blocked on open question #${no} in ${spec.name}, but its table no longer carries #${no} — work waiting on nothing`);
      }
    }
  }

  return { findings, artifacts: docs.specs.length + docs.plans.length + docs.tests.length };
}

/** Every *.md under `dir`, recursively, as relative names; [] when absent. */
function collect(dir) {
  try {
    if (!statSync(dir).isDirectory()) return [];
  } catch {
    return [];
  }
  const out = [];
  const walk = (d) => {
    for (const entry of readdirSync(d)) {
      const full = join(d, entry);
      if (statSync(full).isDirectory()) walk(full);
      else if (entry.endsWith(".md")) out.push(full);
    }
  };
  walk(dir);
  return out;
}

function main(argv) {
  const root = argv[0] ?? "docs";
  const load = (sub) => collect(join(root, sub))
    .map((path) => ({ name: path.split(/[\\/]/).slice(-2).join("/"), text: readFileSync(path, "utf8") }));
  // The chain-folder layout — docs/chains/<slug>/{spec.md, system.md, repos/,
  // plans/, tests/} — is folded into the same three lists as the legacy flat dirs.
  // Chain artifacts carry a slug so ids keep matching their names as before.
  const loadChains = () => {
    const out = { specs: [], plans: [], tests: [] };
    const chainsDir = join(root, "chains");
    let folders = [];
    try {
      folders = readdirSync(chainsDir, { withFileTypes: true })
        .filter((e) => e.isDirectory())
        .map((e) => e.name)
        .sort();
    } catch {
      return out;
    }
    const mdFiles = (dir) => {
      try {
        return readdirSync(dir)
          .filter((f) => f.toLowerCase().endsWith(".md") && f.toLowerCase() !== "readme.md")
          .sort();
      } catch {
        return [];
      }
    };
    const relName = (path) => relative(root, path).replace(/\\/g, "/");
    for (const folder of folders) {
      const dir = join(chainsDir, folder);
      const add = (list, path, extra = {}) => {
        try {
          if (!statSync(path).isFile()) return;
        } catch {
          return;
        }
        out[list].push({ name: relName(path), text: readFileSync(path, "utf8"), ...extra });
      };
      const specPath = join(dir, "spec.md");
      if (existsSync(specPath)) add("specs", specPath, { slug: folder, kind: "business-spec" });
      const systemPath = join(dir, "system.md");
      if (existsSync(systemPath)) add("specs", systemPath, { slug: folder + "-implementation", kind: "system-spec" });
      for (const f of mdFiles(join(dir, "repos"))) {
        add("specs", join(dir, "repos", f), { slug: folder + "-" + f.replace(/\.md$/i, ""), kind: "repo-spec" });
      }
      for (const f of mdFiles(join(dir, "plans"))) {
        add("plans", join(dir, "plans", f), { slug: folder + "-" + f.replace(/\.md$/i, ""), kind: "plan" });
      }
      for (const f of mdFiles(join(dir, "tests"))) add("tests", join(dir, "tests", f));
    }
    return out;
  };
  let docs;
  try {
    const legacy = { specs: load("specs"), plans: load("plans"), tests: load("tests") };
    const chains = loadChains();
    docs = {
      specs: [...legacy.specs, ...chains.specs],
      plans: [...legacy.plans, ...chains.plans],
      tests: [...legacy.tests, ...chains.tests],
    };
  } catch (error) {
    note(`walk: cannot read under ${root}: ${error && error.message ? error.message : error}\n`);
    process.exit(2);
  }

  if (docs.specs.length + docs.plans.length + docs.tests.length === 0) {
    out(`walk: no specs, plans, or cases artifacts under ${root} — nothing to check\n`);
    process.exit(0);
  }
  for (const [label, files] of [["specs", docs.specs], ["plans", docs.plans], ["cases artifacts", docs.tests]]) {
    if (!files.length) out(`walk: no ${label} under ${root} — nothing to check there\n`);
  }

  const { findings, artifacts } = auditArtifacts(docs);
  out(`walk: ${artifacts} artifact(s) under ${root}\n`);
  for (const f of findings) out(`  ${f.location} | ${f.check}: ${f.finding}\n`);
  out(`Done: ${findings.length} finding(s)\n`);
  process.exit(findings.length ? 1 : 0);
}

// When imported by the tests, only the pure functions run; as a CLI, main() runs.
const isCli = process.argv[1] && process.argv[1].endsWith("walk.mjs");
if (isCli) main(process.argv.slice(2));
