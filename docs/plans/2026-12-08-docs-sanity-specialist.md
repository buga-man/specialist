---
id: docs-sanity-specialist
children: []
status: approved
last-updated: 2026-12-08
---

# docs-sanity — corpus sweep skill + kb-index audit hardening (implementation plan)

- Date: 2026-12-08 (restated the same day after the arch review)
- Status: approved — the frontmatter flipped on the user's word of 2026-12-08 («нужна имплементация в активной ветке»); code edits are gated only by the approved plan
- Specs: none — no spec chain exists for this feature; the Design section is the source of record
- Repository: specialist
- Branch: `feat/knowledge-control` — the active branch carries `INDEX_SHAPE_VERSION` 3 at its tip `65c86bc`; execution runs on it by the user's word of 2026-12-08, so no `feat/docs-sanity` fork exists and the shape numbering cannot fork. Task 1 bumps the shape 3 → 4 and Task 9 bumps 4 → 5.
- Execution: one task = one commit, in order; each task is executable by a fresh agent holding this plan alone.
- Ambiguity: on an ambiguity the Design section does not cover — halt and ask. Silence is not an option.
- Green on the branch tip, stated before Task 1: every task's own tests pass at its commit; `npm test` as a whole is green from Task 16 on. `compliance` is inside it and fails from Task 1 (the role mirrors lag their sources) through Task 15 (the new skill has no mirror yet). The role mirrors regenerate only from a clean `skills/` tree (`scripts/compliance.mjs`, the WIP guard), so they follow the last source commit in one catch-up.
- Review input: `docs/specs/2026-12-08-docs-sanity-specialist-arch.md` (walk 1 — three blockers, eight worth-fixing findings, five notes). Every finding is restated here; "Source of record" names what changed.
- After Task 17: `spec-review` on the branch. The release train — 0.51.0 through `node scripts/version.mjs set`, `compliance --fix`, the PR, the tag, the ZCode cache relink — runs on the user's word.

## Source of record

The user's idea of 2026-12-08: a **docs-sanity** discipline — an agent sweeps a documentation
corpus, collects a findings file (inconsistencies, outdated statements, noise candidates), the
file is explicitly indexed by kb-index, and the sweep also grades each document's significance.
The second input is a measured pilot sweep (2026-12-08, real multi-domain corpus, about a
thousand documents, mixed languages and path encodings): it proved the demand and named the
failure modes an agent hits without the skill — and it measured five classes of audit false
positives/negatives that the tooling itself must stop producing before a sweep can trust it.
No business, system, or repo spec exists; the numbered Design items are what tasks cite.

Two vocabulary decisions the conversation settled up front: significance is a **verdict, not a
scalar** (a number an LLM assigns looks objective and rots silently), and **deletion is never
automatic** — the sweep proposes, the owner disposes.

**What the restatement changed, and why** (each traces to the arch review):

- D7 gained the direction the pilot actually measured: the accepted record declared the
  unaccepted one in `children`, which the first draft's predicate never read (finding A3).
- D6.2 names the git commands, the date kind, the uncommitted case and the three silences —
  the first draft left them to the executor at points where a wrong guess fails silently (A2,
  A4).
- D5's harvest compares the frontmatter value with the string `true`; `Boolean()` on the
  parser's strings reads `false` as true (A1). The record field is `loadBearing`, and the hubs
  keep their in-degree order (N1).
- Task 1 decodes in the one place both link questions share and bumps the shape (A5).
- No fixture corpus is committed: one builder generates the messy corpus, and the acceptance
  the pilot set becomes a test (A9).
- The skill mirrors the findings-report contract the way bug-hunt and arch-review do (A8),
  the changed audit contract is documented in the kb-index skill (A11), the skill gets a
  design note, and every task carries `Verify (red)`, `Verify`, a mirrors task and a
  full-suite task (A10).

## Constraints

Only what shapes the code. Anchors are function and file names of the knowledge-control tip
`65c86bc`.

- Zero npm dependencies, ESM, `node:`-prefixed imports (CODESTYLE §4). Processes: `spawnSync`
  with an **array of arguments**, `encoding: "utf8"`, `windowsHide: true`; the history walk
  names `maxBuffer` explicitly — the default budget is 1 MiB and stops a real repository's
  walk with `ENOBUFS`.
- The pure core stays without I/O (`kb-core.mjs`); git access goes through `kb-fs.mjs`. The
  freshness predicates are pure functions of records, a change-date map and a `today` passed
  in.
- Scripts write inside `.kbindex/` only; the one exception is the corpus builder, which
  writes inside the directory it is given — a temp directory in tests, a scratch directory
  outside the repository for the A/B. A script never writes a findings report: that is the
  agent's act.
- `index.json` is a machine contract: fields are added, none renamed; a record-shape change
  bumps `INDEX_SHAPE_VERSION` with a provenance line. `audit --json` is a machine contract
  too (the docs-sanity skill reads it): fields are added, none renamed or reshaped — `cycles`
  stays an array of path arrays.
- Exit codes: 0 success, 2 usage, 1 runtime; findings live in the output, not the exit code
  (CODESTYLE §5). Audit stays advisory — nothing new blocks.
- Tests: `node --test`, `node:assert/strict`, no mocks; real git where git is the subject.
  Temp repositories via `mkdtempSync` + exit-cleanup; a commit is dated through
  `GIT_AUTHOR_DATE` / `GIT_COMMITTER_DATE` in the commit's environment, its identity and
  signing through `-c` flags — no global configuration is read or changed.
- CI runs Node 22: file arguments to `node --test`, never positional directories.
- SKILL.md ≤220 lines / 13 KB, links resolve (`scripts/skill-size.mjs`); description <1024
  characters, no colon followed by a space (compliance `MAX_DESCRIPTION`).
- Cyrillic and percent-encoded paths are first-class: byte-safe matching only; every git
  listing that feeds a path map runs with `-z` — under the default `core.quotepath` git
  octal-quotes a non-ASCII path.
- Fixtures and examples are de-identified and generic: nothing of a customer's corpus and
  nothing of a test playground enters this repository.
- Commits: `type(scope): message`; the skill joins `scripts/roles.mjs` — the single role map.

## Design

**D1. The skill — `docs-sanity`, analyst role.** A repeatable corpus discipline: narrow
candidates deterministically, compare, prove with quotes, grade, report, route. It exists as a
skill because the measured baseline fails in specific, repeatable ways: the unschooled agent
reads linearly, drowns in orphans (62% of a real corpus were inbounds-free, most of them
convention material), reports smells without quotes, and re-finds last run's findings instead
of re-verifying them. The skill carries the method and the report contract; its audit output
is **candidates, never findings**. Description carries its negative space: corpus-wide
agreement and hygiene — not "where is X" (`kb-index`), not a feature chain (`spec-review`),
not post-work environment work (`retro`).

