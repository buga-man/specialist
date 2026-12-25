/**
 * Tests for compliance.mjs — the strict frontmatter parser, the skill validator and
 * the catalog builder. The full-repo audit itself runs via `npm run compliance`.
 * Run: node --test scripts/compliance.test.mjs
 */
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  buildCatalog,
  mirrorFindings,
  mirrorText,
  REAL_MIRRORS,
  dirtyWatchedFiles,
  documentedTablesFindings,
  changelogFindings,
  bootstrapProposalFindings,
  validatorPresenceFindings,
  extractCliCitations,
  extractConstStatement,
  extractReferenceCitations,
  marketplaceFindings,
  parseCount,
  parseEnglishCount,
  roleCliFindings,
  roleReferenceFindings,
  freshContextFindings,
  parseFrontmatterStrict,
  retiredNameFindings,
  RETIRED_SKILL_NAMES,
  validateRouter,
  vagueContractFindings,
  validateSkill,
  wipGuardFindings,
  BANNED_TOKENS,
  corpusLanguageFindings,
  corpusSkillNameFindings,
  corpusReferenceTargetFindings,
  descriptionHygieneFindings,
  donorSkeletonFindings,
  reportCoreFindings,
  reportCoreStructureFindings,
  roleTreeFindings,
  REPORT_CORE_MARKER,
  REPORT_CORE_MICRO_REPORTERS,
  REPORT_CORE_SKILLS,
  WIP_WATCH_PATHS,
} from "./compliance.mjs";
import { knownSkills } from "./roles.mjs";

const fm = (body) => `---\n${body}\n---\n\n# Title\n`;

const repoRoot = fileURLToPath(new URL("..", import.meta.url));

/** Every reference basename that exists in this checkout's skills/ — reference-target
 *  fixtures track the real corpus instead of hardcoding filenames that drift. */
const corpusReferenceBasenames = () => {
  const out = [];
  const root = join(repoRoot, "skills");
  for (const dir of readdirSync(root, { withFileTypes: true })) {
    if (!dir.isDirectory()) continue;
    const refs = join(root, dir.name, "references");
    if (!existsSync(refs)) continue;
    for (const f of readdirSync(refs)) if (f.endsWith(".md")) out.push(f);
  }
  return out;
};

test("strict frontmatter: plain and quoted scalars parse, quoting is stripped", () => {
  const ok = parseFrontmatterStrict(fm('name: alpha\ndescription: "Do things: fast"\n'));
  assert.deepEqual(ok.errors, []);
  assert.equal(ok.data.name, "alpha");
  assert.equal(ok.data.description, "Do things: fast");
});

test("strict frontmatter: a colon-space inside a plain scalar is the rejected bug class", () => {
  const bad = parseFrontmatterStrict(fm("description: Use it: everywhere\n"));
  assert.equal(bad.data.description, "Use it: everywhere"); // the data is still extracted
  assert.equal(bad.errors.length, 1);
  assert.match(bad.errors[0], /": "/);
  assert.match(bad.errors[0], /quote the value or rephrase/);
});

test("strict frontmatter: a URL with a bare colon is fine — only colon-space is a mapping", () => {
  const ok = parseFrontmatterStrict(fm("description: See https://example.com for more\n"));
  assert.deepEqual(ok.errors, []);
});

test("strict frontmatter: an unquoted ' #' is flagged — a strict parser reads it as a comment", () => {
  const bad = parseFrontmatterStrict(fm("description: first # second\n"));
  assert.equal(bad.errors.length, 1);
  assert.match(bad.errors[0], /comment/);
  // The lenient extraction keeps the whole line — the error is what carries the signal.
  assert.equal(bad.data.description, "first # second");
});

test("strict frontmatter: duplicate keys, tabs and non-pair lines are named", () => {
  const bad = parseFrontmatterStrict(fm("name: a\nname: b\ndescription: x\n\twrong: y\njust text\n"));
  assert.equal(bad.errors.length, 3);
  assert.match(bad.errors[0], /duplicate/);
  assert.match(bad.errors[1], /tab/);
  assert.match(bad.errors[2], /not a "key: value" pair/);
});

test("strict frontmatter: escapes unescape to what a real YAML parser reads", () => {
  // The kb-index bug class: \" inside a double-quoted scalar used to land in the
  // generated catalog as a literal backslash-quote instead of what hosts autoload.
  const dq = parseFrontmatterStrict(fm('description: "say \\"hi\\" and C:\\\\temp"\n'));
  assert.deepEqual(dq.errors, []);
  assert.equal(dq.data.description, 'say "hi" and C:\\temp');
  const sq = parseFrontmatterStrict(fm("description: 'it''s fine'\n"));
  assert.deepEqual(sq.errors, []);
  assert.equal(sq.data.description, "it's fine");
});

test("strict frontmatter: a comment-only line is allowed, unclosed block is an error", () => {
  const ok = parseFrontmatterStrict(fm("# a comment\nname: a\ndescription: b\n"));
  assert.deepEqual(ok.errors, []);
  const unclosed = parseFrontmatterStrict("name: a\n");
  assert.equal(unclosed.errors.length, 1);
  assert.match(unclosed.errors[0], /---/);
});

const GOOD = (name, description) =>
  fm(`name: ${name}\ndescription: ${JSON.stringify(description)}\n`);

test("validateSkill: a clean skill passes", () => {
  assert.deepEqual(validateSkill("alpha", GOOD("alpha", "Do the thing.")), []);
});

