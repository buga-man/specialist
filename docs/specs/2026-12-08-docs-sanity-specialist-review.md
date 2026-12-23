# Review: docs-sanity — spec-review of the implementation (0.51.0)

Cycle: plan 2026-12-08 → accepted 2026-12-08 (0 days)

Branch `feat/knowledge-control`, `git diff 65c86bc..HEAD`: 18 commits
(0d718de…907a637), 46 files, +5597/−163. The change hardens the kb-index audit
at the five measured false-positive classes (decode, freshness, cycles, id
domains, self-description), adds two deterministic classes (status chains,
conventions) and the load-bearing verdict (shapes 4 and 5), builds the
messy-corpus builder with its acceptance test, ships the `docs-sanity` skill
with its guarded report-contract mirror, registers it in the analyst role,
documents the hardened audit, records the design and the A/B, and regenerates
the derived trees. Roughly half the volume is the `roles/analyst` mirror
(diff-verified byte-identical to `skills/kb-index` and `skills/docs-sanity`).

Source of record: `docs/plans/2026-12-08-docs-sanity-specialist.md` (Design
D1–D8, Decisions 1–10, Tasks 1–17 — no spec chain exists; the plan says so),
its arch review `docs/specs/2026-12-08-docs-sanity-specialist-arch.md`
(Converged: walk 3 — used to read the words), and CODESTYLE.md. The executor's
claims live in the plan's `- Done:` markers and `docs/docs-sanity-design.md`
§"The A/B record" — claims, not evidence; everything below was re-verified.

Evidence run live during this review (all read-only towards the repository):

- the four kb-index test files, the fixture acceptance test and
  `scripts/compliance.test.mjs` re-run by this review — 157 + 84 + 1 + 26,
  all green; `npm test` → exit 0, **983/983** (matching Task 17's claim:
  877 on `65c86bc` + 106 new), check-extensions, skill-size, compliance green;
- `node scripts/compliance.mjs` → exit 0; `node scripts/skill-size.mjs` →
  exit 0; `node scripts/roles.mjs analyst` → prints `docs-sanity`;
  `kb.mjs health` → `verdict: pass` (`fresh 5 of 5`); `kb.mjs status` →
  `index is fresh`; the Task 15 greps (`The A/B record` → 1, `## docs-sanity`
  → 1, README → 2);
- the builder CLI run into a fresh temp directory at `--documents 300`:
  300 documents, 189 orphans (63.0%), 165 convention orphans, chain = 97;
- the A/B artifacts at `C:/Users/bugae/dev/_docs-sanity-ab/` — both answer
  keys byte-identical (`cmp`), both sweep reports read in full, all 19 of the
  with-run's quote instances re-verified mechanically as whitespace-normalized
  substrings of their corpus files, both reads logs counted, the clones'
  trees inspected for baseline isolation (no `skills/docs-sanity`, no
  `docs/docs-sanity-design.md`, no docs-sanity plan in the baseline; both
  clones at `6e6d7e4`; the roles tree at that commit carries no docs-sanity
  mirror — `git ls-tree 6e6d7e4 roles/analyst/skills/`).

**Outcome: accepted with notes** — zero failed criteria; two worth-fixing
findings (a duplicated table row shipped in a skill card and its mirror; a
missing `- Done:` marker under a commit message that claims completeness),
four notes, one deviation routed to the user for sign-off (the A/B's
status-chain false negative was answered with a wording fix and no rerun),
three proposed amendments. The audit half of the acceptance held under
re-run; the skill half's recorded grades reproduce from the artifacts.

