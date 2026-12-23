# Arch review: the docs-sanity plan — design conformance before Task 1

Plan under review: `docs/plans/2026-12-08-docs-sanity-specialist.md` (draft, untracked) —
Design D1–D8, Decisions, Review focus, Tasks 1–10 — read against the
`feat/knowledge-control` tip `65c86bc`: the code the tasks edit
(`skills/kb-index/scripts/lib/kb-core.mjs`, `lib/kb-fs.mjs`, `kb.mjs` and their tests),
`scripts/compliance.mjs`, `hooks/lib/spec-core.mjs`, CODESTYLE.md, and the precedent plan
`docs/plans/2026-12-07-knowledge-control-specialist.md` (the repository's one executed plan
of this size and shape).

No system spec and no decision record exist for the feature — the plan says so, and
`docs/decisions/` holds one untracked record on another topic — so `check-contracts.mjs`
had no spec to run over. The Design section is walked as the contract; the pilot
measurements the plan cites are its evidence base.

Evidence, all run live and read-only towards the repository:

- a scratch probe outside the repository (the OS temp directory): imported the live
  `kb-core.mjs`; built a throw-away git repository with a Cyrillic path, a spaced path, a
  path holding `%`, backdated commits and an amend; measured `spawnSync`'s default output
  budget;
- the pilot corpus's already-built index (1083 records), read through the live
  `dependencyCycles` and by a hand-run of the plan's D6.3 and D7 rules; the frontmatter of
  the two records behind the pilot's status-chain finding;
- `git log` path printing from a subdirectory of this repository; `compliance.mjs`'s
  checks traced by hand against the plan's task order.

**Outcome of walk 1: three blockers open** — they returned the plan to `implementation-plan`
for restatement; whether to execute anyway was the user's call. Eight findings were worth
fixing, five were notes. The direction held: the five measured audit failure classes are real and the plan addresses each where it lives; the cycle rule of
D6.3 classifies all 16 cycles of the pilot corpus as declared hierarchy; "Not adopted" is
sound and matches the repository's doctrine; the decisions taken by default are consistent
with `scripts/roles.mjs` and `docs/kb-index-design.md`.

**Re-walk after the restatement (2026-12-08).** The plan was restated the same day (17
tasks) and re-walked: every finding of walk 1 traces to a Design item or a task step of the
new text (the table under "Re-walk"). The restatement surfaced three notes of its own; they
were fixed in place before this line was written. **Converged: walk 3** — the re-read of the
fixed spots, the gate's own parse of the plan, and a cross-check of every task-number
reference add nothing. One caveat on independence: walks 2 and 3 were read by the agent that
restated the plan; `spec-review` on the branch is the independent pass.

Adversarial pass: no scouts were granted, so each blocker's case was re-derived once from
its cited evidence — all three `unrefuted`.

Re-verified: 16 closed, 0 not closed, 0 regressions — against the restated plan; the first
walk had no predecessor. The four sibling reports in `docs/specs/` were swept for
overlapping scenarios: none.

## Findings

| # | location | class | severity | source |
|---|----------|-------|----------|--------|
| A1 | plan:255 (Task 7) | wrong instruction | blocker | `kb-core.mjs:143–152`, probe |
| A2 | plan:195–202 (Task 2) | under-specified at silent-failure points | blocker | probe, `kb-fs.mjs:31–64` |
| A3 | plan:123–128, 243–248 (D7, Task 6) | claim contradicted by its evidence | blocker | pilot records, index walk |
| A4 | plan:200–203 (Task 2 tests) | non-discriminating tests | worth fixing | `kb.mjs.test.mjs`, precedent plan |
| A5 | plan:183–187 (Task 1) | scope and shape left to the executor | worth fixing | `kb-core.mjs:442–473, 526`, probe |
| A6 | plan:210–214 (Task 3) | JSON contract, rule precision | worth fixing | `kb-core.mjs:1598–1640` |
| A7 | plan:222–228 (Task 4) | location, field names, disagreement | worth fixing | `kb.mjs:250–262, 699–707` |
| A8 | plan:265–270 (Task 8) | a contract restated more weakly | worth fixing | `report-contract.md`, `compliance.mjs:507–525` |
| A9 | plan:271–276, 293–301 (Tasks 8, 10) | unprecedented artifact; A/B isolation and scale | worth fixing | CODESTYLE §6, `git ls-files` |
| A10 | plan:17, Tasks 3–10 | execution contract | worth fixing | `compliance.mjs:493, 581–640`, precedent plan |
| A11 | plan:282–287 (Task 9) | documented contract left stale | worth fixing | `skills/kb-index/SKILL.md:177–209`, `05e95a9` |
| N1 | plan:101, 256 (D5, Task 7) | hub ordering, field name | note | `kb-core.mjs:1650` |
| N2 | plan:243–248 (Task 6) | test files, count semantics | note | `kb.mjs.test.mjs` |
| N3 | plan:292 (Task 10) | placeholder, absent directory | note | plan-format |
| N4 | plan:14 | `- Branch:` is not a line | note | plan-format:22 |
| N5 | plan file | sits untracked beside another plan | note | `spec-core.mjs:308–316` |