test("validateSkill: name and description limits from the template are enforced", () => {
  const findings = validateSkill("beta", GOOD("alpha", "x"));
  assert.ok(findings.some((f) => f.includes('name "alpha" != directory name')));
  const long = validateSkill("beta", GOOD("beta", "x".repeat(301)));
  assert.ok(long.some((f) => f.includes("301 chars")));
  assert.ok(long.some((f) => f.includes("limit is 300")));
});

test("validateSkill: portability — host variables, absolute paths, template leftovers", () => {
  const body = fm("name: beta\ndescription: x\n") +
    'Run node "${CLAUDE_PLUGIN_ROOT}/x.mjs"\nsee C:\\tools and /Users/ivan and /home/ivan\n';
  const findings = validateSkill("beta", body);
  assert.ok(findings.some((f) => f.includes("host variables")));
  assert.ok(findings.some((f) => f.includes("Windows absolute path")));
  assert.ok(findings.some((f) => f.includes("/Users/")));
  assert.ok(findings.some((f) => f.includes("/home/")));
  const leftover = validateSkill("beta", GOOD("beta", "x") + "<!-- Checklist for adding a new skill -->\n");
  assert.ok(leftover.some((f) => f.includes("checklist")));
});

test("validateSkill: invisible Unicode — BOM, zero-width, bidi — named with its codepoint", () => {
  // \uFEFF at byte 0 (the BOM), a bidi isolate inside the quoted description, a
  // zero-width space mid-body — frontmatter and body are both in scope.
  const text = "\uFEFF" + fm('name: beta\ndescription: "\u2066looks fine\u2069"\n') + "body\u200Bhere\n";
  const findings = validateSkill("beta", text);
  assert.ok(findings.some((f) => f.startsWith("beta:") && f.includes("U+FEFF")));
  assert.ok(findings.some((f) => f.includes("U+2066")));
  assert.ok(findings.some((f) => f.includes("U+200B")));
  assert.ok(findings.some((f) => f.includes("byte-order mark")));
});

test("validateSkill: visible non-ASCII — em dashes, Cyrillic, CJK — is not flagged", () => {
  // The homoglyph zone stays out of the scan on purpose; so does everything visible.
  assert.deepEqual(validateSkill("beta", GOOD("beta", "Проверка — です — visible")), []);
});

test("validateSkill: a frontmatter parse error surfaces with the skill's name", () => {
  const findings = validateSkill("beta", fm("description: bad: here\n"));
  assert.ok(findings.some((f) => f.startsWith("beta:") && f.includes('": "')));
});

test("buildCatalog: alphabetical rows, role column, links, pipes escaped", () => {
  const md = buildCatalog([
    { name: "zeta", description: "Last | one", role: "qa" },
    { name: "alpha", description: "First one" },
  ]);
  const rows = md.split("\n").filter((l) => l.startsWith("| ["));
  assert.equal(rows.length, 2);
  assert.match(rows[0], /\[alpha\]\(\.\.\/skills\/alpha\/SKILL\.md\) \| — \| First one/);
  assert.match(rows[1], /\[zeta\]\(\.\.\/skills\/zeta\/SKILL\.md\) \| qa \| Last \\[|] one/);
  assert.match(md, /\| Skill \| Role \| Description \(the autoload trigger\) \|/);
});

test("validateRouter: a backticked reference to a non-skill is a lie the router cannot tell", () => {
  const findings = validateRouter(
    "Use `spec-implementation` and `phantom-skill`.",
    ["spec-implementation"],
  );
  assert.equal(findings.length, 1);
  assert.match(findings[0], /phantom-skill/);
  assert.match(findings[0], /router that lies/);
});

test("validateRouter: plugin names, host terms and non-kebab tokens are skipped by shape", () => {
  const text =
    "Install `specialist-qa` or the full `specialist`; see `.spec-gate` and `feat/topic`.";
  assert.deepEqual(validateRouter(text, []), []);
});

test("validateRouter: role entries are not required", () => {
  assert.deepEqual(validateRouter("Use `spec-implementation`.", ["spec-implementation"]), []);
});

test("freshContextFindings: a `scouts` dispatch without fresh is flagged — with fresh, a plain pin mention, or no scouts, it passes", () => {
  assert.equal(freshContextFindings("alpha", "dispatch the `scouts` skill when the surface is large").length, 1);
  assert.deepEqual(freshContextFindings("alpha", "dispatch the `scouts` skill — every scout a fresh context"), []);
  // "the scouts pin" names the .spec-gate key, not a dispatch — no rule required.
  assert.deepEqual(freshContextFindings("alpha", "the scouts pin answers the question standing"), []);
  assert.deepEqual(freshContextFindings("alpha", "no subagents in this skill"), []);
});

test("extractConstStatement: single-line and array statements normalize whitespace away", () => {
  const src = [
    "const BAND = 5;",
    "const LIST = [",
    '  "a",',
    '  "b c",',
    "];",
    "const OTHER = 9;",
  ].join("\n");
  assert.equal(extractConstStatement(src, "BAND"), "constBAND=5;");
  assert.equal(extractConstStatement(src, "LIST"), 'constLIST=["a","bc",];');
  assert.equal(extractConstStatement(src, "OTHER"), "constOTHER=9;");
  assert.equal(extractConstStatement(src, "MISSING"), null);
});

test("extractConstStatement: an unterminated array is absent, not half a contract", () => {
  assert.equal(extractConstStatement("const LIST = [\n  \"a\",\n", "LIST"), null);
});