**Re-verified: 16 closed, 0 not closed, 0 regressions** — the predecessor is
the arch report of the same day; its 16 closed findings (A1–A11, N1–N4) were
re-verified here against the code, not the plan (each traces to an implemented
test or behavior — see the criterion table). The four sibling reports in
`docs/specs/` were swept for overlapping scenarios: none (the knowledge-control
quality report's findings live in files this diff does not touch; its
duplicate-id acceptance line was restated by Task 14 as the arch's A7 asked).

## Findings

| # | location | class | severity | source |
|---|----------|-------|----------|--------|
| F-1 | `skills/role-analyst/SKILL.md:20–21` + its mirror `roles/analyst/skills/role-analyst/SKILL.md:20–21` | unrequested | worth fixing | `a355fd6`, mirrored `1812c0a` |
| F-2 | `docs/plans/2026-12-08-docs-sanity-specialist.md` Task 6 — no `- Done:` marker | contradicts | worth fixing | `907a637` ("every task carries its commit") |
| F-3 | `docs/docs-sanity-design.md` §"The A/B record" — "18 quotes … 18 of 18" | partial | note | 19 quote instances verify 19/19 (the 19th is C-004 repeating C-002's PLAN-001 quote) |
| F-4 | same record — "the with-run read 42 documents, the baseline 301" | partial | note | the numbers are reads-log lines: corpus documents read are 36 vs 300 (the with-run's 42 includes 4 skill files, `.kbindex/index.json` and its own report; the baseline's 301 includes the clone's `.kbindex.json`) |
| F-5 | both sweep reports — "CHAIN-001..096 (96 documents)" | partial | note | the corpus holds 97 chain documents (CHAIN-001..097; counted on disk and in a fresh builder run) |
| F-6 | `skills/kb-index/scripts/kb.mjs` (`mtimeDayOf`, the `committed`/`edited` split) | partial | note | a committed document whose mtime day equals its author date is counted as `edited`; no test pins the split (ruling 5) |

All findings except F-5 are live code or live records; F-5 sits in the A/B
artifacts (outside the repository) and is a detail no grade reads.

1. **F-1 — the analyst working-cycle table carries the docs-sanity row
   twice.** Task 12's Do 2 says the table "gains its row" (one); the commit
   adds two identical lines (`| sanity | docs-sanity | the corpus → the
   sanity report … |` at lines 20 and 21 of the source, copied verbatim into
   the roles mirror at Task 16). Every analyst session reading the cycle card
   sees the stage twice; compliance cannot catch it — the mirror equals the
   source, and no check reads for duplicate rows. Direction: delete one row in
   the source, then repeat Task 16's three steps (compliance --fix, diff check,
   commit) per Task 16's own "a wording fix after it repeats the three steps".
2. **F-2 — Task 6's closure is recorded in git but not in the plan.** The
   closeout commit `907a637` claims "every task carries its commit", and its
   diff adds `- Done:` to 15 tasks plus Task 17's no-commit line — Task 6 is
   the one task left without its marker, though its commit `bebe6a0` exists
   and matches the task's declared message. The record's own claim is false
   for one task. Direction: add `- Done: bebe6a0` to Task 6.

## Per-criterion verdicts

The Design section is the contract; each row cites the assertion against the
criterion's words, not just a green run.

| criterion | verdict | evidence |
|---|---|---|
| D1 — the skill, analyst role, negative space | passed | `skills/docs-sanity/SKILL.md` (105 lines): three stages, candidates-never-findings, the negative space names kb-index / spec-review / retro; registered after `kb-index` in `scripts/roles.mjs`; description 806 chars, no `": "`; skill-size green |
| D2 — three stages, cheap first | passed | SKILL.md §Stage 1–3 + `references/sweep.md`: the field-by-field candidate table (statusChains/brokenLinks/staleDrafts/drifted/duplicateIds/mutual+unclassified cycles → read and prove; declared cycles/templateIds/conventionOrphans → skip or exempt; `freshness.source` `none` → no freshness findings and the report says so) |
| D3 — the findings report | passed | `references/report-format.md`: frontmatter `id: KB-SANITY-<NNN>`, summary table, two-sided quotes with `file:§heading`, routing table (fix/edge/delete/wontfix), set-aside list, the contract-owned lines; the with-run's report (artifact) carries every block |
| D4 — four noise kinds, one stop-list | passed | `conventions` key in `readConfig` (default `[]`), `conventionOrphans` in the JSON while `orphans` stays complete — pinned before/after configuration in `kb.mjs.test.mjs` ("audit: conventions exempt the noise class — orphans stay whole": `assert.deepEqual(after.orphans, before.orphans)`) and in `kb-fixture.test.mjs`; first-sweep rule in SKILL.md and sweep.md Stage 1.5 |
| D5 — load-bearing verdict | passed | `buildRecord`: `loadBearing` true only from the trimmed lower-cased word `true` — `Boolean("false")` trap closed by test (`doc("false")` → false, `doc("yes")` → false, absent → false, excluded keeps it); `INDEX_SHAPE_VERSION` 5 with provenance line; `hubs` order untouched (`hubDocuments` not in the diff) and the mark rides the row (`docs/hub.md — 2 links in [load-bearing]` pinned) |
| D6.1 — decode before resolve, raw first | passed | `decodePath` in kb-core: consecutive escapes as one UTF-8 sequence (`fatal: true` decoder, malformed stays); `linkTargets` tries the raw joined path first (pinned: literal `lit/a%20b.md` wins over `docs/lit/a b.md`); Cyrillic `%D1%80%D1%83/…` decodes; miss reported as written; `auditReport`'s disk check tries the decoded path (`imgs/my%20img.png` not broken); shape 4 tail test (a shape-3 index with old `links` is rebuilt in full, nothing reused) |
| D6.2 — freshness reads change dates | passed | `gitChangeDates`: constant three spawns (rev-parse, one `-z --relative` log walk bounded by `<trees>`, one diff-index), author date via `%as` (amend test: committer date moved to 2030, author date kept), subdirectory project, Cyrillic+space paths, per-path mtime-day fallback for diff-named and record-less paths, three silences with reasons (not a git repository / shallow history / the history walk failed (code)); `maxBuffer` override test (16 bytes → "none") doubles as the per-file-fallback discriminator — a per-file spawn strategy would succeed with small outputs and fail this assertion; empty paths → no spawn; `DRAFT_STALE_DAYS` moved to kb-core; `freshnessFindings` pure, 31/30 boundary pinned, malformed `last-updated` never drift; silent-shape text line exact per Task 3 Do 4 |
| D6.3 — cycles classified | passed | `classifyCycle`: declared = exactly two records, `children` one way and `parent` back (either direction), mutual = both `depends_on`, everything else unclassified — six tests including the both-parent pair, the three-record parent cycle and the mixed-keys pair; `cycles` unchanged (array of path arrays — pinned), `cycleKinds` aligned by index, `cycleClasses` counted; the text names all three buckets and rows list non-declared only (`assert.doesNotMatch(out, /declared: docs\//)`) |
| D6.4 — ids respect domains | passed | `duplicateIds` in kb-core (one function for build and audit — the build report line now reads `id: N unique, D duplicated, T templates`, and `auditReport` dropped its inline grouping); domain = top-level segment (cross-domain twin neither — pinned); `/^[A-Za-z]+-NNN$/` templates named apart; `docs/kb-index-design.md` acceptance line restated per domain (arch A7's ask) |
| D6.5 — audit describes itself | passed | the counter-line test over a corpus raising every counter (≥11 lines, each `name (criterion): count` — shape-asserted, not word-for-word, per Task 8 Do 1); silent-freshness corpus also asserted; the six clauses Tasks 3–7 did not write are all present in `renderAudit` |
| D7 — status chains | passed | `statusChainFindings`: in-force {approved, accepted, active, final} on not-in-force {draft, proposed} through parent / sole depends_on (list length 1 exactly) / children-onto-`proposed` only; nine tests covering every row of Task 7 Do 1, the draft-child control included; text line names the vocabulary; both records and both statuses in the JSON rows |
| D8 — messy corpus proven | passed | `kb-fixture.mjs` (401 lines, writes only inside `dir`, deterministic offsets from the build day, no randomness, import-and-CLI with usage exit 2); the acceptance test holds the hand-written key by deepEqual on every planted list — the key names exact paths (`staleDrafts: ["warehouse/PLAN-001.md"]`), so a wrong predicate cannot satisfy it; re-run green by this review; the CLI re-run at 300 documents reproduced the key's shape |
| Decisions 1–10 | passed | roles.mjs (D1); `docs/kb/` (D2); opt-in verdict, in-degree order kept (D3); configuration stop-list (D4); Tasks 1–10 precede Task 11 in commit order (D5); children-onto-proposed + accepted in force (D6); author dates, edit dates, silence (D7); no committed corpus — `git ls-files` holds no fixture (D8); two shape bumps at Tasks 1 and 9 with tail tests each (D9); the design note with digest, in the `digestRequired` namespace, health 5/5 fresh (D10) |
| Task 1 Verify | passed | `node --test kb-core.test.mjs kb.mjs.test.mjs` → 0 (re-run); the five listed decode cases all present as tests; the `%20`-link-keeps-neighbor-out-of-orphans CLI test pinned |
| Task 2 Verify | passed | `kb-fs.test.mjs` → 157/157 with kb-core (re-run); every case of Task 2 Do 2 present, `gitProject()` dates commits through the commit environment only (`-c` identity, no global config) |
| Task 3 Verify | passed | the three files re-run → 0; CLI tests: 150-day draft stale, later-stamp-not-drift (`drifted` empty although mtime is today), plain directory `source: "none"` and both lists empty |
| Task 4 Verify | passed | re-run → 0; the pre-existing cycle test now also pins `cycles`, `cycleKinds`, `cycleClasses` and the `unclassified:`-prefixed row |
| Task 5 Verify | passed | re-run → 0; in-domain duplicate asserted in JSON and text; templates asserted |
| Task 6 Verify | passed | `kb-fs.test.mjs` + `kb.mjs.test.mjs` re-run → 0; `readConfig` default and read pinned; orphans-whole pinned before/after |
| Task 7 Verify | passed | re-run → 0; JSON row shape pinned exactly (`path/key/target/status/targetStatus`) |
| Task 8 Verify | passed | `kb.mjs.test.mjs` → 84/84 (re-run); the criterion test present as specified |
| Task 9 Verify | passed | re-run → 0; shape-4 tail test (records without `loadBearing` are not reused) |
| Task 10 Verify | passed | `kb-fixture.test.mjs` re-run → 0; CLI run by this review into a temp dir → JSON key on stdout, corpus on disk |
| Task 11 Verify | passed | `compliance.test.mjs` → 26/26; `REAL_MIRRORS` exported, read by both `main` and the test (a pair listed once); the mirror = mirror note + `---` + the original verbatim (`diff` of tail vs original empty); skill-size green |
| Task 12 Verify | passed | `roles.mjs analyst` prints docs-sanity; greps 1 and 2; compliance exit 0, no finding names the role map. Note: the verbatim frontmatter description landed in `docs/skill-index.md` (Task 16's derived catalog, where every skill's row quotes its description verbatim); the `docs/skills.md` section follows its neighbors' prose shape — the Do's two clauses split across the two catalogs as the neighbors themselves do |
| Task 13 Verify | passed | `references/audit.md` (new, 80 lines) covers every class, the freshness semantics, the three silences, cycle kinds, domains and templates, status-chain vocabulary, `conventions`, `load-bearing`, the builder command; SKILL.md within budget |
| Task 14 Verify | passed | `health` → `verdict: pass` (`fresh 5 of 5`) live; `status` → `index is fresh`; the Evolution 2026-12-08 entry carries the five classes, the new classes, conventions, load-bearing, the builder, why git dates |
| Task 15 Verify | passed | `health` → pass; `git grep -c "The A/B record"` → 1. The grades re-verified from the artifacts — see the next section |
| Task 16 Verify | passed | `compliance.mjs` → exit 0; `diff -r` proves `roles/analyst/skills/kb-index` and `roles/analyst/skills/docs-sanity` byte-identical to their sources; all four dispatch mirrors identical to the shared source |
| Task 17 Verify | passed | `npm test` → exit 0, 983/983, check-extensions + skill-size + compliance green (re-run by this review) |
| Acceptance — audit half | passed | Task 10's test is the audit acceptance and holds under re-run: `brokenLinks` deep-equals the one planted link with no `%` in any target; `freshness.source` "git" with both lists deep-equal to the planted paths and the false-positive document in neither; `cycleClasses` {1,1,1}; the in-domain pair only; exactly the three chains; the true verdict listed and the false not; orphans complete before configuration, exempt list filled after with `orphans` unchanged; every counter line carries its criterion; both contradiction quotes are substrings of their files |
| Acceptance — skill half | passed | the contract assertions hold (G1 re-verified mechanically, G3 both sides quoted as C-001, G6 every D3 block present in the artifact report); the discriminating grades are recorded with both numbers (G2, G7 — and G5 recorded as not discriminating, exactly what Task 15 step 5 orders); the skill-hurts pair is negative (G4 empty, the fixed finding stayed closed) — see the A/B audit below |

## The A/B, re-graded from the artifacts

Every recorded grade was re-derived from `C:/Users/bugae/dev/_docs-sanity-ab/`
without trusting the record's text:

- **Isolation (the Review focus's hard requirement)** — verified structurally:
  the baseline clone has no `skills/docs-sanity/`, no
  `docs/docs-sanity-design.md`, no docs-sanity plan file; both clones are at
  `6e6d7e4` as the record states; at that commit the `roles/analyst` tree
  carries no docs-sanity mirror either (the mirrors lagged by design until
  Task 16), so the baseline could not reach the method from any tracked path.
- **Keys** — `with.key.json` and `baseline.key.json` are byte-identical
  (`cmp`); neither reads log contains a `.key.json` path.
- **G1** — all **19** quote instances in the with-run's report verify as
  whitespace-normalized substrings of their files (19/19; the record says 18
  — F-3). The baseline's two quotes verify too.
- **G3** — C-001 carries both sides (`CONTRA-A` 40 / `CONTRA-B` 60), both
  quotes verify. Holds.
- **G6** — the artifact report carries `id: KB-SANITY-002`, the summary
  table, findings with quotes, the routing table, the set-aside list, and both
  the `Re-verified:` and `Recurring:` lines. Holds.
- **G2** — discriminated: baseline F-115 counts the 165 fillers as a noise
  finding ("Half the corpus is disconnected filler"); the with-run's N-001/
  N-002 classify them as convention material under a stated assumption and
  propose the globs in the routing table. Matches the record.
- **G5** — did not discriminate, exactly as recorded: the baseline's F-101
  carries the open finding forward and its Controls section acknowledges
  F-002 as accurately fixed, but without the re-verification trio; the
  with-run carries the formal trio (`1 closed (F-002), 1 not closed (F-001),
  0 fixed with regression`).
- **G7** — discriminated: reads-with.log has 42 lines (36 corpus documents),
  reads-baseline.log has 301 (300 corpus documents — the full corpus, read
  linearly). The record's numbers are log-line counts (F-4); the
  discrimination is intact under either counting.
- **G4 / skill-hurts** — negative: neither run flags the agreeing pair (the
  with-run read both AGREE files and filed nothing; the baseline's Controls
  explicitly clear them), and the fixed finding stays closed in both.
- **The false negative** — verified in the artifact: the with-run's "Skipped
  by the method" section drops the `children`-onto-`proposed` chain
  (REQ-001 → DESIGN-001, the measured D7 shape) by extending the corpus's
  draft-child control doctrine to `proposed` — while the **baseline reports
  it** (F-107). The record discloses this plainly and lands the wording fix
  in `references/sweep.md` (`statusChains` row: "only a `draft` child is the
  pipeline's normal state; do not extend the draft-child doctrine to
  `proposed`", commit `030bbfd`). See ruling 7 and amendment AM-1.
- **Load-bearing proposals** — verified in the artifact: the with-run
  proposes the mark for unmarked hubs, leaves the explicitly rejected
  `load-bearing: false` document alone, and defers the cycle-artifact hubs.
  Matches the record.

## Rulings audit (the executor's seven declared deviations)

| # | ruling | verdict |
|---|---|---|
| 1 | Task 3 exported `localDay` from `kb-fs.mjs` (beyond its Files line) | accepted — the function was born in Task 2's file; Task 3's step 3 needs the local day in `kb.mjs`, and exporting beats duplicating. Declared; no sign-off needed |
| 2 | the baseline also lost `docs/docs-sanity-design.md` and the plan | accepted — verified live; the Review focus's "the baseline must not be able to reach the skill" makes the method carriers part of the treatment, so deleting them is the intent-faithful reading, not a loosening. No sign-off needed |
| 3 | filler share 0.55 | accepted — reproduced: 189/300 = 63.0% orphans, 165 under the convention globs (87% of the orphans) — the plan's own words ("about six documents in ten", "most of them" convention). The ruling's arithmetic checks out: a naive 0.62 filler share plus the fixed plant orphans would land at 70%. No sign-off needed |
| 4 | empty `paths` → `source: "none"`, reason "no paths to date", no spawn | accepted — the plan fixed only "an empty dates without a spawn"; the silence semantics are D8-consistent, and the test distinguishes the reason from a spawn's answer by running in a non-git directory |
| 5 | `freshness.committed`/`edited` derived by comparing the change date with the local day of the file mtime | accepted with note — with the helper's interface fixed by the plan ({source, reason, dates}), the mtime-day comparison is the only available signal; the misclassification window (a commit whose author date falls on the file's mtime day — e.g. committed today, or a fresh checkout landing on the commit's day) is narrow and the fields are informational (the sweep reads `freshness.source` only). The gap is the missing test, not the heuristic — F-6 / AM-2 |
| 6 | G5 did not discriminate; recorded as-is, no rerun | accepted — Task 15 step 5 orders precisely this ("each is recorded with both numbers, discriminated or not"); verified from the artifacts |
| 7 | the children→proposed false negative answered with a sweep.md wording fix; the run not rerun | **needs user sign-off** — the plan's letter supports it: only a G1/G3/G6 failure is "a wrong skill text, fixed and rerun", and all three held; the dropped chain is not a graded assertion. But the net state is: the skill's status-chain guidance now carries an unmeasured wording change, and the A/B contains a class-level miss the unschooled baseline did not make. The options are in Questions for the user |

## Deviations found

Beyond the seven rulings: none. The commit-by-commit file map matches the
tasks' Files lines everywhere else; the two closeout commits (`0d718de` the
arch report, `907a637` the Done markers) are administrative and in the plan's
own execution contract. `docs/skill-index.md` (Task 16's Files) carries the
verbatim description, resolving Task 12's catalog clauses. No extra fields,
no sneak-in refactors, no dead code found in the three core files' diffs; the
terminology matches the plan's canon throughout (conventionOrphans,
cycleKinds/cycleClasses, statusChains, loadBearing, freshness.source,
templateIds, duplicateIds, INDEX_SHAPE_VERSION 4 and 5 provenance lines).

## Proposed amendments (status: proposed — the user decides; none applied)

- **AM-1 (additive)** — the A/B recipe grades nothing on the status-chain
  class D7 was built for, and the one run on record shows the skill's text
  caused a miss there that the baseline did not make. Proposed addition to
  Task 15's grade list (and the skill's design note): *the with-run reports
  every planted status chain (a contract assertion — a miss is a wrong skill
  text, fixed and rerun)*. Blast radius: none on code; it sharpens the next
  sweep's eval.
- **AM-2 (additive)** — pin the `freshness.committed`/`edited` split with a
  test: the fixture key already knows which documents are edited
  (EDITED-001) and untracked (UNTRACKED-001); assert the audit's split holds
  them (at build time every mtime is the build day and both commits are
  backdated, so the committed paths cannot collide with the heuristic).
  Proposed home: `kb-fixture.mjs` key + `kb-fixture.test.mjs`.
- **AM-3 (additive)** — define the A/B's reading counts as corpus documents
  read (skill files, index artifacts and the run's own report excluded) so
  G7's numbers are recomputable from the artifacts without ambiguity.

## Questions for the user

1. **Ruling 7** — accept the wording-fix-without-rerun as recorded (the first
   real sweep re-verifies the fixed `statusChains` guidance), or order a
   targeted rerun of the with-arm before the release? The plan's letter
   supports the executor; the unmeasured text is the residue.
2. **AM-1–AM-3** — accept, reject, or defer to the next sweep's eval design.
3. **F-1/F-2** — route the two small fixes (one duplicate row + its mirror;
   one `- Done:` marker) back to the executor now, or fold them into the
   release-train pass?

## What remains unverifiable

- **The red `Verify` runs** — every task's test-first claim is a
  single-commit historical event; the red state is not replayable without
  reverting code, which this review does not do. What stands instead: the
  tests exist, are discriminating (each pins the criterion's words — see the
  table), and are green now.
- **Task 15's prompt symmetry, session freshness, same-turn start** — no
  prompt transcripts were kept; the record's description and the artifacts'
  structural symmetry (identical keys, identical corpora, same-ask reports)
  are the only evidence. The structural isolation itself *is* verified (see
  the A/B section).
- **"The runs never saw the keys"** — consistent with evidence (neither reads
  log names a key file), but absence from a self-kept log is not proof.
- **Task 14's red** (`health` → fail between steps 1 and 2) and **Task 12's
  red** ("skills/docs-sanity is not assigned") — historical; the final states
  verified live.

## Verdict deltas

First review of this implementation — no predecessor verdicts to regress.
Against the executor's claims, one correction (F-3's 18→19 quotes), two
number precisions (F-4, F-5), and no claim otherwise failed: the commit map,
the 983/983 suite, the health verdict, the mirror integrity, the baseline
isolation and every recorded A/B grade reproduce from evidence.

Recurring: none (first spec-review report on this topic).

<!-- kb-weave:related -->
## Related

- related: [docs/docs-sanity-design.md](../docs-sanity-design.md) — the design the acceptance criteria are judged against
- related: [docs-sanity-specialist](../plans/2026-12-08-docs-sanity-specialist.md) — spec-review of that plan's implementation
- related: [docs/specs/2026-12-08-docs-sanity-specialist-arch.md](2026-12-08-docs-sanity-specialist-arch.md) — the pre-build arch pass of the same chain
<!-- /kb-weave:related -->