### A1 — Task 7's formula marks `load-bearing: false` as load-bearing (blocker)

What diverges: the task instructs `load: Boolean(data["load-bearing"])`. The frontmatter
parser returns strings (`kb-core.mjs:152` — `map[key] = unquote(rest)`), and `Boolean("false")`
is `true` (probe: `typeof string "false" -> Boolean() true`).

Trigger scenario: an owner writes `load-bearing: false` to record a negative verdict — the
very case the opt-in field exists for — and audit orders the document as load-bearing.

Why the task cannot see it: the listed tests are "with the field → `true`, without →
`false`"; both pass with the bug in place.

Cheapest way back: `load: String(data["load-bearing"] ?? "").toLowerCase() === "true"` and a
third test — `load-bearing: false` → `load: false`.

### A2 — the git-date helper returns a wrong answer silently on ordinary repositories (blocker)

What diverges: Task 2 names one batched `git log` walk, posix paths, an empty map on
failure, and an mtime fallback. At four points a literal implementation passes the task's
own tests and is wrong in the field:

1. **Path base.** `git log --name-only` prints repository-root-relative paths when run
   from a subdirectory (live: `skills/kb-index/scripts/kb.mjs` from
   `skills/kb-index/scripts`), while the records are project-relative — `gitMarkdownFiles`
   runs `git ls-files` with the project as its working directory (`kb-fs.mjs:46–64`). For a
   project that is a subdirectory of its repository every lookup misses, every path falls
   back to mtime, and nothing says so. Needs `--relative` and a `-- .` pathspec.
2. **Non-ASCII paths.** Under the default `core.quotepath` git octal-quotes them
   (`"docs/\321\200…/…md"`, live), so a newline-split walk never dates a Cyrillic document
   — the D8 case. Needs `-z`, as `gitMarkdownFiles` already does.
3. **Output budget.** `spawnSync` stops its child at 1 MiB of stdout (live: 2 MiB →
   `ENOBUFS`, status null). This repository's whole walk is 61 KB for 191 commits; a
   documentation repository of a few thousand commits crosses the limit, the walk "fails",
   the map is empty, and the measured 251 false positives return under a legend that still
   says "git commit date". `maxBuffer` must be set explicitly. For the same reason the
   promised early exit ("when every requested path is seen") does not exist under
   `spawnSync` — the child runs to completion and Node buffers all of it; D8 should state
   the real cost (one spawn, one whole-history walk bounded by `-- .`).
4. **Which date.** Not named. An amend or a rebase moves the committer date to today and
   keeps the author date (live: `2020-01-01 | 2026-12-08`); the committer date would flag
   every document a rebase carried. The predicate wants the author date (`%as`).

