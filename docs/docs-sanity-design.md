---
digest:
  - "The sweep is judgment over deterministic narrowing: the audit's output is candidates, never findings, and every finding carries a quote of at most two lines from both sides — a smell without quotes is set aside. [§The method]"
  - "Noise is four kinds — records, convention material, archive, true noise — the stop-list in configuration (`conventions` globs; the first sweep proposes); deletion is the owner's act. [§Noise and the stop-list]"
  - "Significance is a verdict, not a scalar: load-bearing is opt-in, the sweep proposes for hubs, the owner confirms, and the hubs keep their in-degree order. [§Significance]"
  - "The report lives in the swept corpus's docs/kb/ with id KB-SANITY-NNN and re-verifies the previous report's findings under the findings-report contract mirrored into the skill. [§The report and its contract]"
  - "The audit was hardened first — freshness reads git author dates and falls silent with a reason, and no fixture corpus is committed: one builder generates the messy corpus and prints the answer key. [§Why the audit first]"
digest-of: 77e004d62994a06557c79bfcd75a4ed3bdeb54fd
---
# docs-sanity — the corpus sweep skill and the audit it must trust (0.51.0)

Origin: the user's idea (2026-12-08) — a **docs-sanity** discipline: an agent
sweeps a documentation corpus, collects a findings file, the file is itself
indexed by kb-index, and the sweep grades each document's significance. The
second input is a measured pilot sweep of the same day: a real multi-domain
corpus of about a thousand documents, mixed languages and path encodings. The
pilot proved the demand and named the failure modes an agent hits without the
skill — and it measured five classes of tool false positives that the audit
itself had to stop producing before any sweep could trust its own candidates.

Two vocabulary decisions were settled up front: significance is a **verdict,
not a scalar** (a number an LLM assigns looks objective and rots silently), and
**deletion is never automatic** — the sweep proposes, the owner disposes.

## The skill

`docs-sanity`, analyst role. A repeatable corpus discipline, not a one-off
report: narrow candidates deterministically, compare, prove with quotes,
grade, report, route. It exists as a skill because the unschooled baseline
fails in measured, repeatable ways — it reads linearly, drowns in orphans
(62% of the pilot corpus was inbound-free, most of it convention material),
reports smells without quotes, and re-finds last run's findings instead of
re-verifying them. Its negative space: corpus-wide agreement and hygiene —
not "where is X" (`kb-index`), not a feature chain (`spec-review`), not
post-work environment work (`retro`).

## The method

Three stages, cheap first.

1. **Deterministic narrowing.** `audit --json`, graph queries (`related`,
   shared anchors), `search` by element names — no corpus read yet. The
   fields that make candidates: `brokenLinks`, `statusChains`, `duplicateIds`,
   the mutual and unclassified cycles, `staleDrafts` and `drifted` (only
   while `freshness.source` is `git`), and the orphans outside
   `conventionOrphans`. The fields that skip: declared cycles, `templateIds`,
   the convention orphans. The audit's output is **candidates, never
   findings**.
2. **Comparison.** Pairs about the same element — face against face; digest
   against digest when the corpus carries digests. The middle layer is a
   shortcut, never a source of truth: a digest points, the body answers.
3. **Proof.** Every finding carries a verbatim quote of at most two lines
   from **both** sides with `file:§heading` anchors. A smell without quotes is
   not a finding — it is set aside. Statuses are read from frontmatter and
   restated as facts.

## Noise and the stop-list

Orphan-by-itself is not noise. Four kinds: **records** (protocols, decisions,
statuses — never noise regardless of inbound count), **convention material**
(loaded by tooling convention, not by links), **archive by design** (flagged,
the owner decides), **true noise** (empty-faced, unreferenced, superseded — a
candidate with a one-line why). The stop-list is configuration, not instinct:
a `.kbindex.json` key `conventions` names the globs, the audit exempts them
into `conventionOrphans`, and indexing is untouched (faces, links and search
cover them as before). On a corpus without the key — the first sweep — the
skill identifies the convention material from the orphan list, states the
assumption in its report, classifies by it for that sweep, and proposes the
globs in the routing table. Deletion stays the owner's act.

## Significance

`load-bearing: true` in frontmatter, opt-in, nothing auto-assigned: the sweep
proposes marks for the hub documents (top in-degree), the owner confirms. The
record carries the verdict as `loadBearing` — true only when the frontmatter
value, trimmed and lower-cased, reads `true` (the parser returns strings, and
`Boolean("false")` is `true`). The hubs keep their in-degree order and carry
the mark on their rows; a marked document with one inbound link must not
displace the corpus's real entry points. The harvest is a record-shape change:
shape 5 (shape 4 was the link decode).

## The report and its contract