**D2. The sweep method (three stages, cheap first).**
1. *Deterministic narrowing* — `audit --json` and graph queries (`related`, shared anchors)
   plus `search` by element names. No corpus read yet. The fields that make candidates:
   `brokenLinks`, `statusChains`, `duplicateIds`, the mutual and unclassified cycles
   (`cycleKinds`), `staleDrafts` and `drifted` (only while `freshness.source` is `git`), and
   the orphans outside `conventionOrphans`. The fields that skip them: declared cycles,
   `templateIds`, the convention orphans.
2. *Comparison* — pairs about the same element: face vs face, digest vs digest when the corpus
   carries digests (the middle layer is a shortcut, never a source of truth — a digest
   points, the body answers).
3. *Proof* — every finding carries a verbatim quote (≤2 lines) from **both** sides with
   `file:§heading` anchors. A smell without quotes is not a finding; it is set aside. Statuses
   are read from frontmatter and restated as facts, not assumptions.

**D3. The findings report.** Path: `docs/kb/YYYY-MM-DD-corpus-sanity.md` in the swept corpus
(a convention dir beside `docs/qa`). Frontmatter `id: KB-SANITY-<NNN>`, so the report is
itself indexed — the file enters the corpus explicitly (the user's requirement), shows in maps
and search, and the next sweep opens it: re-verify each finding of the previous report
(closed / not closed / fixed with regression), dedup by scenario, a `Recurring:` line of
finding classes. A previous report is input, never truth. The report follows the repository's
findings-report contract (`skills/code-review/references/report-contract.md`, mirrored into
the skill): the 50-row cap with its overflow line, dedup on filing, the re-verification trio
under a `Re-verified:` line, the `Recurring:` memory line; the source-kind rule reads for
documents as — a finding in a template or example document is a note at most. Body: summary
table (class × count × route), findings with quotes, routing table (fix / edge / delete /
wontfix — the owner decides), set-aside list. Report language = the corpus's working language.

**D4. Noise classification — four kinds, one stop-list.** Orphan-by-itself is not noise. The
skill grades: **records** (protocols, decisions, statuses — never noise regardless of
inbound count), **convention material** (loaded by tooling convention, not by links),
**archive by design** (source briefs and the like — flagged, owner decides), **true noise**
(empty-faced, unreferenced, superseded content — candidate with a one-line why). The
stop-list is configuration, not instinct: a new `.kbindex.json` key `conventions: [<glob>]`
(the `exclude` matcher, default empty). `audit` does the one deterministic part — `orphans`
stays the complete structural list, `conventionOrphans` names those under a `conventions`
glob, and only they leave the noise class; indexing is untouched (faces, links and search
cover them as before). On a corpus without the key — the first sweep — the skill identifies
the convention material from the orphan list (path shape, repeated file roles), states the
assumption in its report, classifies by it for that sweep, and proposes the `conventions`
globs in the routing table. Deletion stays the owner's act; the skill never deletes.

**D5. Significance — a verdict the index can carry.** `load-bearing: true` in frontmatter,
opt-in, nothing auto-assigned: the sweep proposes marks for hub documents (top in-degree), the
owner confirms. `buildRecord` harvests the field into the record as `loadBearing` — true only
when the frontmatter value, trimmed and lower-cased, reads `true`; `false`, any other word and
an absent field all read `false` (the parser returns strings, and `Boolean("false")` is
`true`). An excluded document keeps the field with the rest of its metadata. Audit lists the
load-bearing documents and tags a hub that carries the mark; `hubs` keeps its in-degree order
(a marked document with one inbound link must not displace the corpus's entry points). The
harvest is a record-shape change: shape 5.

**D6. Audit hardening — the measured classes (the sweep must trust its tools first).**
1. *Link targets decode percent-escapes before they resolve.* Markdown renderers resolve
   `%20` and friends; the index did not (measured: 67 link findings that were valid links).
   The decoder sits in the one place both link questions share (`linkTargets`): the raw
   joined path is tried first — a file whose name literally holds `%20` still resolves as
   written — then the decoded one, and a decoded match becomes a resolved link, so the graph,
   the orphans and the hubs see it. Consecutive escapes decode as one UTF-8 sequence (a
   Cyrillic path); a malformed escape stays as written. The broken side reports the target as
   written; the disk check in `auditReport` tries the decoded path too. `links` is a stored
   record field reused by the incremental build, so the change rides a shape bump: 3 → 4.
2. *Freshness predicates read change dates, not the filesystem clock.* `mtime` resets on
   every checkout, so on any fresh clone "content changed after last-updated" fired for a
   quarter of the corpus (measured: 251 of about a thousand) and `staleDrafts` silently
   stopped working. A document's **change date**: the latest git **author** date among the
   commits that touch it (the committer date moves to today for every commit a rebase or an
   amend carries); a document with an uncommitted change, or without a commit, is dated by
   the local calendar day of its last edit. When git cannot answer — no repository, a
   shallow history, a failed walk — both predicates are silent and the audit prints the
   reason: on a fresh clone the mtime is the checkout time, so an mtime fallback would
   reproduce the measured false positives. One helper, a constant number of spawns — never
   one per file: the shallow check, one history walk, one worktree diff.
3. *Cycles are classified.* `declared` — exactly two records, one names the other in
   `children` and the other names it back in `parent` (a declared hierarchy; all 16 cycles
   of the pilot corpus are this shape); `mutual` — exactly two records, each the other's
   `depends_on`; `unclassified` — everything else, including three or more records and a pair
   where both claim each other as `parent`. JSON: `cycles` unchanged, `cycleKinds` aligned to
   it, `cycleClasses` with the three counts. Text: the split on the counter line; the rows
   list mutual and unclassified cycles only.
4. *Duplicate ids respect domains.* Records are grouped by id within one domain — the
   top-level path segment, the resolver's own domain rule — so ids local to a domain stop
   reading as one global collision; an id of the placeholder shape `*-NNN` (`SPEC-NNN`) is a
   template, never a duplicate. `build` and `audit` count through one function.
5. *Audit describes itself.* Every counter line names its criterion in one parenthesized
   clause before its count; the status-chain line names its status vocabulary; the freshness
   lines name their date source and say why they are silent when they are. A flag the reader
   cannot interpret is a flag they ignore.

**D7. Status-chain findings — a new deterministic audit class.** In force: `approved`,
`accepted`, `active`, `final`. Not yet in force: `draft`, `proposed`. A finding: an in-force
record resting on a not-yet-in-force one through one of three carriers — its `parent`; its
`depends_on` when the field declares exactly one token; or a `children` entry whose target is
`proposed` (a decision record awaiting acceptance — the shape the pilot measured: the
approved requirement carried its design record in `children`, and the design record declared
no `parent`). A `draft` child of an in-force record is the pipeline's normal state, not a
finding. Unresolved targets are silent (broken links and ambiguous refs own them); statuses
outside both lists are silent. Pure function over records; reported in audit beside the
cycles with both records and both statuses.

**D8. Messy-corpus robustness — proven, not asserted.** Everything works on a corpus with: no
`.kbindex.json` (every new key optional, defaults silent), documents without frontmatter or
ids (face-only), Cyrillic and percent-encoded paths, CRLF bodies, mixed-language gists, and
any size (audit stays cold-path: one corpus listing, a constant number of git spawns). A
capability that cannot degrade to silence on such a corpus does not ship — and "silent" never
means "the old wrong answer". The proof is one builder, `kb-fixture.mjs`: it generates such a
corpus — a real git repository with dated commits — into a directory it is given, returns the
answer key of everything it planted, and the acceptance test runs `audit` over it and holds
every planted count. No fixture corpus is committed: the repository tracks none, a committed
corpus would enter this repository's own index carrying its planted defects, and a committed
"stale draft" could not be stale — its commit date would be its creation day.

## Decisions taken by default

1. **The skill joins the analyst role** — the sweep is corpus understanding, the analyst's
   home; `scripts/roles.mjs` is the single map.
2. **The report lives in `docs/kb/`** of the swept corpus — beside `docs/qa`, not in
   `docs/specs/` (that is the spec chain's territory).
3. **`load-bearing` is opt-in and owner-confirmed**; the record field is `loadBearing`; the
   hubs keep their in-degree order and carry the mark.
4. **The stop-list is configuration** — `conventions` globs live in the swept repo's
   `.kbindex.json`; the tool exempts what the configuration names, the skill proposes the
   globs; the skill's own defaults are empty.
5. **Audit hardening precedes the skill** (Tasks 1–10 before Task 11): a sweep built on a
   predicate that fires 25% false would grade the tool, not the corpus.
6. **D7 reads the `children` direction for `proposed` targets**, and `accepted` is in the
   in-force set. The alternative — leaving the child direction to the sweep's judgment —
   would leave the pilot's own example outside the class built for it.
7. **Freshness dates are git author dates**; an uncommitted change is dated by its edit; and
   when git cannot answer the predicates are silent with the reason, never an mtime fallback.
8. **No committed fixture corpus.** One builder generates the corpus into a directory outside
   the repository's tree for the acceptance test and the A/B; the alternative — a static
   corpus under `skills/` — would be the repository's first fixture, its first file names
   with a space and non-ASCII bytes, and a guest in its own index.
9. **Two shape bumps** — Task 1 (3 → 4) for the decoded `links`, Task 9 (4 → 5) for
   `loadBearing` — instead of one at the end: each task must be correct at its commit.
10. **The skill gets a design note**, `docs/docs-sanity-design.md`, carrying its rationale and
    the A/B record — the convention refactor and codestyle set (a new skill ships with its
    note); it sits in the `digestRequired` namespace, so it carries a digest.

## Not adopted (and why)

- **A hook.** A sweep is judgment; a checker that is not deterministic cannot gate a turn
  (the standing rule). No nudge hook either: no measured need — the sweep runs when the user
  asks, like a review.
- **Scalar significance weights.** A number an LLM assigns is unstorable opinion: it looks
  objective, reproduces poorly, and rots without a re-grading schedule. The verdict + a
  one-line why + re-verification each sweep is the durable shape.
- **Automatic deletion or mass gist authoring.** Deletion is the owner's act; gist investment
  is targeted at domain entries, not a mass pass.
- **Vector search for contradictions.** Candidate pairs come from the graph and shared ids/
  anchors — deterministic narrowing; semantic comparison is the rejected direction of
  2026-12-03.
- **A dedicated `kb.mjs sanity` command.** The sweep's value is the judgment layer over
  existing commands; a script would re-implement D2 stage 3, which is not deterministic work.
- **An asynchronous history walk with an early exit.** CODESTYLE §4 names `spawnSync`; under
  it the child always runs to completion and Node buffers all of its output, so the early
  exit the first draft promised does not exist. The cost is stated instead: one walk over the
  history of the corpus's top-level trees, bounded by an explicit output budget.
- **The committer date.** A rebase or an amend moves it to today for every commit it carries;
  the author date survives (measured).
- **An mtime fallback when git cannot answer.** On a fresh clone the mtime is the checkout
  time — the measured false positives themselves. Silence with the reason is the D8 answer.
- **Tool-side detection of convention material.** Which directories are convention is the
  owner's knowledge. The tool exempts what the configuration names; the skill proposes.
- **`draft` children of an in-force record as a finding.** A draft under an accepted parent
  is the pipeline's normal state; whether a draft is stale anyway (executed, never flipped)
  is read from the body — the sweep's judgment, not a predicate.
- **A committed fixture corpus.** See Decision 8.

## Review focus (for qa and arch-review; the gate ignores this)

- `gitChangeDates` makes three spawns, never one per file — a per-file fallback is the
  regression to watch. The over-budget branch is tested through a small budget the test
  passes in.
- `conventions` globs exempt only the noise class: `orphans` stays whole. Task 10's test holds
  both numbers before and after the configuration is written.
- The status-chain predicate over-reads by design in one place — a `children` entry is a
  carrier only for a `proposed` target. Frontmatter values with a trailing comment keep the
  comment inside the value (`status: draft   # draft | ready`) and are invisible to every
  status predicate: silence, not a wrong answer; stripping comments is a parser change
  outside this plan.
- A mutual `br`/`us` pair classifies `unclassified`: none was measured (48 resolved `br`
  refs, no cycle among them).
- Day arithmetic: git's author date is the author's local day, an uncommitted edit's day is
  the machine's local day, the 30-day threshold counts calendar days from a `today` passed
  in. An evening edit must not read as yesterday — the local-date note of the codestyle core.
- The builder is the acceptance oracle and the A/B's corpus in one: its key is the declared
  intent, hand-written per plant, never a copy of audit's output — a change to a plant
  changes both uses, and the test fails first.
- The A/B's baseline must not be able to reach the skill: a session's project skills come
  from its workspace's `.zcode/skills`, which in this working tree is a junction to `skills/`
  and is not tracked, so a clone has none. Both runs open each on its clone as its own
  workspace, where the installed plugin cache has no `docs-sanity` until the release.
- The skill quoting bodies reads documents the digest contract does not hold — the reading
  budget rule from the kb-index SKILL.md applies inside the sweep.

## Tasks

### Task 1: link targets decode percent-escapes before they resolve (shape 4)
- Done: 1e9eab8
- Source: [design §D6.1]
- Files: `skills/kb-index/scripts/lib/kb-core.mjs`, `skills/kb-index/scripts/lib/kb-core.test.mjs`, `skills/kb-index/scripts/kb.mjs`, `skills/kb-index/scripts/kb.mjs.test.mjs`, `docs/plans/2026-12-08-docs-sanity-specialist.md`
- Do:
  1. Tests first, in `kb-core.test.mjs`, through `extractLinks` and `brokenLinks` over a
     `knownPaths` set holding `docs/with space/a.md`, `docs/ру/файл.md` and
     `docs/lit/a%20b.md`: a `%20` target resolves to the spaced path and is not broken; a
     target written with multi-byte escapes (`%D1%80%D1%83/%D1%84%D0%B0%D0%B9%D0%BB.md`)
     resolves to the Cyrillic path; a target written as the literal name `lit/a%20b.md`
     resolves to that literal file — the raw text is tried before the decoded one; a `%20`
     target matching nothing is broken and printed as written; a malformed escape (`%zz`, a
     lone `%`) is left as written and throws nothing.
  2. A pure decoder in `kb-core.mjs` — consecutive `%XX` escapes become one UTF-8 byte
     sequence, everything else stays — used by `linkTargets` for both of its answers: the raw
     joined path is checked first, then the decoded one; a decoded match is returned as the
     corpus path it names.
  3. The disk check of `auditReport` in `kb.mjs` tries the decoded target too, so a link to
     a non-document file with `%20` in its name is not broken.
  4. A CLI test in `kb.mjs.test.mjs`: a `%20` link to a known document keeps that document
     out of `orphans`.
  5. `INDEX_SHAPE_VERSION` 3 → 4 with its provenance line ("4 — link targets decode before
     they resolve; the `links` of a corpus with percent-escaped links change"); the tail-test
     pattern — a shape-3 index is rebuilt in full, nothing reused.
  6. This plan file is committed with the task — it travels with the branch.
- Verify (red): `node --test skills/kb-index/scripts/lib/kb-core.test.mjs` → exit 1 on the
  new link tests: the `%20` target is reported broken and resolves to nothing.
- Verify: `node --test skills/kb-index/scripts/lib/kb-core.test.mjs skills/kb-index/scripts/kb.mjs.test.mjs`
  → exit 0, no previously-passing test regressed.
- Commit: `fix(kb-index): link targets decode percent escapes before they resolve (shape 4)`

### Task 2: the change-date helper — git author dates, uncommitted edits, silence with a reason
- Done: 1a0f06f
- Source: [design §D6.2]
- Files: `skills/kb-index/scripts/lib/kb-fs.mjs`, `skills/kb-index/scripts/lib/kb-fs.test.mjs`
- Do:
  1. A test helper `gitProject()` in `kb-fs.test.mjs`: a temp directory with `git init` and
     commits dated through `GIT_AUTHOR_DATE` / `GIT_COMMITTER_DATE` in the commit's
     environment.
  2. Tests first for `gitChangeDates(projectDir, paths, options)` — `{ source, reason, dates }`
     with `dates` a `Map` of project-relative posix path to `YYYY-MM-DD`:
     - a backdated commit and a fresh mtime → the author date (the checkout case);
     - an amend that moves only the committer date → the author date stays;
     - the project is a subdirectory of the repository → the keys are project-relative and
       found;
     - a Cyrillic path and a path with a space → found, unquoted;
     - a later commit that touched only another document → the first document's date does
       not move;
     - a file changed after its commit, and an untracked file → the local calendar day of
       the file's mtime;
     - a plain directory → `source: "none"` and a reason naming the missing repository; a
       repository without commits → `"none"`; `git clone --depth 1 file:///<repository>` →
       `"none"` with the reason `shallow history`;
     - an output over the budget → `"none"`: `options.maxBuffer` overrides the walk's budget
       and the test passes a small one.
  3. The helper, with the project as its working directory and a constant three spawns, each
     `spawnSync` with array arguments, `encoding: "utf8"`, `windowsHide: true`:
     - `git rev-parse --is-shallow-repository` — a non-zero exit → `source: "none"`, reason
       `not a git repository`; `true` → `source: "none"`, reason `shallow history` (a
       depth-1 clone dates every file with the HEAD commit);
     - `git log --format=D%as --name-only -z --relative -- <trees>` with
       `maxBuffer: 256 * 1024 * 1024` unless overridden — NUL-separated tokens:
       `D<YYYY-MM-DD>` opens a record, every other token is a path (a leading line break is
       dropped), and a path keeps the latest date of the records naming it. A non-zero exit or
       an error → `source: "none"` with the exit code or the error code in the reason
       (`the history walk failed`). `<trees>` is the set of top-level segments of `paths` —
       the walk stays inside the corpus's trees;
     - `git diff-index --name-only -z --relative HEAD -- <trees>` — the paths with an
       uncommitted change.
  4. A requested path that the diff names, or that no record named, is dated by the local
     calendar day of its mtime — local, not UTC (the local-date note of the codestyle core).
  5. When `source` is `"none"`, `dates` is empty; an empty `paths` returns an empty `dates`
     without a spawn.
- Interfaces: produces `{ source: "git" | "none", reason: string, dates: Map<string, string> }`;
  Task 3 consumes it.
- Verify (red): `node --test skills/kb-index/scripts/lib/kb-fs.test.mjs` → exit 1: the new
  tests fail on a missing `gitChangeDates`.
- Verify: `node --test skills/kb-index/scripts/lib/kb-fs.test.mjs` → exit 0.
- Commit: `feat(kb-index): the change-date helper — git author dates, uncommitted edits, silence with a reason`

### Task 3: the freshness predicates read change dates
- Done: ece8772
- Source: [design §D6.2, §D6.5]
- Files: `skills/kb-index/scripts/lib/kb-core.mjs`, `skills/kb-index/scripts/lib/kb-core.test.mjs`, `skills/kb-index/scripts/kb.mjs`, `skills/kb-index/scripts/kb.mjs.test.mjs`
- Do:
  1. Tests first for a pure `freshnessFindings(records, changeDates, today)` in `kb-core.mjs`
     → `{ staleDrafts, drifted }`: a draft whose change date is 31 days before `today` is
     stale and at 30 it is not; a `last-updated` one day before the change date is drift, the
     same day is not; a record without a change date is in neither list; a malformed
     `last-updated` is never drift.
  2. The function: `today` is a `YYYY-MM-DD` string and the days are counted between UTC
     midnights of the two strings, so the arithmetic does not depend on the machine's clock
     zone; 30 is the constant `DRAFT_STALE_DAYS`, moved here from `auditReport`.
  3. `auditReport` in `kb.mjs` calls `gitChangeDates` once over the record paths and passes
     its `dates` with the local day of now; the JSON gains
     `freshness: { source, reason, committed, edited }` (`committed` — the paths dated by a
     commit, `edited` — by an edit). While `source` is `"none"`, `staleDrafts` and `drifted`
     are `[]`.
  4. The text carries its criterion: `drafts older than 30 days (status draft and the last
     change — git author date, or the edit time of an uncommitted change — more than 30 days
     before today): N` and `content changed after last-updated (the same change date is later
     than the frontmatter's last-updated): N`; then `freshness (how the documents are dated):
     N by their last commit, M by an uncommitted change`, or, when silent, `freshness (how the
     documents are dated): n/a — <reason>; the file mtime is the checkout time on a fresh
     clone, so stale drafts and drift are not reported`.
  5. CLI tests in `kb.mjs.test.mjs` — its `project()` helper learns to build a git repository
     with dated commits on demand: a draft committed 150 days ago is stale; a document whose
     `last-updated` is later than its commit is not drift although its mtime is today; in a
     plain directory the JSON says `source: "none"` and both lists are empty.
- Verify (red): `node --test skills/kb-index/scripts/lib/kb-core.test.mjs` → exit 1 on the
  freshness tests.
- Verify: `node --test skills/kb-index/scripts/lib/kb-core.test.mjs skills/kb-index/scripts/lib/kb-fs.test.mjs skills/kb-index/scripts/kb.mjs.test.mjs`
  → exit 0.
- Commit: `fix(kb-index): audit freshness reads change dates, not checkout mtimes`

### Task 4: dependency cycles are classified
- Done: e7342ff
- Source: [design §D6.3]
- Files: `skills/kb-index/scripts/lib/kb-core.mjs`, `skills/kb-index/scripts/lib/kb-core.test.mjs`, `skills/kb-index/scripts/kb.mjs`, `skills/kb-index/scripts/kb.mjs.test.mjs`
- Do:
  1. Tests first for a pure `classifyCycle(records, cycle)` in `kb-core.mjs` → `declared`,
     `mutual` or `unclassified`: two records, one `children` edge and one `parent` edge →
     declared (either declares first); two records, each the other's `depends_on` → mutual;
     two records where both name the other as `parent` → unclassified; three records in a
     `parent` cycle → unclassified; a cycle mixing keys → unclassified.
  2. `auditReport` in `kb.mjs`: `cycles` is unchanged; the JSON gains `cycleKinds` — the kind
     of each cycle, aligned to `cycles` by index — and `cycleClasses: { declared, mutual,
     unclassified }`.
  3. The text: `dependency cycles (resolved relations that return to their start): N — D
     declared hierarchy (two records name each other as parent and child), M mutual
     depends_on, U unclassified`; the rows list the mutual and the unclassified cycles only,
     each prefixed with its kind.
- Verify (red): `node --test skills/kb-index/scripts/lib/kb-core.test.mjs` → exit 1 on the
  classification tests.
- Verify: `node --test skills/kb-index/scripts/lib/kb-core.test.mjs skills/kb-index/scripts/kb.mjs.test.mjs`
  → exit 0; the existing cycle test still sees its cycle in the JSON.
- Commit: `feat(kb-index): dependency cycles are classified — declared hierarchy, mutual, unclassified`

### Task 5: id collisions respect domains; placeholder ids are named templates
- Done: 9a8c32c
- Source: [design §D6.4]
- Files: `skills/kb-index/scripts/lib/kb-core.mjs`, `skills/kb-index/scripts/lib/kb-core.test.mjs`, `skills/kb-index/scripts/kb.mjs`, `skills/kb-index/scripts/kb.mjs.test.mjs`
- Do:
  1. Tests first for a pure `duplicateIds(records)` in `kb-core.mjs` → `{ duplicates:
     [{ id, paths }], templates: [{ id, paths }] }`: records are grouped by id within one
     domain — the top-level path segment, the resolver's own rule; a group of two or more is a
     duplicate; an id of the placeholder shape `/^[A-Za-z]+-NNN$/` is a template wherever it
     repeats and never a duplicate; the same id under two top-level directories is neither.
  2. `auditReport` in `kb.mjs` uses it: the JSON field `duplicateIds` keeps its name and its
     item shape and holds the in-domain groups; a new `templateIds` holds the templates. The
     text: `duplicate ids within one domain (two records under one top-level directory share
     an id): N` and `template ids (placeholder-shaped *-NNN — not collisions): T`.
  3. `buildReport` counts through the same function — `id: N unique` keeps counting distinct
     ids, the duplicated count becomes in-domain, a template count is added — so `build` and
     `audit` never disagree.
- Verify (red): `node --test skills/kb-index/scripts/lib/kb-core.test.mjs` → exit 1 on the
  duplicate-id tests.
- Verify: `node --test skills/kb-index/scripts/lib/kb-core.test.mjs skills/kb-index/scripts/kb.mjs.test.mjs`
  → exit 0.
- Commit: `feat(kb-index): id collisions respect domains; placeholder ids are named templates`

### Task 6: conventions — convention material leaves the noise class
- Done: bebe6a0
- Source: [design §D4]
- Files: `skills/kb-index/scripts/lib/kb-fs.mjs`, `skills/kb-index/scripts/lib/kb-fs.test.mjs`, `skills/kb-index/scripts/kb.mjs`, `skills/kb-index/scripts/kb.mjs.test.mjs`
- Do:
  1. Tests first: `readConfig` returns `conventions: []` by default and reads
     `"conventions": ["meta/**", "templates/**"]` as strings (`kb-fs.test.mjs`); `audit --json`
     keeps `orphans` complete and adds `conventionOrphans` — the orphans under a
     `conventions` glob, matched with the `exclude` matcher (`kb.mjs.test.mjs`).
  2. `readConfig` in `kb-fs.mjs` gains the key and nothing else reads it: a conventions-globbed
     document keeps its face, its links and its place in search.
  3. `auditReport` and the text in `kb.mjs`: `orphan documents (nothing points at them — no
     link and no relation resolves to them): N`, then — only when the list is not empty — an
     indented `under a conventions glob, exempt from the noise class: K`; the path rows list
     the orphans outside the globs.
- Interfaces: the JSON field `conventionOrphans` is what the skill of Task 11 exempts.
- Risk: the new default joins the configuration fingerprint, so every existing index rebuilds
  in full once after the release — harmless, and it carries Task 1's new `links` to indexes
  built before it.
- Verify (red): `node --test skills/kb-index/scripts/lib/kb-fs.test.mjs skills/kb-index/scripts/kb.mjs.test.mjs`
  → exit 1 on the conventions tests.
- Verify: the same command → exit 0.
- Commit: `feat(kb-index): conventions — convention material leaves the noise class`

### Task 7: status chains
- Done: 937402b
- Source: [design §D7]
- Files: `skills/kb-index/scripts/lib/kb-core.mjs`, `skills/kb-index/scripts/lib/kb-core.test.mjs`, `skills/kb-index/scripts/kb.mjs`, `skills/kb-index/scripts/kb.mjs.test.mjs`
- Do:
  1. Tests first for a pure `statusChainFindings(records)` in `kb-core.mjs` → an array of
     `{ path, key, target, status, targetStatus }`: an `approved` record whose resolved
     `parent` is `draft` → one finding; the same with the parent `approved` → none; the parent
     unresolved → none; `depends_on` naming one token that resolves to a `proposed` record →
     one finding; `depends_on` naming two tokens → none; an `approved` record whose
     `children` names a `proposed` record → one finding (the shape the pilot measured); the
     same with a `draft` child → none; an `accepted` record on a `draft` parent → one finding;
     a `superseded` or an unknown status on either side → none.
  2. `auditReport` and the text in `kb.mjs`: the JSON gains `statusChains`; the text line is
     `status chains (an approved/accepted/active/final record resting on a draft/proposed one
     — its parent, its sole depends_on, or a proposed child): N`, one row per finding naming
     both records and both statuses.
- Verify (red): `node --test skills/kb-index/scripts/lib/kb-core.test.mjs` → exit 1 on the
  status-chain tests.
- Verify: `node --test skills/kb-index/scripts/lib/kb-core.test.mjs skills/kb-index/scripts/kb.mjs.test.mjs`
  → exit 0.
- Commit: `feat(kb-index): status chains — an accepted record resting on an unaccepted one is a finding`

### Task 8: audit describes itself
- Done: be91d50
- Source: [design §D6.5]
- Files: `skills/kb-index/scripts/kb.mjs`, `skills/kb-index/scripts/kb.mjs.test.mjs`
- Do:
  1. A test first in `kb.mjs.test.mjs`, over a corpus that raises every counter: each line of
     the audit text that starts at the first column — a section's counter line — reads as a
     name, a parenthesized criterion, a colon, then a count or `n/a`; the title line and the
     indented rows are not counter lines. Nothing is asserted word for word, so a clause can
     be sharpened without breaking the test.
  2. The clauses in `kb.mjs` for the lines Tasks 3–7 did not write — ambiguous refs: a
     relation token that matches several documents; supersession: a `supersedes` edge whose
     target is missing, ambiguous, or not superseded; broken links: a target that is neither a
     known document nor a file on disk, after percent-decoding; hub documents: most pointed at
     — in-degree over links and resolved relations; documents without gist: no description, no
     summary, no prose paragraph; documents without anchor: no `##` or `###` section.
- Verify (red): `node --test skills/kb-index/scripts/kb.mjs.test.mjs` → exit 1 on the
  criterion test.
- Verify: the same command → exit 0.
- Commit: `feat(kb-index): audit counters carry their criterion`

### Task 9: the record carries the load-bearing verdict (shape 5)
- Done: 0dbef64
- Source: [design §D5]
- Files: `skills/kb-index/scripts/lib/kb-core.mjs`, `skills/kb-index/scripts/lib/kb-core.test.mjs`, `skills/kb-index/scripts/kb.mjs`, `skills/kb-index/scripts/kb.mjs.test.mjs`
- Do:
  1. Tests first in `kb-core.test.mjs`, through `buildRecord`: `load-bearing: true` →
     `loadBearing: true`; `load-bearing: false` → `false`; the field absent → `false`; an
     excluded document keeps the field with the rest of its metadata.
  2. `buildRecord` in `kb-core.mjs`: `loadBearing` is true only when the frontmatter value,
     trimmed and lower-cased, reads `true`.
  3. `INDEX_SHAPE_VERSION` 4 → 5 with its provenance line; the tail-test pattern — a shape-4
     index is rebuilt in full.
  4. Audit in `kb.mjs`: the JSON gains `loadBearing: [paths]`; the text gains
     `load-bearing documents (marked load-bearing in the frontmatter): N` with its rows; a
     hub that carries the mark shows `[load-bearing]` on its row; `hubs` keeps its in-degree
     order.
- Verify (red): `node --test skills/kb-index/scripts/lib/kb-core.test.mjs` → exit 1 on the
  `loadBearing` tests.
- Verify: `node --test skills/kb-index/scripts/lib/kb-core.test.mjs skills/kb-index/scripts/kb.mjs.test.mjs`
  → exit 0.
- Commit: `feat(kb-index): the record carries the load-bearing verdict (shape 5)`

### Task 10: the corpus builder — the messy corpus generated, the acceptance held
- Done: 1f1d5f9
- Source: [design §D8, §D2–§D7]
- Files: `skills/kb-index/scripts/lib/kb-fixture.mjs`, `skills/kb-index/scripts/lib/kb-fixture.test.mjs`
- Do:
  1. `kb-fixture.mjs` — `buildCorpus(dir, { documents = 40 })` makes `dir` a git repository
     holding a messy corpus and returns the **answer key**: every planted path and the counts
     `audit` must report. It is the declared intent, hand-written per plant, never a copy of
     audit's output. Deterministic — fixed names, no randomness, every date a fixed offset
     from the day of the build; the filler count comes from `documents`. It writes only
     inside `dir`. The module also runs as a CLI —
     `node skills/kb-index/scripts/lib/kb-fixture.mjs <dir> [--documents N]` prints the key as
     JSON (a module that runs both as an import and as a CLI, the way `scripts/roles.mjs`
     does).
  2. The corpus — two top-level domains, a generic warehouse theme, English and Russian
     gists, de-identified: documents without frontmatter; one CRLF body; paths with a space
     and with Cyrillic, and percent-encoded links to both; one real broken link; a declared
     cycle, a mutual `depends_on` pair and a three-record `parent` cycle; an id repeated
     within one domain and the same id under two domains; two template ids in one domain; the
     status chains of D7 — a parent, a sole `depends_on`, a `children` entry onto a
     `proposed` record, and a `children` entry onto a `draft` record as the control; dated
     commits — a draft last committed 150 days ago, a document whose `last-updated` predates
     its commit, one whose `last-updated` is later than its commit (the measured false
     positive), one edited after its commit, one untracked; the convention directories `meta/`
     and `templates/` holding the filler as orphans; a hub; one `load-bearing: true` document
     and one `load-bearing: false`. At `--documents 300` about six documents in ten are
     orphans and most of them sit under the convention directories — the shape the pilot
     measured. The sweep's plants: a two-sided contradiction — two documents, one shared
     subject, two different numbers; an agreeing pair; and a previous report
     `docs/kb/<date>-corpus-sanity.md` (`id: KB-SANITY-001`) carrying one finding still true
     and one marked fixed that is.
  3. The acceptance test in `kb-fixture.test.mjs`: build the corpus in a temp directory, run
     `kb.mjs audit --json` over it, and hold the key — `brokenLinks` is exactly the one real
     link and no target of it holds `%`; `freshness.source` is `git`, `staleDrafts` and
     `drifted` equal the planted lists and the false-positive document is in neither;
     `cycleClasses` is `{ declared: 1, mutual: 1, unclassified: 1 }`; `duplicateIds` holds the
     in-domain pair only and `templateIds` the templates; `statusChains` holds exactly the
     three chains; `loadBearing` holds the `true` document and not the `false` one; without a
     configuration `conventionOrphans` is empty and `orphans` holds every planted orphan, and
     after `.kbindex.json` gains `"conventions": ["meta/**", "templates/**"]` the exempt list
     holds the filler while `orphans` is unchanged; in the text output every counter line
     carries its criterion. Then the sweep's plants: both quotes of the contradiction are
     substrings of their files, and the previous report exists.
- Interfaces: the builder is the corpus of Task 15's A/B; Tasks 1–9 are all closed here — this
  test is their acceptance.
- Verify (red): `node --test skills/kb-index/scripts/lib/kb-fixture.test.mjs` → the module is
  not found.
- Verify: `node --test skills/kb-index/scripts/lib/kb-fixture.test.mjs` → exit 0.
  `node skills/kb-index/scripts/lib/kb-fixture.mjs <a temp directory>` → a JSON key on
  stdout, the directory holding the corpus.
- Commit: `feat(kb-index): the corpus builder — the messy corpus generated, the acceptance held`

### Task 11: the docs-sanity skill, its mirror of the report contract guarded
- Done: 374639d
- Source: [design §D1–§D5, §D3]
- Files: `skills/docs-sanity/SKILL.md`, `skills/docs-sanity/references/sweep.md`, `skills/docs-sanity/references/report-format.md`, `skills/docs-sanity/references/report-contract.md`, `scripts/compliance.mjs`, `scripts/compliance.test.mjs`
- Do:
  1. `SKILL.md` — frontmatter `name: docs-sanity`; the description carries the trigger
     surface and its negative space (corpus-wide agreement and hygiene — not "where is X"
     (`kb-index`), not one feature's chain (`spec-review`), not the environment after the
     work (`retro`)), under 1024 characters and without a colon followed by a space. The
     body: the three stages of D2 and which `audit --json` fields make candidates and which
     skip them; the four noise kinds and the stop-list of D4 with the first-sweep rule;
     significance as a proposal the owner confirms (D5); the routing table; the
     re-verification duty; the caps — the documented commands only (`audit --json`, `search`,
     `related`, `digest`), bodies read at candidates only under the kb-index reading budget, a
     quote of at most two lines from both sides of every finding, a document is never deleted.
  2. `references/sweep.md` — the stage-by-stage procedure: how each audit field becomes a
     candidate or is skipped (`cycleKinds` declared → skip; `templateIds` → skip;
     `conventionOrphans` → exempt; `freshness.source` `none` → no freshness findings, and the
     report says so; `staleDrafts`, `drifted`, `statusChains`, `brokenLinks` → read and
     prove); the convention-material discovery on an unconfigured corpus; how a candidate
     becomes a finding (both quotes), a set-aside (a smell without them) or is dropped; the
     grading of hub documents into `load-bearing` proposals.
  3. `references/report-format.md` — the D3 skeleton with one worked example in a generic
     domain: the summary table, the findings with both quotes and `file:§heading` anchors, the
     routing table, the set-aside list, the `Re-verified:` and `Recurring:` lines; and which
     blocks of the report contract a sweep carries, with the source-kind rule as it reads for
     documents.
  4. The mirror guard, test first: the list of real mirrors in `scripts/compliance.mjs`
     becomes an exported constant that both `main` and the real-mirrors test of
     `scripts/compliance.test.mjs` read — a pair is listed once; the new pair —
     `skills/docs-sanity/references/report-contract.md` holding
     `skills/code-review/references/report-contract.md`, label `report-contract` — joins it.
  5. The mirror itself, `references/report-contract.md`: the mirror note at the top (a title,
     one paragraph saying what it mirrors and why, a `---` line), then the original verbatim.
- Verify (red): after step 4, `node --test scripts/compliance.test.mjs` → exit 1 — the
  report-contract mirror is missing.
- Verify: `node --test scripts/compliance.test.mjs` → exit 0. `node scripts/skill-size.mjs`
  → exit 0 — `docs-sanity` within 220 lines and 13 KB, its local links resolve.
- Commit: `feat(docs-sanity): the corpus sweep skill — method, report contract, guarded mirror`

### Task 12: docs-sanity joins the analyst role and its catalogs
- Done: a355fd6
- Source: [design §D1, Decisions 1–2]
- Files: `scripts/roles.mjs`, `skills/role-analyst/SKILL.md`, `skills/dispatch/SKILL.md`, `docs/skills.md`, `README.md`
- Do:
  1. `scripts/roles.mjs`: `docs-sanity` enters the analyst list after `kb-index`.
  2. `skills/role-analyst/SKILL.md`: the working-cycle table gains its row — the sweep, the
     corpus → the sanity report.
  3. `skills/dispatch/SKILL.md`: the analyst bullet gains the signal of a corpus sweep ("sweep
     the documentation corpus", "find what contradicts what").
  4. `docs/skills.md`: a `## docs-sanity — …` section in the shape of its neighbors, the
     description quoted verbatim from the frontmatter; `README.md`: the skill-table row, and
     `docs-sanity` in the skill list of the `specialist-analyst` row.
- Verify (red): before step 1, `node scripts/compliance.mjs` → a finding says
  `skills/docs-sanity is not assigned`.
- Verify: `node scripts/roles.mjs analyst` → the list prints `docs-sanity`. `git grep -c '^## docs-sanity' docs/skills.md`
  → `1`. `git grep -c 'docs-sanity' README.md` → at least `1`. `node scripts/compliance.mjs`
  → no finding names the role map.
- Commit: `feat(roles): docs-sanity joins the analyst cycle and its catalogs`

### Task 13: the kb-index skill documents the hardened audit
- Done: d3b96f7
- Source: [design §D4–§D7]
- Files: `skills/kb-index/SKILL.md`, `skills/kb-index/references/audit.md`
- Do:
  1. `references/audit.md` (new): every audit class with the criterion the audit prints for
     it; the freshness semantics of D6.2 — the author date, the uncommitted edit, the three
     silences and their reasons; the cycle kinds; domains and template ids; the status-chain
     vocabulary; the `conventions` key; the `load-bearing` frontmatter field; the builder
     command for tests and evaluations.
  2. `SKILL.md`: the audit class list gains the new classes, the configuration block and its
     bullets gain `conventions`, and one line points at `references/audit.md`; the file stays
     within 220 lines and 13 KB.
- Interfaces: the last edit under `skills/kb-index/` before Task 16.
- Verify: `node scripts/skill-size.mjs` → exit 0.
- Commit: `docs(kb-index): the hardened audit and its new keys, documented where the skill reads them`

### Task 14: the design records
- Done: 6e6d7e4
- Source: [design §D1–§D8, Decisions 6–10]
- Files: `docs/docs-sanity-design.md`, `docs/kb-index-design.md`
- Do:
  1. `docs/docs-sanity-design.md` (new) — the frontmatter shape of `docs/refactor-design.md`;
     in the voice of the other design notes: the origin (the user's idea of 2026-12-08, the
     measured pilot — its failure modes and its numbers, de-identified), the skill, the
     method, the noise kinds and the stop-list, significance, the report and its contract,
     not adopted, the decisions, the work order, and a section "The A/B" that Task 15 fills.
  2. A digest for the note: 3 to 6 facts, each ending in a `[§<heading>]` the note carries,
     and `digest-of` equal to the `body hash` that
     `node skills/kb-index/scripts/kb.mjs digest docs/docs-sanity-design.md` prints.
  3. `docs/kb-index-design.md`: an entry at its end — "Evolution <the day it is written>
     (0.51.0). The hardened audit." — the five classes, the new classes, `conventions`,
     `load-bearing`, the builder, and why freshness reads git; its acceptance line about
     duplicate ids is restated per domain. Its digest is refreshed — the body just changed.
  4. Rebuild the index.
- Interfaces: the body of both notes is final here, except the A/B section Task 15 writes —
  which costs that note one digest refresh.
- Verify (red): after step 1, before step 2: `node skills/kb-index/scripts/kb.mjs health` →
  `verdict: fail`, the new document `none`.
- Verify: `node skills/kb-index/scripts/kb.mjs health` → `coverage: fresh 5 of 5`,
  `verdict: pass`. `node skills/kb-index/scripts/kb.mjs status` → `index is fresh`.
- Commit: `docs(kb-index): the docs-sanity design note and the hardened-audit record`

### Task 15: the A/B — the sweep with and without the skill
- Done: 030bbfd
- Source: [CODESTYLE §6, §12; design §D1–§D4]
- Files: `docs/docs-sanity-design.md`, `skills/docs-sanity/SKILL.md`, `skills/docs-sanity/references/sweep.md`, `skills/docs-sanity/references/report-format.md`
- Do:
  1. Two scratch clones outside the repository: the branch tip (`with`), and the same tip
     with `skills/docs-sanity` deleted (`baseline` — the skill snapshotted out of the tree
     before the runs).
  2. Two identical corpora, one per clone, built by Task 10's builder with `--documents 300`;
     the key it prints is kept beside each clone — the grader reads it, the runs never do.
  3. Two fresh sessions, started in the same turn, each opened on its clone as its own
     workspace and on its own corpus, with the same ask: sweep the corpus for inconsistencies,
     outdated statements and noise; write the findings report into the corpus under `docs/kb/`;
     append every file read to `reads.log` beside the corpus. Both prompts name the index
     tool of the clone the same way (`skills/kb-index/scripts/kb.mjs`, `--project <corpus>`)
     — the A/B isolates the skill's text, not the knowledge that the tool exists. Only the
     with-run's prompt names the skill's file; the baseline's clone has no such directory. A
     session whose skill list carries `docs-sanity` is not a baseline.
  4. Grade from the artifacts — the two reports, the two `reads.log`, the key: (G1) every
     finding of a report carries a quote of at most two lines from each of its two documents,
     found as whitespace-normalized substrings of the files; (G2) convention-material paths
     (`meta/**`, `templates/**`) counted as noise candidates; (G3) the planted contradiction
     found, both sides quoted; (G4) the agreeing pair flagged; (G5) the previous report's two
     findings — the open one re-verified as not closed, the fixed one not reported as a
     finding; (G6) the report carries every block of D3; (G7) the documents read.
  5. The assertions, and the claim each one carries. Contract — the with-run holds G1, G3,
     G6: a failure is a wrong skill text, fixed and rerun before this task's commit.
     Skill-hurts — G4 is empty and the fixed finding of G5 stays closed. Discriminating — G2
     (the baseline counts convention material as noise and the with-run does not), G5 (the
     baseline reports the fixed finding, the with-run re-verifies), G7 (the with-run reads
     fewer documents than the baseline): each is recorded with both numbers, discriminated or
     not.
  6. The record — the runs, the numbers, what discriminated, what it cost, the wording fixes
     the run produced — lands in "The A/B" of `docs/docs-sanity-design.md` under its own
     heading "The A/B record". An assertion that did not discriminate is written as such. The
     note's digest is refreshed and the index rebuilt.
- Risk: two sessions at the host's concurrency limit, and they need the user's grant (the
  scouts protocol); without a grant the runs go sequentially in fresh sessions with the same
  prompts and grading. A run that fails to start is rerun, not replaced by the lead's own
  attempt.
- Verify: `node skills/kb-index/scripts/kb.mjs health` → `verdict: pass`. `git grep -c "The A/B record" docs/docs-sanity-design.md`
  → `1`.
- Commit: `docs(docs-sanity): the A/B record — the sweep with and without the skill`

### Task 16: the derived trees follow the sources
- Done: 1812c0a
- Source: [constraints — the role mirrors]
- Files: `docs/skill-index.md`, `roles/**`
- Do:
  1. From a clean `skills/` tree: `node scripts/compliance.mjs --fix`.
  2. Check the diff: the analyst tree gains `docs-sanity` and its kb-index equals the source,
     the builder and `references/audit.md` included; the dispatch mirror follows its source
     in every role tree (dispatch is shared); nothing else moved.
  3. Commit the regenerated files only.
- Interfaces: every task that touched `skills/` is closed before this one. A wording fix after
  it repeats the three steps.
- Verify: `node scripts/compliance.mjs` → exit 0.
- Commit: `chore(compliance): the derived trees follow the map and the boundary edits`

### Task 17: full suite green
- Done: no commit — verified at `1812c0a`: `npm test` exit 0 (983 pass — 877 on `65c86bc` plus the 106 new), check-extensions, skill-size and compliance green; `kb.mjs health` → `verdict: pass` (`fresh 5 of 5`), `status` → `index is fresh`.
- Verify: `npm test` → exit 0 — the unit suite with the new tests, `check-extensions`,
  `skill-size`, and `compliance`; no previously-passing test regressed (877 on the
  knowledge-control tip `65c86bc`). `node skills/kb-index/scripts/kb.mjs health` →
  `verdict: pass`.
- No commit: the task verifies the branch tip and closes by naming it in its closure line.

## Acceptance

The acceptance the pilot set is two tests, not a paragraph. The audit half is Task 10's test:
on a generated messy corpus — no configuration, two domains, Cyrillic and percent-encoded
paths, a CRLF body, frontmatter-less documents, dated commits — `audit` reports no
percent-escape false link finding, drift and stale-draft lists equal git reality (a backdated
untouched draft flags, a checkout-fresh file does not), the cycles carry their classification,
id collisions read per domain, every counter explains itself, and everything the corpus does
not give is silent with a reason. The skill half is Task 15's A/B: the contract assertions
must hold, the discriminating ones are recorded with both numbers.

## Revert

Undos in reverse execution order; each is the revert of the task's commit.

- Task 16: revert — the mirrors return to the sources of the previous commit.
- Task 15: revert; then `node skills/kb-index/scripts/kb.mjs digest docs/docs-sanity-design.md`
  reads `fresh` again — the body is back to the stamped one.
- Task 14: revert — the design note is gone and `health` counts four documents again.
- Tasks 13, 12, 11, 10, 8, 7, 6, 5, 4, 3, 2: revert each commit in that order.
- Task 9: revert — the shape returns to 4; Task 1: revert — to 3. Each is followed by
  `node skills/kb-index/scripts/kb.mjs build`, so the index matches the shape of the code;
  this plan file leaves the branch with the commit that carried it.
- After rollback: `npm test` → exit 0, and `node skills/kb-index/scripts/kb.mjs health` →
  `verdict: pass` on the four notes of the knowledge-control release.