Unspecified, and each one is a place the executor must halt and ask: a body edited but not
committed (unflagged until the commit; a draft touched but uncommitted stays "stale");
a shallow clone (CI's default — every file gets the same date); a path with no commit of
its own (untracked — the fallback must be per path, not per repository); a tree with no
`.git` at all, where falling back to mtime reproduces the measured false positive on
exactly the fresh-archive case — D8 asks such a capability to degrade to silence, not to
the old wrong answer.

Cheapest way back: write the command into the task — `git log --format=%x00%as --name-only
-z --relative -- .`, `maxBuffer` explicit, author date, per-path fallback — rule the
dirty-worktree and shallow-clone behavior (silence is the D8-consistent answer for both),
and add tests for the subdirectory project and the Cyrillic path.

### A3 — D7 does not catch the pilot case it claims to catch (blocker)

What diverges: D7 says the new class "catches the inverted approval chain measured in the
pilot (product spec accepted, its formula-carrying design record still proposed)". The
predicate reads the accepted record's own `parent` and its sole `depends_on`. In the
measured records the edge is declared from the other side: the approved requirement record
carries `children: [<design record>]`, and the design record (`status: proposed`) carries
neither `parent` nor `depends_on`.

Trigger scenario: the predicate run by hand over the pilot index reports three status chains
(three approved requirement records whose parent requirement is `draft`) and none of the
measured ones — two approved records whose declared child is the `proposed` design record.
The report's own example would survive the feature built for it.

Vocabulary, same walk: the corpus's statuses are `draft` 169, `done` 53, `approved` 12,
`implemented` 8, `proposed` 7 and eight more values (`accepted`, `final`, `resolved`,
`open`, `review`, `living`, `converged`, `active`). D7's accepted set {`approved`,
`active`} covers 13 of 268 status-bearing records; `accepted` — the accepted state of the
repository's own ADR lifecycle (`skills/adr/SKILL.md:72`) — is not in it. One value also
carries a trailing frontmatter comment inside it, which an exact match never sees.