`docs/kb/YYYY-MM-DD-corpus-sanity.md` in the swept corpus, frontmatter
`id: KB-SANITY-<NNN>` — the report is itself indexed, shows in maps and
search, and the next sweep opens it: re-verify each finding of the previous
report (closed / not closed / fixed with regression), dedup by scenario, a
`Recurring:` line of finding classes. A previous report is input, never
truth. The blocks, the cap and the re-verification duty follow the
repository's findings-report contract — mirrored verbatim into the skill
(`skills/docs-sanity/references/report-contract.md`) and guarded by
compliance, the way bug-hunt and arch-review carry theirs. Body: summary
table (class × count × route), findings with quotes, routing table (fix /
edge / delete / wontfix — the owner decides), set-aside list. The report's
language is the corpus's working language.

## Why the audit first

The pilot measured five classes of false positives and negatives; a sweep
built on a predicate that fires 25% false would grade the tool, not the
corpus. The hardening, in execution order:

1. **Link targets decode percent-escapes before they resolve** — the pilot's
   67 "broken" link findings were valid links. The decode sits in the one
   place both link questions share; the raw path is tried first (a literal
   `%20` file name wins), a decoded match becomes a resolved link, and a miss
   is reported as written. Shape 4.
2. **Freshness reads change dates, not the filesystem clock.** The pilot's
   251 false drift findings were checkout mtimes. A document's change date is
   the latest git **author** date among its commits (a rebase or an amend
   moves the committer date to today and keeps the author date); an
   uncommitted change or an untracked file is dated by the local calendar day
   of its edit. When git cannot answer — no repository, a shallow history, a
   failed or over-budget walk — both predicates are silent **with the
   reason**; an mtime fallback would be the old wrong answer.