test("vagueContractFindings: agreeing scripts pass, any half of the contract drifting is named", () => {
  const a = "const VAGUE = [\n  \"fast\",\n];\nconst VAGUE_RE = new RegExp(`x`);\nconst MUST_BAND_LOW = 5;\nconst MUST_BAND_HIGH = 20;";
  const b = "const VAGUE = [ \"fast\", ];\nconst VAGUE_RE = new RegExp(`x`);\nconst MUST_BAND_LOW = 5;\nconst MUST_BAND_HIGH = 20;";
  assert.deepEqual(vagueContractFindings("a.mjs", a, "b.mjs", b), []);
  const drifted = vagueContractFindings("a.mjs", a, "b.mjs", b.replace("5;", "6;"));
  assert.equal(drifted.length, 1);
  assert.match(drifted[0], /MUST_BAND_LOW/);
  assert.match(drifted[0], /drifted/);
  const missing = vagueContractFindings("a.mjs", a, "b.mjs", "const VAGUE = [ \"fast\", ];");
  assert.equal(missing.length, 3); // VAGUE_RE and both band constants are absent from b
  assert.match(missing[0], /not found/);
});

test("the vague-word contract holds in the real repo pair", () => {
  const repoRoot = fileURLToPath(new URL("..", import.meta.url));
  const read = (rel) => readFileSync(join(repoRoot, rel), "utf8");
  assert.deepEqual(
    vagueContractFindings(
      "skills/brainstorm/scripts/check-criteria.mjs",
      read("skills/brainstorm/scripts/check-criteria.mjs"),
      "skills/test-design/scripts/probe.mjs",
      read("skills/test-design/scripts/probe.mjs"),
    ),
    [],
  );
});