Cheapest way back: decide one of two — (a) extend D7: an accepted record whose declared
child is `proposed` is a finding (the measured shape, deterministic — a `draft` child stays
the pipeline's normal state), add `accepted` to the accepted set, and test the
children-declared edge; or (b) restate the claim to what the predicate covers and give the
child direction to the sweep as a judgment step in Task 8. Either way D6.5 prints the
literal status sets the class uses.

### A4 — Task 2's tests cannot go red (worth fixing)

The three listed assertions all hold under today's mtime predicate: a draft committed
today with a backdated `last-updated` is flagged by mtime as well; touching the file
without committing changes nothing under either predicate; a repository with no history
yields today's result, which *is* the fallback. The two behaviors the task exists for are
not in the list — a commit older than `last-updated` with a fresh mtime (today's false
positive, must not flag) and a draft committed months ago with a fresh mtime (today's
false negative, must flag). Both need a commit whose date is not today: `GIT_AUTHOR_DATE`
and `GIT_COMMITTER_DATE` in the commit's environment.

Not captured, and without precedent: `kb.mjs.test.mjs` builds no git repository at all
(its projects are plain temp directories, so `listMarkdownFiles` walks the file system),
and no test in the repository sets a commit date. The real-git precedent the plan cites
(`hooks/lib/codestyle-reminder.test.mjs`) does not date its commits.

Cheapest way back: add the two dated cases, name the env mechanism, and add the
`git init` helper to the test file on the Files line.

### A5 — Task 1 leaves the decode's place and the shape number to the executor (worth fixing)

`brokenLinks` is a wrapper over `linkTargets`, which `extractLinks` shares
(`kb-core.mjs:442–473`). Deciding "decode only before the broken check" hides the false
positives and leaves the graph blind: today a `%20` target and a percent-encoded Cyrillic
target are both reported broken and absent from `links` (probe) — the same links inflate
the orphan count and thin the hubs. The decoded target that matches a known path must
become a resolved link.

`links` is a stored record field reused by the incremental build (`kb.mjs:171`), so on
every existing index the fix lands on the broken-link half only (audit re-reads documents)
until a full rebuild. The shape constant exists for this — its comment lists the stop-word
filter, an algorithm change, as a bump reason (`kb-core.mjs:943`). Ruling needed: Task 1
bumps 3 → 4 and Task 7 bumps 4 → 5, or the plan says in writing why not. (Task 4's new
config default changes the fingerprint and would flush the index by accident, three tasks
later — not a reason to skip the ruling.)

Two smaller gaps in the same task: "byte-wise" has two readings — per-escape
`String.fromCharCode` turns `%D0%9C` into two Latin-1 characters and silently misses the
Cyrillic file; consecutive escapes must be decoded as one UTF-8 sequence, and the test
list holds no Cyrillic case. And "a literal `%` file name survives" needs the rule
`known(raw) || known(decoded)`: a file literally named `a%20b.md`, linked as written, is
broken under decode-first.

### A6 — Task 3: the JSON contract and the rule's precision (worth fixing)

`audit --json` returns `cycles` as arrays of paths; "returns cycles with an edge
classification" changes that field's shape — against the plan's own "fields are added,
none renamed", and Task 8's skill is a consumer of `audit --json`. Keep `cycles`, add the
class beside it. D6.3's output line names two buckets while the task defines three classes
— `mutual` has none. And "all of whose edges are `parent`/`children` (either direction)"
also matches a three-record cycle of `parent` edges and a pair where both records claim
each other as parent; neither is a declared hierarchy. The measured target is exact —
all 16 pilot cycles are two records with one `children` and one `parent` edge — so the
rule can be that, with a three-record test in the list.

### A7 — Task 4: location, names, and two reports that would disagree (worth fixing)

`duplicateIds` is not a core function; the grouping is inline in `auditReport`
(`kb.mjs:699–707`), and `buildReport` keeps its own global count (`kb.mjs:250–262`) —
after the task `build` and `audit` would disagree about duplicated ids, and the design
record's acceptance line ("audit finds the same 28 duplicate ids") goes stale unless the
Evolution entry restates it. "Orphan and noise counts exclude conventions-globbed paths"
names no field: `orphans` is a structural fact and should stay whole, with a second
counter for the exemption — if `orphans` itself shrinks, a wrong glob silently hides real
orphans, the opposite of the Review-focus item. The `*-NNN` placeholder shape is not
given as a pattern. Adding `conventions: []` to the config defaults changes the
fingerprint (`kb.mjs:149`) — one full rebuild of every existing index after release;
harmless, and worth a sentence.

The larger gap is the first sweep: on a corpus without `.kbindex.json` — the pilot, where
about half the orphans were convention material, and D8's acceptance case — there is no
exemption at all. Task 8 should say that the skill identifies the convention directories
from the orphan list, applies the exemption to its own classification, and proposes the
globs in the routing table.

### A8 — Task 8 restates the findings-report contract in its own words (worth fixing)

D3 carries the re-verification trio (closed / not closed / fixed with regression), the
`Recurring:` line, dedup by scenario, and "input, never truth" — the blocks of
`skills/code-review/references/report-contract.md`, "the one doctrine for the blocks those
reports carry verbatim". The skill ships in the analyst role plugin, which has no
code-review; the repository's answer for exactly this case is a verbatim mirror that
compliance guards — bug-hunt and arch-review carry one (`compliance.mjs:507–525`). No
task lists `skills/docs-sanity/references/report-contract.md`, and no task's Files include
`scripts/compliance.mjs` to register the pair.

Cheapest way back: the mirror and one `mirrorFindings` entry; `report-format.md` keeps
only what is the sweep's own — the summary table, the routing table, the set-aside list.

### A9 — the committed fixture corpus is unprecedented, and the A/B is not isolated at scale (worth fixing)

The repository tracks no `.md` under `skills/` outside `SKILL.md` and `references/`, no
path containing "fixture", and no file name with a space or a non-ASCII byte — the fixture
is the first of all three, and it ships inside the plugin (the cache relink has a history
of path failures). Unruled consequences: the planted defects enter this repository's own
kb index — `.kbindex.json` sets no roots, and `exclude` keeps ids and statuses — so the
repository's own `audit` reports planted cycles and duplicate ids from Task 8 on, and
`search` returns fixture documents. A "stale-draft" plant cannot be detected by the tool
after Task 2 at all: a committed fixture's commit date is its creation day. And CODESTYLE
§6 defines the clean room over "a scratch folder outside this repository".

The A/B: the baseline arm "holds only the fixture corpus path" — inside the skill's own
directory, two levels below its `SKILL.md`; the isolation is not stated. And 25 documents
cannot reproduce the measured failure modes (linear reading; orphans at 62% of a thousand):
a baseline agent reads 25 documents linearly without drowning, so "the contradiction is
found and quoted by the with-run" is likely an assertion both arms pass — "an assertion
both runs pass grades nothing" (§6). The plan allows a non-discriminating result to stand;
it should say instead which claim each assertion supports: the contract assertions (D3
skeleton, both-side quotes, the stop-list) are proven on the small corpus, the failure
assertions need scale — or the live pilot, whose first run is a recorded unschooled
baseline.

Cheapest way back: generate the corpus at test and A/B time into a temp directory, with
backdated commits — the stale-draft and drift plants become real, the repository's index
stays clean, and both arms run on a copy outside the plugin tree.

### A10 — the execution contract is missing the pieces the precedent plan carries (worth fixing)

- Tasks 3, 4, 5, 6, 7, 9 and 10 have no `- Verify:`; Tasks 1–2 have no `Verify (red)` with
  its expected failure; Task 8's Verify is a manual walk, not a command. Every task of the
  precedent plan carried both lines.
- No `## Revert` and no final `full suite green` task.
- Task 10 holds two commits against "one task = one commit", and the mirror regeneration
  has no task, Files line or Verify of its own — the precedent's Task 12
  (`docs/skill-index.md`, `roles/analyst/**`, `node scripts/compliance.mjs` → exit 0).
- "`npm test` green from Task 9 on" is not true by the plan's own order: compliance is
  inside `npm test`; it fails at Task 8 (`skills/docs-sanity is not assigned`,
  `compliance.mjs:493`) and again at Task 9 (the catalog and the role tree are stale until
  `--fix`, `compliance.mjs:581–640`), which the plan runs inside Task 10. Green from the
  mirrors task on.

### A11 — Task 9 leaves the changed contracts undocumented where they are documented (worth fixing)

`skills/kb-index/SKILL.md` lists every `.kbindex.json` key (lines 186–209) and the audit's
classes (177–178). Tasks 2–7 change both — a new key, new classes, a new freshness
criterion — and the file is on no task's Files line. The role card
`skills/role-analyst/SKILL.md` names the cycle's skills; the registration of the last
added skill touched `skills/role-dev/SKILL.md` in the same commit as `roles.mjs`,
`README.md` and `docs/skills.md` (`05e95a9`). Both belong on Task 9, and Task 9 must
precede the mirrors task, or the trees go stale again.

## Notes

- **N1** — ordering `hubs` by `load` first, with the list cut at ten (`kb-core.mjs:1650`),
  lets a load-bearing document with one inbound link displace the corpus's real entry
  points; mark the row instead of reordering. `load` is the record's only cryptic name
  beside `docType`, `lastUpdated`, `bodyHash` — `loadBearing` says what it is.
- **N2** — "audit prints the class beside the cycles" is tested in `kb.mjs.test.mjs`,
  which Task 6 does not list. "Exactly one resolvable target" and the test "several
  targets → none" should name whether unresolved tokens count.
- **N3** — `docs/qa/2026-MM-DD-docs-sanity-ab.md` is a placeholder on a Files line, and
  `docs/qa/` does not exist yet; the refactor A/B lives in a `docs/*-design.md` note.
- **N4** — the branch is named inside the Prerequisite paragraph; the plan format gives it
  a `- Branch:` line. The gate does not parse it — convention only.
- **N5** — the draft sits untracked in the `feat/knowledge-control` working tree; beside
  the approved plan it opens no scope (`spec-core.mjs:308–316`), so it blocks nothing in
  soft mode, but a `git add -A` there would carry it into the wrong branch. The precedent
  moved its plan with Task 1's commit.

## Re-walk — the restated plan (walks 2 and 3)

| finding | restated as | status |
|---------|-------------|--------|
| A1 | D5; Task 9, step 2 and its tests (`true`, `false`, absent) | closed |
| A2 | D6.2; Task 2 names `--relative`, `-z`, `maxBuffer`, the author date, `diff-index`, the three silences; Decision 7 | closed |
| A3 | D7's third carrier and `accepted` in the in-force set; Task 7's tests, the children-declared shape included; Decision 6 | closed |
| A4 | Task 2's dated-commit tests and its `gitProject()` helper; Task 3's `Verify (red)` | closed |
| A5 | Task 1: the decode in `linkTargets`, raw before decoded, a Cyrillic test, shape 3 → 4; Decision 9 | closed |
| A6 | Task 4: `cycles` unchanged, `cycleKinds` and `cycleClasses` added; declared is exactly two records; three buckets on the line | closed |
| A7 | Task 5 (a pure `duplicateIds`, `build` agrees, the template pattern); Task 6 (`orphans` whole, `conventionOrphans` added); the fingerprint as a stated risk; the first-sweep rule in D4 and Task 11 | closed |
| A8 | D3; Task 11's mirror and a guard whose list `main` and the test both read | closed |
| A9 | D8 and Decision 8 (the builder, no committed corpus); Task 10 (the acceptance as a test); Task 15 (clones as workspaces, 300 documents, a claim per assertion, the same tool pointer in both prompts) | closed |
| A10 | `Verify` on all 17 tasks and `Verify (red)` on 13; `## Revert`; Task 16 with `roles/**`; Task 17; the green statement corrected | closed |
| A11 | Task 13 (`references/audit.md`, the kb-index SKILL.md); Task 12 (the role card) | closed |
| N1 | the hubs keep their in-degree order and carry the mark; the field is `loadBearing` | closed |
| N2 | Task 7 lists `kb.mjs.test.mjs`; "exactly one token" | closed |
| N3 | the A/B record lives in the design note; no placeholder path | closed |
| N4 | a `- Branch:` line | closed |
| N5 | Task 1 commits the plan file with the branch | closed |

Notes the restatement surfaced in walk 2, fixed in place before walk 3:

- **N6** — Task 2: an empty path list must return without spawning, or it falls through to
  an unbounded walk.
- **N7** — Task 10: "fixed dates" was wrong for dates that are offsets from the day of the
  build; two corpora built the same day are still identical.
- **N8** — Task 15: both arms must get the same pointer to the index tool, or the A/B
  confounds the skill's text with the knowledge that the tool exists.

Evidence of walk 2: the gate's own parser (`activePlanInfo` of `hooks/lib/spec-core.mjs`)
over a temporary copy of the plan with its status flipped — 17 open tasks, no unparsed scope
line, no unbalanced fence, 26 paths in scope including `roles/**`; the real file stayed
`draft`. Evidence of walk 3: the same parser after the three fixes, and a cross-check of
every task-number reference in the text against the task order.

## What held

- D6.1–D6.5 name real defects: the percent-escape false positives and the missing graph
  edges reproduce on the live code; the mtime predicates are as described
  (`kb.mjs:743–756`); no hook parses the audit's text, so Task 5's line changes are safe.
- D6.3's rule, run over the pilot index: 16 of 16 cycles declared hierarchy, none mutual,
  none unclassified.
- D4's domain grouping matches the resolver's own domain rule (`kb-core.mjs:663–671`).
- "Not adopted" agrees with CODESTYLE §12 (no hook for judgment, no scalar weights) and
  with the 2026-12-03 direction on vector search.
- Task 7's rebuild test follows the tail pattern of `kb.mjs.test.mjs:538, 580`.

## Builder check

No scout was granted; the plan was read as a builder who cannot ask the author. The
places a wrong guess would matter, all covered above: the decode's byte semantics and its
place (A5), the `git log` flags, the date kind and the fallback granularity (A2), the
`conventions` report fields and the `*-NNN` pattern (A7), the `cycles` JSON shape (A6),
the A/B isolation (A9).

Recurring: none

<!-- kb-weave:related -->
## Related

- related: [docs/docs-sanity-design.md](../docs-sanity-design.md) — the design the plan is walked against
- related: [docs-sanity-specialist](../plans/2026-12-08-docs-sanity-specialist.md) — pre-build arch review of that plan
<!-- /kb-weave:related -->