3. **Cycles are classified**: `declared` (two records, `children` one way and
   `parent` back — all 16 cycles of the pilot corpus were this shape),
   `mutual` (each the other's `depends_on`), `unclassified` (everything else).
4. **Id collisions respect domains** — grouped by id inside the top-level
   path segment, the resolver's own rule; placeholder-shaped `*-NNN` ids are
   named templates, never collisions; `build` and `audit` count through one
   function.
5. **The audit describes itself** — every counter line names its criterion in
   one parenthesized clause; a flag the reader cannot interpret is a flag
   they ignore.

Two new deterministic classes came with the sweep's needs: **status chains**
(an `approved`/`accepted`/`active`/`final` record resting on a
`draft`/`proposed` one through its `parent`, a sole `depends_on`, or a
`children` entry onto a `proposed` record — the shape the pilot actually
measured: the accepted requirement declared its unaccepted design record in
`children`) and **conventions**. **Load-bearing** rides shape 5.

The proof is one builder, `kb-fixture.mjs`: it generates the messy corpus —
two domains, a Cyrillic domain, frontmatter-less documents, a CRLF body,
dated commits, every class planted once, and at `--documents 300` about six
documents in ten orphans, most under the convention directories — into a
directory it is given and prints the answer key of everything it planted; the
acceptance test holds `audit --json` against that key. No fixture corpus is
committed: the repository tracks none, a committed corpus would enter this
repository's own index carrying its planted defects, and a committed "stale
draft" could not be stale — its commit date would be its creation day.

## Not adopted

- **A hook.** A sweep is judgment; a non-deterministic checker cannot gate a
  turn, and no measured need exists for a nudge — the sweep runs when the
  user asks, like a review.
- **Scalar significance weights.** Unstorable opinion: looks objective,
  reproduces poorly, rots without a re-grading schedule.
- **Automatic deletion or mass gist authoring.** Deletion is the owner's act;
  gist investment stays targeted at domain entries.
- **Vector search for contradictions.** Candidate pairs come from the graph
  and shared ids — the deterministic direction; the semantic one was rejected
  on 2026-12-03.
- **A dedicated `kb.mjs sanity` command.** The sweep's value is the judgment
  layer over existing commands; a script would re-implement the proof stage,
  which is not deterministic work.
- **An asynchronous history walk with an early exit.** Under `spawnSync` the
  child always runs to completion; the cost is stated instead — one walk over
  the corpus's trees, bounded by an explicit output budget.
- **The committer date.** Moves to today for every commit a rebase carries.
- **An mtime fallback when git cannot answer.** The measured false positives
  themselves; silence with the reason is the answer.
- **Tool-side detection of convention material.** Which directories are
  convention is the owner's knowledge; the tool exempts what the
  configuration names, the skill proposes.
- **`draft` children of an in-force record as a finding.** The pipeline's
  normal state.
- **A committed fixture corpus.** See the builder above.

## The decisions

1. The skill joins the analyst role (`scripts/roles.mjs` is the single map).
2. The report lives in `docs/kb/` of the swept corpus — beside `docs/qa`, not
   in `docs/specs/`.
3. `load-bearing` is opt-in and owner-confirmed; the record field is
   `loadBearing`; hubs keep their in-degree order.
4. The stop-list is configuration; the tool exempts what it names, the skill
   proposes; the skill's own defaults are empty.
5. Audit hardening precedes the skill.
6. The status-chain predicate reads the `children` direction for `proposed`
   targets, and `accepted` is in the in-force set.
7. Freshness dates are git author dates; uncommitted edits date themselves;
   silence with a reason, never an mtime fallback.
8. No committed fixture corpus — one builder, generated at test and A/B time.
9. Two shape bumps (3 → 4 for the decode, 4 → 5 for the verdict), each task
   correct at its commit.
10. The skill ships with its design note, in the `digestRequired` namespace,
    carrying the A/B record.

## The work order

Audit hardening (decode, change dates, freshness, cycles, ids, conventions,
status chains, self-description, the verdict — shapes 4 and 5), the builder
and its acceptance test, the skill with its guarded mirror, the role and the
catalogs, the kb-index documentation, this note, the A/B, the derived trees,
the full suite. The plan `docs/plans/2026-12-08-docs-sanity-specialist.md`
(17 tasks) is the record; its arch review converged at walk 3.

## Time, the verdict, and the explicit edge

The follow-up wave of 2026-12-08 (the user's ask: decisions in newer files
override older ones and an agent cannot tell which is in force). The doctrine
keeps three layers, each doing only what it is honest about: **time** — the
audit's change date now rides the comparison surfaces (a `changed` field on
the search hits and `map --json`, a `Changed` column on the maps), so two
documents about one thing stop looking equally alive; **the verdict** —
significance stays `load-bearing`, opt-in and owner-confirmed, never a scalar
weight; **the edge** — the sweep's superseded-without-an-edge class turns a
silent override into a proposed `supersedes` edge (the date answers "which is
newer", the sweep answers "about the same thing", the owner hangs the edge).
Search is never ranked by recency: freshness is not relevance, and a fresh
noise document must not outrank a hub.

The spec-review of the same day (accepted with notes) proposed three
amendments; the user accepted all three on 2026-12-08. **AM-1** — the sweep
recipe gains a contract grade: the with-run reports every planted status
chain; a miss is a wrong skill text, fixed and rerun. **AM-3** — G7 counts
corpus documents read (skill files, index artifacts and the run's own report
excluded), so the numbers are recomputable from the artifacts. **AM-2** lives
in code: the fixture key names the freshness split and the acceptance test
holds the audit's `committed`/`edited` against it.

## The A/B

Filled by Task 15 — the runs, the numbers, what discriminated, and the
wording fixes they cost, in the record below.

### The A/B record

2026-12-08, the branch tip at `6e6d7e4`. Two scratch clones outside the
repository (the same tip; the baseline's tree had the skill snapshotted out —
`skills/docs-sanity/` deleted, and with it the two tracked documents that
carry the method, `docs/docs-sanity-design.md` and the plan — otherwise the
baseline could have read the method from the branch's own docs). Two
identical corpora, 300 documents each, generated by `kb-fixture.mjs` into
scratch directories; the builder's answer keys are byte-identical, and the
runs never saw them. Two fresh sessions, started in the same turn, each on
its own clone and corpus, the same ask — sweep, report into `docs/kb/`, log
every read to `reads.log` — and the same tool pointer
(`skills/kb-index/scripts/kb.mjs`, `--project <corpus>`); only the with-run's
prompt named the skill's file. Graded from the artifacts, not self-reports.

Grades: **G1** contract — the with-run's 18 quotes verify as
whitespace-normalized substrings of their files, 18 of 18. **G3** contract —
the planted contradiction found, both sides quoted (C-001). **G6** contract —
every block of D3 present: the `KB-SANITY-002` frontmatter, the summary
table, findings with quotes, the routing table, the set-aside list, the
`Re-verified:` and `Recurring:` lines. **G2** discriminated — the baseline
counted the 165 convention fillers as a noise finding ("half the corpus is
disconnected filler", under *Noise*); the with-run classified them as
convention material by a stated assumption and proposed the globs. **G7**
discriminated — the with-run read 42 documents, the baseline 301 (it read
the corpus linearly, exactly the measured failure mode; a third of its 22
findings are index-hygiene observations rather than corpus content).
**G4** — neither run flagged the agreeing pair; skill-hurts not triggered.
**G5** did not discriminate this time: the baseline acknowledged the open
finding as unresolved and did not report the fixed one, though without the
formal re-verification trio the with-run carries (closed / not closed / fixed
with regression).

Cost and misses. The with-run produced one false negative of its own class:
it dropped the `children`-onto-`proposed` status chain (REQ-001 → DESIGN-001,
the measured shape) by extending the corpus's draft-child control document to
proposed children — the drop is documented in the report's "Skipped by the
method" section, and the sweep reference now says in so many words that only
a `draft` child is the normal state. The wording fix is in
`skills/docs-sanity/references/sweep.md` (the `statusChains` row); the run
itself was not rerun — G1, G3 and G6 held, so no contract rerun was owed.
Load-bearing proposals worked as designed: the with-run proposed the mark for
unmarked hubs and left the explicitly rejected one alone.

Verdict: the discriminating assertions discriminated (G2, G7, both with
clean numbers); the contract assertions held; no skill-hurts signal. The
baseline's controls section ("no false positives") is noted — a strong
baseline still pays three to seven times the reading cost, and its noise
class absorbs the corpus's convention material.