test("mirrorText: the generated header names the owner and the owner's text follows verbatim", () => {
  const entry = { mirrorRel: "m/mirror.md", sourceRel: "s/source.md", label: "test" };
  const generated = mirrorText(entry, "line A\r\nline B\n");
  assert.match(generated, /^# test — m mirror\n/);
  assert.match(generated, /Generated mirror of s's `references\/source\.md`/);
  assert.ok(generated.endsWith("---\n\nline A\nline B\n"));
});

test("mirrorFindings: a generated mirror passes; missing and drifted mirrors are named", () => {
  const mirrors = [{ mirrorRel: "m/mirror.md", sourceRel: "s/source.md", label: "test" }];
  const original = "line A\nline B\n";
  const consistent = mirrorText(mirrors[0], original);
  assert.deepEqual(mirrorFindings(mirrors, (rel) => (rel === "m/mirror.md" ? consistent : original)), []);
  const drifted = mirrorFindings(mirrors, (rel) => (rel === "m/mirror.md" ? consistent.replace("line B", "line C") : original));
  assert.equal(drifted.length, 1);
  assert.match(drifted[0], /is stale.*node scripts\/compliance\.mjs --fix/);
  const missing = mirrorFindings(mirrors, () => {
    throw new Error("no file");
  });
  assert.equal(missing.length, 1);
  assert.match(missing[0], /the test mirror is missing/);
});

test("mirrorFindings: the real mirrors hold — the EARS mirror", () => {
  // The same list the main run reads — a pair is listed once (REAL_MIRRORS).
  assert.deepEqual(mirrorFindings(REAL_MIRRORS), []);
});

test("reportCoreFindings: a Report-class skill without the marker is named; the marker passes; non-report skills are free", () => {
  const files = (skillText, extra = []) => [
    { rel: "skills/spec-review/SKILL.md", text: skillText, skill: true },
    { rel: "skills/brainstorm/SKILL.md", text: "no marker needed", skill: true },
    { rel: "skills/spec-review/references/x.md", text: REPORT_CORE_MARKER, skill: false },
    ...extra,
  ];
  const missing = reportCoreFindings(files("# Test Review Report\n\nno core here\n"));
  assert.equal(missing.length, 1);
  assert.match(missing[0], /skills\/spec-review\/SKILL\.md: no report-core marker/);
  assert.deepEqual(
    reportCoreFindings(files(`## Verdict\n\n${REPORT_CORE_MARKER}\n`)),
    [],
  );
  // A reference file carrying the marker does not satisfy the SKILL.md pin (skill=false is skipped).
  assert.equal(reportCoreFindings(files("body", [])).length, 1);
});

test("reportCoreFindings: every registered Report-class skill pins the marker in the real tree", () => {
  const files = REPORT_CORE_SKILLS.map((name) => ({
    rel: `skills/${name}/SKILL.md`,
    text: readFileSync(join("skills", name, "SKILL.md"), "utf8"),
    skill: true,
  }));
  assert.deepEqual(reportCoreFindings(files), []);
});

test("reportCoreStructureFindings: ordered headers and slot bullets pass; missing and out-of-order cores are named; micro-reporters are exempt", () => {
  const full = [
    "- **Summary** — bluf\n- **Findings** — rows\n- **Verdict** — scale words\n- **Next actions** — routes\n",
    "## Summary\n\n## Findings\n\n## Verdict: ready / needs work\n\n## Next actions\n",
  ].map((text) => ({ skill: "qa-x", text }));
  for (const surface of full) assert.deepEqual(reportCoreStructureFindings([surface]), []);

  const missing = reportCoreStructureFindings([
    { skill: "qa-x", text: "## Summary\n\n## Findings\n\nno verdict section\n" },
  ]);
  assert.equal(missing.length, 1);
  assert.match(missing[0], /qa-x: the report surface never prescribes the core sections? Verdict, Next actions/);

  const unordered = reportCoreStructureFindings([
    { skill: "qa-x", text: "## Findings\n\n## Summary\n\n## Verdict\n\n## Next actions\n" },
  ]);
  assert.equal(unordered.length, 1);
  assert.match(unordered[0], /out of order/);

  // A prose mention is not a prescription — no header, no slot bullet.
  const prose = reportCoreStructureFindings([
    { skill: "qa-x", text: "the Verdict section names its scale\nand Findings come first\n## Next actions\n" },
  ]);
  assert.equal(prose.length, 1);

  for (const name of REPORT_CORE_MICRO_REPORTERS) {
    assert.deepEqual(reportCoreStructureFindings([{ skill: name, text: "two-line collapse only\n" }]), []);
  }

  // The marker line prescribes the ordered core in one line and cites the owner
  // for the template — no own contract file or header template is required.
  const marked = reportCoreStructureFindings([
    { skill: "qa-x", text: "Report core: Summary / Findings / Verdict / Next actions. See `sh-contracts`'s `references/report-contract.md`.\n" },
  ]);
  assert.deepEqual(marked, []);

  // The marker excuses an absent template, not a drifted one: four headers that
  // are present but out of order are still a finding.
  const markedUnordered = reportCoreStructureFindings([
    {
      skill: "qa-x",
      text: "Report core: Summary / Findings / Verdict / Next actions.\n\n## Findings\n\n## Summary\n\n## Verdict\n\n## Next actions\n",
    },
  ]);
  assert.equal(markedUnordered.length, 1);
  assert.match(markedUnordered[0], /out of order/);
});

test("reportCoreStructureFindings: every registered Report-class skill prescribes the ordered core on its real surface", () => {
  const surfaces = REPORT_CORE_SKILLS.map((name) => {
    let text = readFileSync(join("skills", name, "SKILL.md"), "utf8");
    const refs = join("skills", name, "references");
    if (existsSync(refs)) {
      for (const f of readdirSync(refs).sort()) {
        if (f.endsWith(".md")) text += "\n" + readFileSync(join(refs, f), "utf8");
      }
    }
    return { skill: name, text };
  });
  assert.deepEqual(reportCoreStructureFindings(surfaces), []);
});

test("wip guard: only a fix over a dirty skills/ is refused; --force and clean trees pass", () => {
  const dirty = [" M skills/alpha/SKILL.md", "?? skills/beta/"];
  assert.deepEqual(wipGuardFindings(false, false, dirty), []);
  assert.deepEqual(wipGuardFindings(true, false, []), []);
  assert.deepEqual(wipGuardFindings(true, false, null), []);
  assert.deepEqual(wipGuardFindings(true, true, dirty), []);
  const refused = wipGuardFindings(true, false, dirty);
  assert.equal(refused.length, 4);
  assert.match(refused[0], /2 uncommitted change/);
  assert.match(refused.at(-1), /--force/);
});

test("wip guard: dirtyWatchedFiles sees this checkout's watched paths without throwing", () => {
  const lines = dirtyWatchedFiles();
  assert.ok(lines === null || Array.isArray(lines));
});

test("corpus language: clean English SKILL.md and reference pass", () => {
  const findings = corpusLanguageFindings([
    { rel: "skills/alpha/SKILL.md", text: "# Alpha\n\nDo the thing, then verify.\n", skill: true },
    { rel: "skills/alpha/references/detail.md", text: "Details in English.\n", skill: false },
  ]);
  assert.deepEqual(findings, []);
});

test("corpus language: Cyrillic in a SKILL.md is flagged with the line, in a reference it is the marker-vocabulary ruling", () => {
  const findings = corpusLanguageFindings([
    { rel: "skills/beta/SKILL.md", text: "# Beta\n\nПроверка: the run\n", skill: true },
    { rel: "skills/gamma/references/markers.md", text: "must is `(must)`/`(обязательно)`\n", skill: false },
  ]);
  assert.equal(findings.length, 1);
  assert.match(findings[0], /skills\/beta\/SKILL\.md:3: Cyrillic text/);
});

test("corpus language: every banned token is flagged in both SKILL.md and references", () => {
  for (const token of BANNED_TOKENS) {
    const findings = corpusLanguageFindings([
      { rel: "skills/delta/SKILL.md", text: `mentions ${token} here\n`, skill: true },
      { rel: "skills/delta/references/notes.md", text: `mentions ${token} here\n`, skill: false },
    ]);
    assert.equal(findings.length, 2, token);
    assert.match(findings[0], /banned token/);
    assert.match(findings[1], /banned token/);
  }
});

test("corpus language: word boundaries hold — x509, 0x5f and similar are not customer tokens", () => {
  const findings = corpusLanguageFindings([
    { rel: "skills/epsilon/SKILL.md", text: "certs use x509 and hex 0x5f, X509 padding\n", skill: true },
  ]);
  assert.deepEqual(findings, []);
});

test("description hygiene: name and description only, no colon-space — passes", () => {
  const findings = descriptionHygieneFindings("alpha", parseFrontmatterStrict(
    fm("name: alpha\ndescription: Use when asked — the em dash carries the pause\n"),
  ));
  assert.deepEqual(findings, []);
});

test("donor skeleton: a Trigger Phrases section in a SKILL.md is flagged — triggers live in the description", () => {
  const findings = donorSkeletonFindings([
    { rel: "skills/alpha/SKILL.md", text: "# Alpha\n\n## Trigger Phrases\n\n- \"do it\"\n\n## Scope\n", skill: true },
    { rel: "skills/alpha/references/notes.md", text: "## Trigger Phrases\n", skill: false },
  ]);
  assert.equal(findings.length, 1);
  assert.match(findings[0], /skills\/alpha\/SKILL\.md:3/);
  assert.match(findings[0], /triggers live in the description/);
});

test("donor skeleton: a corpus without the section passes", () => {
  const findings = donorSkeletonFindings([
    { rel: "skills/alpha/SKILL.md", text: "# Alpha\n\n## Scope\n\nCan do: things.\n", skill: true },
    { rel: "skills/beta/SKILL.md", text: "# Beta\n\n## Quality Checklist\n", skill: true },
  ]);
  assert.deepEqual(findings, []);
});

test("description hygiene: a foreign frontmatter key is named — the merged pack's type field", () => {
  const findings = descriptionHygieneFindings("beta", parseFrontmatterStrict(
    fm('name: beta\ndescription: "Do things"\ntype: prompt\n'),
  ));
  assert.equal(findings.length, 1);
  assert.match(findings[0], /frontmatter key "type" is outside the skill schema/);
});

test("description hygiene: colon-space inside the description value is flagged, quoted or not", () => {
  for (const body of [
    "name: gamma\ndescription: Trigger: analyze the run\n",
    'name: gamma\ndescription: "Trigger: analyze the run"\n',
  ]) {
    const findings = descriptionHygieneFindings("gamma", parseFrontmatterStrict(fm(body)));
    assert.equal(findings.length, 1, body);
    assert.match(findings[0], /description value carries ": "/);
  }
});

test("description hygiene: Cyrillic in the description is the corpus gate's business, not hygiene's", () => {
  const findings = descriptionHygieneFindings("delta", parseFrontmatterStrict(
    fm("name: delta\ndescription: Разбор прогона\n"),
  ));
  assert.deepEqual(findings, []);
});

test("description hygiene: a description over the 300 corpus cap is flagged — under it passes", () => {
  const long = descriptionHygieneFindings("alpha", parseFrontmatterStrict(
    fm(`name: alpha\ndescription: ${JSON.stringify("x".repeat(600))}\n`),
  ));
  assert.equal(long.length, 1);
  assert.match(long[0], /the description is 600 chars/);
  assert.match(long[0], /the corpus cap is 300/);
  const short = descriptionHygieneFindings("alpha", parseFrontmatterStrict(
    fm(`name: alpha\ndescription: ${JSON.stringify("x".repeat(200))}\n`),
  ));
  assert.deepEqual(short, []);
});

test("corpus skill names: a fabricated family-prefixed token in a SKILL.md is flagged — the corpus cannot lie", () => {
  const findings = corpusSkillNameFindings([
    { rel: "skills/alpha/SKILL.md", text: "Delegate to `qa-nonexistent-skill` for the second pass.\n", skill: true },
    { rel: "skills/alpha/references/notes.md", text: "a reference may name `qa-nonexistent-skill` — not this gate's surface\n", skill: false },
  ], ["test-code", "sh-contracts"]);
  assert.equal(findings.length, 1);
  assert.match(findings[0], /skills\/alpha\/SKILL\.md:1/);
  assert.match(findings[0], /`qa-nonexistent-skill`/);
  assert.match(findings[0], /the corpus cannot lie/);
});

test("corpus skill names: real family names resolve; pytest, wip, docs are not family tokens", () => {
  const findings = corpusSkillNameFindings([
    {
      rel: "skills/alpha/SKILL.md",
      text: "Run `pytest`, keep `wip` notes in `docs`, hand the cluster to `test-code` " +
        "(entries: `sh-contracts`, `kb-index`, `test-design`).\n",
      skill: true,
    },
  ], knownSkills());
  assert.deepEqual(findings, []);
});

test("corpus reference targets: a dangling references/ path is flagged with the line", () => {
  const findings = corpusReferenceTargetFindings([
    { rel: "skills/alpha/SKILL.md", text: "# Alpha\n\nSee `references/does-not-exist.md` for details.\n", skill: true },
    { rel: "skills/alpha/references/notes.md", text: "`references/does-not-exist.md` in prose is not the surface\n", skill: false },
  ], ["run-report.md"]);
  assert.equal(findings.length, 1);
  assert.match(findings[0], /skills\/alpha\/SKILL\.md:3/);
  assert.match(findings[0], /`references\/does-not-exist\.md`/);
  assert.match(findings[0], /no skill in the corpus carries this reference file/);
});

test("corpus reference targets: real and cross-skill mentions resolve — the resolver is corpus-wide", () => {
  const findings = corpusReferenceTargetFindings([
    {
      rel: "skills/beta/SKILL.md",
      text: "Own report: `references/run-report.md`; borrow the checklist: `references/wcag-checklist.md`.\n",
      skill: true,
    },
  ], corpusReferenceBasenames());
  assert.deepEqual(findings, []);
});

test("wip guard: the watched paths are the corpus, the roles map and the version manifest", () => {
  assert.deepEqual(WIP_WATCH_PATHS, ["skills", "scripts/roles.mjs", "package.json"]);
  const refused = wipGuardFindings(true, false, [" M scripts/roles.mjs", " M package.json"]);
  assert.equal(refused.length, 4);
  assert.ok(refused[0].includes("skills, scripts/roles.mjs, package.json carry 2 uncommitted change(s)"));
  assert.ok(refused.at(-1).includes("--force"));
});

test("extractReferenceCitations: the own form and the owned form are read apart", () => {
  const known = ["code-review", "alpha"];
  const own = extractReferenceCitations("See `references/run-report.md` for the shape.\n", known);
  assert.equal(own.length, 1);
  assert.equal(own[0].file, "run-report.md");
  assert.equal(own[0].owner, null);
  assert.equal(own[0].line, 1);
  const owned = extractReferenceCitations("(`code-review`, `references/report-contract.md`)\n", known);
  assert.equal(owned[0].owner, "code-review");
  const possessive = extractReferenceCitations("`code-review`'s `references/report-contract.md`\n", known);
  assert.equal(possessive[0].owner, "code-review");
  // a skill name with words in between is not the owner — the pointer stays own
  const prose = extractReferenceCitations("the `code-review` skill owns `references/report-contract.md`\n", known);
  assert.equal(prose[0].owner, null);
});

test("roleReferenceFindings: a pointer must resolve inside the role plugin", () => {
  const context = {
    shipped: { qa: ["alpha", "code-review"], dev: ["beta"] },
    owned: { alpha: ["run-report.md"], "code-review": ["report-contract.md"], beta: [] },
  };
  const own = [{ role: "qa", skill: "alpha", rel: "SKILL.md", file: "run-report.md", owner: null, line: 3 }];
  assert.deepEqual(roleReferenceFindings(own, context), []);
  const dangling = [{ role: "qa", skill: "alpha", rel: "SKILL.md", file: "missing.md", owner: null, line: 3 }];
  const danglingFindings = roleReferenceFindings(dangling, context);
  assert.equal(danglingFindings.length, 1);
  assert.ok(danglingFindings[0].startsWith("roles/qa/skills/alpha/SKILL.md:3"));
  assert.ok(danglingFindings[0].includes("not in the skill's own references"));
  const owned = [{ role: "qa", skill: "alpha", rel: "SKILL.md", file: "report-contract.md", owner: "code-review", line: 4 }];
  assert.deepEqual(roleReferenceFindings(owned, context), []);
  const foreign = [{ role: "dev", skill: "beta", rel: "SKILL.md", file: "report-contract.md", owner: "code-review", line: 5 }];
  const foreignFindings = roleReferenceFindings(foreign, context);
  assert.equal(foreignFindings.length, 1);
  assert.ok(foreignFindings[0].includes("does not ship in the dev role plugin"));
});

test("extractCliCitations: the three foreign forms are read; the own directory is not", () => {
  const citations = extractCliCitations(
    "Run `skills/kb-index/scripts/kb.mjs`, `<test-design-skill-dir>/scripts/cases.mjs`, " +
      "`code-review`'s `scripts/run.mjs` and `<skill-dir>/scripts/mine.mjs`.\n",
    "alpha",
  );
  assert.deepEqual(citations.map((c) => c.target).sort(), ["code-review", "kb-index", "test-design"]);
  assert.ok(citations.every((c) => c.line === 1));
});

test("roleCliFindings: a CLI the role does not ship is named; a shipped one and its own are not", () => {
  const context = { shipped: { qa: ["alpha", "kb-index"], dev: ["beta"] } };
  const foreign = [{ role: "qa", skill: "alpha", rel: "SKILL.md", target: "test-design", line: 7 }];
  const findings = roleCliFindings(foreign, context);
  assert.equal(findings.length, 1);
  assert.ok(findings[0].startsWith("roles/qa/skills/alpha/SKILL.md:7"));
  assert.ok(findings[0].includes("the qa role plugin does not ship"));
  const shipped = [{ role: "qa", skill: "alpha", rel: "SKILL.md", target: "kb-index", line: 7 }];
  assert.deepEqual(roleCliFindings(shipped, context), []);
  const own = [{ role: "qa", skill: "alpha", rel: "SKILL.md", target: "alpha", line: 7 }];
  assert.deepEqual(roleCliFindings(own, context), []);
});

test("marketplaceFindings: the bundle plus one entry per role, the sources existing, the descriptions from the map", () => {
  const descriptions = { qa: "The QA role of the framework." };
  const bundle = { name: "specialist", source: "./" };
  const qa = { name: "specialist-qa", source: "./roles/qa", description: "The QA role of the framework." };
  const exists = (rel) => rel === "" || rel === "roles/qa";
  assert.deepEqual(marketplaceFindings({ name: "specialist", plugins: [bundle, qa] }, ["qa"], descriptions, exists), []);
  const missing = marketplaceFindings({ name: "specialist", plugins: [bundle] }, ["qa"], descriptions, exists);
  assert.equal(missing.length, 1);
  assert.ok(missing[0].includes("no plugin entry for specialist-qa"));
  const drifted = marketplaceFindings(
    { name: "specialist", plugins: [bundle, { ...qa, description: "stale" }] },
    ["qa"],
    descriptions,
    exists,
  );
  assert.equal(drifted.length, 1);
  assert.ok(drifted[0].includes("description differs from ROLE_DESCRIPTIONS.qa"));
  const gone = marketplaceFindings({ name: "specialist", plugins: [bundle, qa] }, ["qa"], descriptions, () => false);
  assert.ok(gone.some((f) => f.includes("does not exist on disk")));
  const extra = marketplaceFindings(
    { name: "specialist", plugins: [bundle, qa, { name: "specialist-ghost", source: "./roles/ghost" }] },
    ["qa"],
    descriptions,
    exists,
  );
  assert.ok(extra.some((f) => f.includes("neither the bundle nor a role")));
});

test("documentedTablesFindings: the role table, the shared sentence and the counts must match the tree", () => {
  const expected = { roleSkills: { qa: ["alpha", "beta"] }, shared: ["dispatch"], skillCount: 3 };
  const readme = [
    "| Plugin | The role | Skills |",
    "|---|---|---|",
    "| `specialist-qa` | the qa role | `alpha`, `beta` |",
    "",
    "Every role plugin also carries the shared skill — `dispatch` (the entry point).",
    "",
  ].join("\n");
  const skillsDoc = "# Skills: what each of the three does\n";
  const installationDoc = [
    "| Skill | Needed | Comment |",
    "|---|---|---|",
    "| `alpha` | none | — |",
    "| the other 2 skills | none | — |",
    "",
    "After installation the following register automatically: 3 skills (autoloaded by description).",
    "",
  ].join("\n");
  assert.deepEqual(documentedTablesFindings({ readme, skillsDoc, installationDoc }, expected), []);
});

test("documentedTablesFindings: a stale role row, a stale shared sentence and stale counts are named", () => {
  const expected = { roleSkills: { qa: ["alpha", "beta"] }, shared: ["dispatch"], skillCount: 3 };
  const readme = [
    "| Plugin | The role | Skills |",
    "|---|---|---|",
    "| `specialist-qa` | the qa role | `alpha` |",
    "",
    "Every role plugin also carries the shared skill — `gamma` (the entry point).",
    "",
  ].join("\n");
  const skillsDoc = "# Skills: what each of the two does\n";
  const installationDoc = [
    "| Skill | Needed | Comment |",
    "|---|---|---|",
    "| `alpha` | none | — |",
    "| the other 2 skills | none | — |",
    "",
    "After installation the following register automatically: 2 skills (autoloaded by description).",
    "",
  ].join("\n");
  const findings = documentedTablesFindings({ readme, skillsDoc, installationDoc }, expected);
  assert.equal(findings.length, 4);
  assert.ok(findings.some((f) => f.includes("row omits `beta`")));
  assert.ok(findings.some((f) => f.includes("shared-skills paragraph omits `dispatch`")));
  assert.ok(findings.some((f) => f.includes("the heading says 2 skills — the tree has 3")));
  assert.ok(findings.some((f) => f.includes("2 skills autoload — the tree has 3")));
});

test("parseCount: the docs spell the counts both ways — digits and English words", () => {
  assert.equal(parseCount("64 skills"), 64);
  assert.equal(parseCount("the sixty-four does"), 64);
  assert.equal(parseEnglishCount("thirty-two"), 32);
  assert.equal(parseEnglishCount("no number here"), null);
});

test("validatorPresenceFindings: checker+test or exemption for every skill", () => {
  const skills = ["alpha", "beta", "gamma"];
  const exemptions = [{ skill: "gamma", reason: "generated artifact" }];
  const hasChecker = (s) => s !== "gamma";
  const hasTest = (s) => s !== "gamma";
  assert.deepEqual(validatorPresenceFindings(skills, exemptions, hasChecker, hasTest), []);
});

test("validatorPresenceFindings: missing checker, missing test, stale/duplicate/unknown exemptions are findings", () => {
  const skills = ["alpha", "beta", "gamma"];
  const exemptions = [
    { skill: "alpha", reason: "stale" },
    { skill: "alpha", reason: "dup" },
    { skill: "ghost", reason: "unknown" },
  ];
  const hasChecker = (s) => s === "alpha" || s === "beta";
  const hasTest = (s) => s === "alpha";
  const findings = validatorPresenceFindings(skills, exemptions, hasChecker, hasTest);
  assert.ok(findings.some((f) => /stale validator exemption for "alpha"/.test(f)));
  assert.ok(findings.some((f) => /duplicate validator exemption for "alpha"/.test(f)));
  assert.ok(findings.some((f) => /unknown skill "ghost"/.test(f)));
  assert.ok(findings.some((f) => /skill "beta" checker has no matching/.test(f)));
  assert.ok(findings.some((f) => /skill "gamma" has no structural checker/.test(f)));
});

test("bootstrapProposalFindings: the .spec-gate row must name mutation-guard: on", () => {
  const ok = "| `.spec-gate` | `mode: soft` plus `mutation-guard: on` for a new project |\n";
  assert.deepEqual(bootstrapProposalFindings(ok), []);
  const bad = "| `.spec-gate` | `mode: soft` unless the user picks otherwise; guards stay off |\n";
  const findings = bootstrapProposalFindings(bad);
  assert.equal(findings.length, 1);
  assert.match(findings[0], /does not name mutation-guard: on/);
  const missing = bootstrapProposalFindings("| `.suite-gate` | proposed |\n");
  assert.equal(missing.length, 1);
  assert.match(missing[0], /proposal row not found/);
});

test("changelogFindings: correct first entry passes; counts and dead names fail; lower sections are frozen", () => {
  const skills = ["alpha-one", "beta", "gamma"];
  const good = [
    "# Changelog",
    "",
    "## [0.66.0] — 2026-12-22",
    "- Three skills (3 total), including `alpha-one` and `beta`, mention `mutation-guard` and `suite-gate`, and single-word `unknownword` is not checked.",
    "",
    "## [0.65.0] — 2026-12-15",
    "- Old release with 79 skills and `dead-old-name`.",
    "",
  ].join("\n");
  assert.deepEqual(changelogFindings(good, skills), []);

  const wrongCount = good.replace("(3 total)", "(4 total)").replace("Three skills", "four skills");
  const countFindings = changelogFindings(wrongCount, skills).join("\n");
  assert.match(countFindings, /says 4 total/);
  assert.match(countFindings, /says 4 skills/);

  const dead = good.replace("`beta`", "`dead-skill`");
  const deadFindings = changelogFindings(dead, skills);
  assert.equal(deadFindings.length, 1);
  assert.match(deadFindings[0], /dead-skill/);

  const missing = changelogFindings("# Changelog\n\nNo release heading.\n", skills);
  assert.equal(missing.length, 1);
  assert.match(missing[0], /no release section/);
});

test("retired names: backticked retired skills are flagged in SKILL.md and references", () => {
  const findings = retiredNameFindings([
    { rel: "skills/alpha/SKILL.md", text: "See `old-skill` for the old flow.\n" },
    { rel: "skills/alpha/references/old.md", text: "`old-skill` and old-skill\n" },
  ], ["old-skill"]);
  assert.equal(findings.length, 2);
  assert.ok(findings.every((finding) => finding.includes("backticked `old-skill` names a retired skill")));
  assert.ok(findings.some((finding) => finding.startsWith("skills/alpha/SKILL.md:")));
  assert.ok(findings.some((finding) => finding.startsWith("skills/alpha/references/old.md:")));
});

test("retired names: live names and unbackticked mentions pass; retired names are registered", () => {
  assert.deepEqual(RETIRED_SKILL_NAMES, [
    "role-analyst",
    "role-architect",
    "role-dev",
    "role-qa",
    "role-writer",
    "adr",
    "decision-log",
    "stand-acceptance",
    "qa-api-contract-curator",
    "launch-plan",
    "business-case",
    "stakeholder-update",
    "sh-traceability",
    "sh-tracker",
    "lazy",
    "test-analysis",
    "qa-manual-test-designer",
    "qa-test-writer",
    "qa-test-healer",
    "defect-triage",
    "qa-analyze-test-run",
    "qa-failure-triage",
    "code-review",
    "bug-hunt",
    "tech-writer",
    "docs-sanity",
    "trace-audit",
    "requirements-intake",
    "research-synthesis",
    "project-brief",
    "product-discovery",
  ]);
  assert.deepEqual(retiredNameFindings([
    { rel: "skills/alpha/SKILL.md", text: "Use `alpha` and old-skill without backticks.\n" },
  ], ["old-skill"]), []);
});

// ---- the committed knowledge map matches a fresh in-process render ----

test("knowledge map parity: a stale committed map is a finding naming the export command", async () => {
  const { knowledgeMapFindings } = await import("./compliance.mjs");
  const stale = knowledgeMapFindings({ committed: "# old\n", rendered: "# new\n" });
  assert.equal(stale.length, 1);
  assert.match(stale[0], /docs\/KNOWLEDGE-MAP\.md is stale/);
  assert.match(stale[0], /node skills\/kb-index\/scripts\/kb\.mjs export --write/);
  assert.deepEqual(knowledgeMapFindings({ committed: "# same\n", rendered: "# same\n" }), []);
  assert.deepEqual(knowledgeMapFindings({ committed: null, rendered: "# new\n" }), []); // never exported — silent
  assert.deepEqual(knowledgeMapFindings({ committed: "# same\r\n", rendered: "# same\n" }), []); // CRLF checkout
});

test("roleTreeFindings: every stale and missing file is named per role, not only the first", () => {
  const expected = new Map([
    ["skills/a/SKILL.md", "a\n"],
    ["skills/b/SKILL.md", "b\n"],
    ["skills/c/SKILL.md", "c\n"],
    ["skills/d/SKILL.md", "d\n"],
  ]);
  const actual = ["skills/a/SKILL.md", "skills/b/SKILL.md", "skills/c/SKILL.md", "stray.md"];
  const texts = {
    "skills/a/SKILL.md": "changed\n",
    "skills/b/SKILL.md": "also changed\n",
    "skills/c/SKILL.md": "c\n",
  };
  const found = roleTreeFindings("dev", expected, actual, (rel) => texts[rel]);
  assert.deepEqual(found, [
    "roles/dev/ has unexpected files (stray.md)",
    "roles/dev/skills/a/SKILL.md is stale",
    "roles/dev/skills/b/SKILL.md is stale",
    "roles/dev/skills/d/SKILL.md is missing",
  ]);
  assert.deepEqual(
    roleTreeFindings(
      "dev",
      expected,
      ["skills/a/SKILL.md", "skills/b/SKILL.md", "skills/c/SKILL.md", "skills/d/SKILL.md"],
      (rel) => expected.get(rel),
    ),
    [],
  );
  assert.deepEqual(roleTreeFindings("dev", expected, null, () => {
    throw new Error("unused");
  }), ["roles/dev/ is missing"]);
  const unreadable = roleTreeFindings("dev", expected, actual, (rel) => {
    if (rel === "skills/c/SKILL.md") throw new Error("gone");
    return texts[rel];
  });
  assert.ok(unreadable.includes("roles/dev/skills/c/SKILL.md is missing"));
});
