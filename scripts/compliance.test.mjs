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
  REAL_MIRRORS,
  dirtySkillFiles,
  extractConstStatement,
  freshContextFindings,
  parseFrontmatterStrict,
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
  REPORT_CORE_MARKER,
  REPORT_CORE_MICRO_REPORTERS,
  REPORT_CORE_SKILLS,
} from "./compliance.mjs";
import { knownSkills, roleNames } from "./roles.mjs";

const fm = (body) => `---\n${body}\n---\n\n# Title\n`;

const repoRoot = fileURLToPath(new URL("..", import.meta.url));

/** Every entry skill the real roles map knows, backtick-quoted — router-test fixtures
 *  track the map instead of hardcoding a role list that drifts on the next role. */
const allEntrySkills = () => roleNames().map((r) => `\`role-${r}\``).join(", ");
const allEntrySkillNames = () => roleNames().map((r) => `role-${r}`);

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
  const long = validateSkill("beta", GOOD("beta", "x".repeat(1025)));
  assert.ok(long.some((f) => f.includes("1025 chars")));
  assert.ok(long.some((f) => f.includes("limit is 1024")));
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
  const text =
    `Entries: ${allEntrySkills()}. Use \`spec-implementation\` and \`phantom-skill\`.`;
  const findings = validateRouter(text, ["spec-implementation", ...allEntrySkillNames()]);
  assert.equal(findings.length, 1);
  assert.match(findings[0], /phantom-skill/);
  assert.match(findings[0], /router that lies/);
});

test("validateRouter: plugin names, host terms and non-kebab tokens are skipped by shape", () => {
  const text =
    "Install `specialist-qa` or the full `specialist`; see `.spec-gate` and `feat/topic` — " +
    `entries: ${allEntrySkills()}.`;
  assert.deepEqual(validateRouter(text, allEntrySkillNames()), []);
});

test("validateRouter: a forgotten role-entry skill is named", () => {
  const known = allEntrySkillNames();
  const forgotten = known[known.length - 1];
  const text = `Entries: ${allEntrySkills().replace(/,\s*`[^`]+`$/, "")}.`;
  const findings = validateRouter(text, known);
  assert.equal(findings.length, 1);
  assert.match(findings[0], new RegExp(forgotten));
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
      "skills/test-analysis/scripts/probe.mjs",
      read("skills/test-analysis/scripts/probe.mjs"),
    ),
    [],
  );
});

test("mirrorFindings: a consistent mirror passes; missing and drifted mirrors are named", () => {
  const mirrors = [{ mirrorRel: "m/mirror.md", sourceRel: "s/source.md", label: "test" }];
  const original = "line A\nline B";
  const consistent = `note\n\n---\n\n${original}\n`;
  assert.deepEqual(mirrorFindings(mirrors, (rel) => (rel === "m/mirror.md" ? consistent : original)), []);
  const drifted = mirrorFindings(mirrors, (rel) => (rel === "m/mirror.md" ? "note\n\n---\n\nline A only\n" : original));
  assert.equal(drifted.length, 1);
  assert.match(drifted[0], /no longer contains s\/source\.md/);
  const missing = mirrorFindings(mirrors, () => {
    throw new Error("no file");
  });
  assert.equal(missing.length, 1);
  assert.match(missing[0], /the test mirror is missing/);
});

test("mirrorFindings: the real mirrors hold — EARS and every report-contract mirror", () => {
  // The same list the main run reads — a pair is listed once (REAL_MIRRORS).
  assert.deepEqual(mirrorFindings(REAL_MIRRORS), []);
});

test("reportCoreFindings: a Report-class skill without the marker is named; the marker passes; non-report skills are free", () => {
  const files = (skillText, extra = []) => [
    { rel: "skills/qa-test-reviewer/SKILL.md", text: skillText, skill: true },
    { rel: "skills/qa-data-factory/SKILL.md", text: "no marker needed", skill: true },
    { rel: "skills/qa-test-reviewer/references/x.md", text: REPORT_CORE_MARKER, skill: false },
    ...extra,
  ];
  const missing = reportCoreFindings(files("# Test Review Report\n\nno core here\n"));
  assert.equal(missing.length, 1);
  assert.match(missing[0], /skills\/qa-test-reviewer\/SKILL\.md: no report-core marker/);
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

test("wip guard: dirtySkillFiles sees this checkout's skills/ without throwing", () => {
  const lines = dirtySkillFiles();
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

test("description hygiene: a description over the 1024 corpus cap is flagged — under it passes", () => {
  const long = descriptionHygieneFindings("alpha", parseFrontmatterStrict(
    fm(`name: alpha\ndescription: ${JSON.stringify("x".repeat(1100))}\n`),
  ));
  assert.equal(long.length, 1);
  assert.match(long[0], /the description is 1100 chars/);
  assert.match(long[0], /the corpus cap is 1024/);
  const short = descriptionHygieneFindings("alpha", parseFrontmatterStrict(
    fm(`name: alpha\ndescription: ${JSON.stringify("x".repeat(200))}\n`),
  ));
  assert.deepEqual(short, []);
});

test("corpus skill names: a fabricated family-prefixed token in a SKILL.md is flagged — the corpus cannot lie", () => {
  const findings = corpusSkillNameFindings([
    { rel: "skills/alpha/SKILL.md", text: "Delegate to `qa-nonexistent-skill` for the second pass.\n", skill: true },
    { rel: "skills/alpha/references/notes.md", text: "a reference may name `qa-nonexistent-skill` — not this gate's surface\n", skill: false },
  ], ["qa-fail-cluster", "role-qa"]);
  assert.equal(findings.length, 1);
  assert.match(findings[0], /skills\/alpha\/SKILL\.md:1/);
  assert.match(findings[0], /`qa-nonexistent-skill`/);
  assert.match(findings[0], /the corpus cannot lie/);
});

test("corpus skill names: real family names resolve; pytest, wip, docs are not family tokens", () => {
  const findings = corpusSkillNameFindings([
    {
      rel: "skills/alpha/SKILL.md",
      text: "Run `pytest`, keep `wip` notes in `docs`, hand the cluster to `qa-fail-cluster` " +
        `(entries: ${roleNames().map((r) => `\`role-${r}\``).join(", ")}).\n`,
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
