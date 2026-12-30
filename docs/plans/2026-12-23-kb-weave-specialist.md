---
id: kb-weave-specialist
children: []
status: approved
last-updated: 2026-12-30
---

# kb-weave — an agent weaves the documentation into a typed network (implementation plan, specialist)

- Date: 2026-12-23
- Status: **approved** by the owner on 2026-12-23, after the review of the same day — all 12 tasks are closed (`- Done:` lines) and merged in #74. Task 0 ran first and Tasks 1–8 wait for the owner's reading of its report.
- Specs: none — no spec chain exists; the Design section is this file. A conscious deviation from the `implementation-plan` precondition, by the owner's request of 2026-12-23.
- **Depends on:** `docs/plans/2026-12-23-kb-link-graph-specialist.md` — its Tasks 1 (mentions), 2 (relation fields, the `depends-on` alias), 3 (mirrors), 4 (`suggest --all`), 7 (`lint`) and 10 (`pass`, `coverage`). Without them this skill has no way to narrow a corpus and would read documents linearly — the failure mode the deterministic layer exists to prevent. The shapes this plan consumes are contracts: `coverage --json`'s keys (`unprocessed`, `stale`, `pending`, `linked`, `mentioned`, `noSuggestions`, `verdict`) and `suggest --all --json`'s entries (path, score, shared).
- Repository: specialist
- Branch: `feat/kb-weave` — created before Task 0, **from `feat/kb-link-graph` (or from `main` after that branch is merged)**. Not from a `main` that lacks the first plan: Task 1 extends `kb-lint.mjs`, which the first plan's Task 7 creates, so branching from a `main` without it leaves the task with no file to edit.
- Execution: one task = one commit, in order; each task is executable by a fresh agent holding this plan and the first plan's Design sections.
- Ambiguity: on an ambiguity the Design section does not cover — halt and ask. Silence is not an option.
- Blast-radius class: **standard, and the first plan in this repository whose tool writes documents.** The review surface is the git diff; every wave is one commit.
- Green on the branch tip, stated before Task 0: every task's own tests pass at its commit. `npm test` as a whole is **red from Task 2 — the first task that creates `skills/kb-weave/` on disk — until Task 8**: `scripts/roles.mjs` requires every skill directory to be assigned exactly once, `skill-size` and `compliance` walk `skills/**`, the derived `roles/**` trees and `docs/skill-index.md` need a `compliance --fix`, and F-16 wants the README / `docs/skills.md` / `docs/installation.md` entries. The findings are exactly the ones Task 7 and Task 8 own. (An earlier draft of this plan declared the red window as Task 7 → Task 8; it starts earlier, because the directory exists earlier.)
- Owner rulings of 2026-12-23 (second round): (1) the agent **may edit documents, bodies included**; (2) structuring covers typed edges, metadata and taxonomy, digests, and split/rename **as proposals**; (3) a new skill, not a mode; (4) a satellite plan, separate from the link-graph plan.
- Review rulings of the same day: (5) a **manual pilot runs before any of this plan's code is built** (Task 0) — the cost estimate and the suggestion thresholds are measured, not assumed; (6) the first plan's ruling that a mention never satisfies `linked` applies here too: an edge this skill writes must be a **typed** edge (a frontmatter relation or a markdown link), never a backticked path; (7) the weave ledger is its **own file**, not a section of the first plan's `link-pass.json`.

## Source of record

The owner's request of 2026-12-23: at skill launch an agent walks every document of the repository
and links them by semantics — building a network out of unstructured documents; documents and data
must be structured; working with documentation in large repositories has become very hard.

What the first plan already measured on this repository (its "Source of record" table, re-measured
during the review at the same commit): 662 records, **270 canonical documents**, 195 non-mirror
orphans falling to 73 when mentions are counted, 490 non-mirror mention edges, 53 documents with
markdown links, 8 broken links, 58 documents without an anchor, 2 without a gist, and the timing
floor — `build` 0.27 s, `audit` 0.35 s. This plan adds the layer that cannot be computed:
**judgment**. What no measurement answers yet is what judgment costs, and whether the first plan's
suggestions are worth judging — which is why Task 0 measures both by hand before this plan builds
anything.

## Constraints

Only what shapes the code. Sources: `CODESTYLE.md`, `docs/kb-index-design.md`, the gates, the
framework's own skill contracts.

- Zero npm dependencies, ESM, imports with the `node:` prefix (CODESTYLE §4). Pure cores, I/O in the
  file layer; `kb-core.mjs` is not grown — new pure logic goes into new lib files.
- **The skill writes documents** — the deliberate exception to `docs/kb-index-design.md` §12, and
  therefore: dry-run is the default of every writing command, `--write` is explicit, one wave is one
  commit, and the report quotes every body edit.
- **Never silent.** No existing claim is deleted, reworded or reordered by the skill; a need to do
  so becomes a finding for the owner. This is the framework's standing rule for corpus edits, and it
  is what makes "the agent may edit bodies" safe to review.
- No body text in derived stores: the ledger keeps targets, types, one-line reasons and edit kinds —
  never document prose. **Digest facts are prose**, so they never enter the ledger either: the agent
  writes a digest straight into the document, `kb.mjs digest` prints the stamp, and the ledger records
  only `digest: authored`.
- The weave ledger is its own file, `.kbindex/weave-ledger.json` — never a section of the first plan's
  `.kbindex/link-pass.json`, whose contract is "one entry per canonical document and nothing else"
  with a byte-identical rewrite on an unchanged corpus. Two writers of one file would break both.
  `clean` removes both.
- The digest contract holds: a document that carries a digest and is edited gets it refreshed, and a
  `digestRequired` namespace must end the wave `fresh` (`kb.mjs health` → `verdict: pass`). Anchors are
  headings — a heading is never renamed without the owner's word, because a renamed heading breaks
  every digest that cites it.
- Mirrors (`roles/**`) are never edited; they follow through `compliance --fix`. An `exclude`d
  document is never read beyond its metadata.
- The skill is Report-class: it is registered in `REPORT_CORE_SKILLS` (`scripts/compliance.mjs`),
  its SKILL.md carries the marker line `Report core: Summary / Findings / Verdict / Next actions.`,
  and it cites the owner form — `sh-contracts`'s `references/report-contract.md` — never a per-skill
  mirror.
- Budgets: `skills/kb-weave/SKILL.md` ≤ 220 lines and 13 KB; the description ≤ 300 characters
  (`MAX_DESCRIPTION`) and carries no colon-space; the skill name equals its directory, kebab-case,
  ≤ 64 characters.
- F-10: a skill may not call a CLI its role does not ship. `kb.mjs` ships with `kb-index`, which is
  `shared` (`scripts/roles.mjs`), so every role plugin ships it and `roleCliFindings` accepts the
  citation — the prepare step (`build`, `pass`, `coverage`) is therefore documentable, but **only** in
  the placeholder form `<kb-index-skill-dir>/scripts/kb.mjs` (or as `kb.mjs` plus one line that says
  how to resolve it). No other skill's `skills/<x>/scripts/` path may appear in SKILL.md or in
  `references/`.
- **Node 18 is the floor** — `ci-gate-node-18` runs `npm test` on Node 18. No `toSorted`,
  `Object.groupBy`, `import.meta.dirname` or any other Node 20+ API in the new modules.
- Tests: `node --test` with `node:assert/strict`, no mocks; adapters spawn the real script over a
  temp repository made with `mkdtempSync` and cleaned on exit (CODESTYLE §6). New tests go into the
  test file of the module they cover. A name filter is `--test-name-pattern <re>`.
- Exit codes: 0 success, 2 usage, 1 runtime (CODESTYLE §5). A finding is in the output or the JSON.
- Parallelism goes through the `scouts` protocol: one explicit grant with a count, asked once when
  the missions are known; no answer means sequential work in the main context, and the report says so.
- Docs parity (F-16): a new skill needs a backticked mention and a shared-skills entry in
  `README.md`, a `## kb-weave` section and a bumped total in `docs/skills.md`, bumped autoload counts
  in `docs/installation.md`, and exactly one entry in `ROLE_MAP` (`scripts/roles.mjs`).
- `.spec-gate`: this plan is `approved`, so its open tasks define the editable scope; a task closes with an explicit `- Done: <commit>` line.
- Commits: `type(scope): message` (CODESTYLE §8). Documents are English.

## Design — the contract this plan builds

D1. **Division of labor.** The CLI narrows and computes (seconds, free); the agent judges (expensive,
    therefore only over the narrowed set); the script applies the mechanical parts; the agent applies
    the prose parts through its own edits. No step runs without an explicit command, and every wave
    ends with a verification. The split is exact: **the tool writes frontmatter fields and the
    `## Related` region; the agent writes prose** — a lead paragraph, a cross-reference sentence, a
    digest. No task builds a prose writer, and none is planned: an agent-authored edit is recorded
    through `weave.mjs record` (`bodyEdits`, kind + one-line summary) and appears in the wave report
    with before/after quotes taken from the wave's `git diff`, not from the ledger.

D2. **The working set is incremental, and a wave never re-enters itself.** A wave covers the canonical
    documents that `coverage` reports `unprocessed` or `stale` **after a fresh `pass`**, plus their
    candidate neighbours as context. Decisions — accepted **and** rejected, each with a one-line
    reason — are stored against the document's hash. The order that keeps the loop from spinning:
    judge → `apply --write` → `verify` (which runs `build` → `pass` → `audit` → `coverage` → `lint`)
    → **`record` at the post-apply hash**. Writing decisions before the edit would leave every woven
    document `stale` in both ledgers, so the next `plan` would re-propose exactly the wave that just
    landed and `verify` could never answer `verdict: pass`. A document edited by a human afterwards
    is stale again — that is the intended signal, not the loop.

D3. **Edges are typed or they are not written.** The agent picks from a closed list —
    `related`, `depends_on`, `supersedes`, `parent`/`children`, `decisions` — and gives a one-line
    reason. **`depends_on` carries an underscore**: the first plan's `lint` reports a hyphenated
    relation field as a spelling finding, so a wave writing `depends-on` would fail its own verify
    (the alias exists for documents already on disk, not for new ones). The token form is fixed too:
    the target's `id` when it has one, else its **slug** (a path token resolves to nothing — the
    resolver tokenizes it on `/`; corrected by Task 11). A bare similarity score is a candidate, never
    an edge, and a backticked path is a mention, not an edge — under the first plan's ruling a
    mention never makes a document `linked`. The value of the network is "this spec governs that
    plan", "this supersedes that decision", not "these two look alike".

D4. **The taxonomy is owned by the human.** `.kbindex.json` gains `docTypes` and `statuses` (empty by
    default). The skill may *propose* a vocabulary — the values already present in the corpus, plus
    candidates from titles — but writes no `docType` and no `status` outside the approved lists, and
    `lint` reports a document that carries a value outside them. An unapproved taxonomy is not a
    taxonomy; it is noise with a schema. The raw key is fixed: the applier writes **`doc-type`** (the
    field `buildRecord` reads first, and the one no corpus document uses today), while `lint` reads
    **both** `doc-type` and `type` — the corpus's single `type:` document carries a free-text label,
    and a vocabulary must be able to see it.

D5. **Digests are authored where the project asks — by the agent, into the document.** Digest facts
    are prose (3 to 8 facts, each ≤ 240 characters, each ending in a `[§<heading>]` anchor), so the
    agent writes them into the document's frontmatter and the tool stamps `digest-of` with the value
    `kb.mjs digest` prints; the skill never invents a stamp, and no digest text ever enters the
    ledger (the ledger records `digest: authored`). Scope: documents in `digestRequired` namespaces
    always, other documents when the owner asks for a digest wave — the planner already ranks
    documents without a digest. **No `--digests` flag is built in this plan**; the scope is a protocol
    decision, not a CLI switch.

D6. **Body edits are additive-structural; claim changes are findings.** Without asking, the skill may:
    write a lead paragraph where the gist is empty or boilerplate (the convention kb-index already
    states), insert or refresh the `## Related` block, append a cross-reference sentence that names
    the target's id, and normalize a document's frontmatter. It may **not** delete, reword or reorder
    an existing claim, change a number, a status or a decision, or rename a heading. Anything it
    believes should change that way becomes a finding with both sides quoted — the owner's call.
    **The gate contract is untouchable**, and this is a hard rule with a test, not a convention:
    the applier never writes the frontmatter of `docs/plans/**` or `docs/chains/**` (`id`, `children`,
    `status`, `last-updated` — `status:` on a plan is what spec-gate reads to decide whether its tasks
    are open), never writes `status` or `docType` on those documents at all, and never rewrites a
    `- Files:`, `- Done:`, `- Файлы:` or `- Сделано:` line in any body (`hooks/lib/spec-core.mjs`
    treats those lines as its own contract and raises a scope-change note when one is edited).

D7. **Split, merge, rename and move are proposals.** The report names them with evidence — two
    documents about the same element, one document holding unrelated sections, a file whose name
    contradicts its content — and never performs them. The owner decides; a follow-up wave applies.

D8. **Canonical documents only.** A mirror is never read for judgment and never edited; an `exclude`d
    document is never read beyond metadata. The wave report states how many records were skipped and
    why.

D9. **Waves, budget, resumability.** `weave.mjs plan` groups the working set into batches of 10 to 20
    documents by directory affinity, ordered by value: orphans first, then hub candidates, then
    documents without a digest, then the rest. `--limit N` bounds a run; the ledger makes the next run
    pick up where the last stopped. Parallelism is a scout grant with a count, asked once. The first
    wave of this plan is **not** tooled: Task 0 runs the same judgment by hand on one subtree, so the
    cost estimate and the suggestion thresholds are measured before Tasks 1–8 are built.

D10. **Every wave is verified.** `weave.mjs verify` runs `build` → **`pass`** → `audit` → `coverage` →
     `lint` — `pass` before `coverage`, because the wave's own edits changed the hashes and `coverage`
     would otherwise report every woven document `stale` and the verdict could never be `pass` (D2).
     It renders the wave report under the report core: edges by type, metadata written, digests
     authored, body edits with before/after quotes of at most two lines each **taken from the wave's
     `git diff`** (the ledger keeps one-line summaries, never prose), rejections with reasons,
     proposals awaiting a human, and the verdict — `pass` requires coverage `pass` and no broken edge.

D11. **A wave is one commit.** The diff is the review surface; the report is its description. A wave
     that touched a document carrying a digest refreshes it in the same commit.

## Decisions taken by default

Each one is a recommendation the approval may overturn; a change is an edit to this plan before Task 1.

1. **`kb-weave` is `shared` in `ROLE_MAP`** — it edits the whole corpus and any role may need it; the
   role plugins grow by one skill each (analyst 17 → 18, writer 10 → 11, far from the 64-skill cap).
   `writer` is the alternative if the owner wants the corpus-editing duty to sit in one role.
2. **Body edits stay additive-structural (D6).** The owner ruled that bodies may be edited; this
   decision keeps the edit reviewable by forbidding silent changes to meaning. Overturning it means
   accepting prose rewrites in the diff without a finding.
3. **Split/merge/rename/move are proposals (D7)** — as the owner chose.
4. **The taxonomy lives in `.kbindex.json`**, proposed once and approved by the owner; until then the
   skill writes no `docType`.
5. **Digests only where asked (D5)** — `digestRequired` namespaces plus a digest wave the owner asks
   for; no `--digests` flag is built.
6. **Batch size 10 to 20 documents**, `--limit` per run, resumable from the ledger.
7. **Rejections are stored.** Without them every run re-proposes the same noise and pays for it twice.
8. **Markdown only.** kb-index indexes markdown; CSV, JSON, YAML and code are out of scope here (code
   has `codemap`). Extending the weave to other formats is a follow-up, not a hidden task.
9. **The pilot runs on `docs/specs/**`** — ten documents, mostly orphans, low blast radius — before
   the whole corpus is touched. It runs **twice**: by hand in Task 0, before any code exists, and
   tooled in Task 9.
10. **The weave ledger is its own file** (`.kbindex/weave-ledger.json`), never a section of the first
    plan's `link-pass.json` — that file's contract is byte-identical rewrite and "nothing else".
11. **The `## Related` block renders markdown links**, not backticked paths: a link is a typed edge
    and satisfies `linked`; a backticked path is a mention and, under the first plan's ruling, never
    does.
12. **Decisions are recorded after `apply`, at the post-apply hash** (D2) — the alternative leaves
    every woven document stale in both ledgers and makes `verify`'s `pass` unreachable.
13. **The gate contract is untouchable (D6)**: plan and chain frontmatter, `status`/`docType` on
    those documents, and `- Files:` / `- Done:` / `- Файлы:` / `- Сделано:` lines are never written.
14. **The applier writes `doc-type`**; `lint` reads `doc-type` and `type` (D4).

## Review focus

Failure modes this plan implies and no task tests:

- **Semantic drift from body edits** — the largest risk of this plan. Guards: D6 (no silent claim
  changes), the report quoting every edit, digest refresh, one wave per commit. A reviewer reads the
  diff, not the report.
- **Cost on a large repository.** The estimate for this corpus (~0.5–0.7M tokens for 273 canonical
  documents) is an estimate, and the corpus now counts 270; nothing here validates a 5000-document
  run. The brakes are the ledger, `--limit` and the priority order — and the **manual pilot (Task 0)
  exists to measure before any code is built**, which is why it is the first task and not the last.
- **Taxonomy drift.** An agent inventing `docType` values would make the network unqueryable; D4
  makes the approved list the only writable vocabulary, and `lint` catches the rest.
- **Anchor breakage.** Renaming a heading invalidates every digest citing it; D6 forbids it without
  the owner's word. Adding sections is safe — anchors are headings, never line numbers.
- **Stale mirrors.** An edited source document leaves its `roles/**` mirror stale until
  `compliance --fix`; the skill never edits a mirror and says so in the report.
- **Cross-plan coupling.** Tasks 1, 2 and 3 consume the first plan's `lint`, `coverage` and ledger
  shapes. If those change, these tasks change with them — the dependency is named in the header, not
  discovered at execution.
- **The self-invalidating wave** (closed by D2's ordering and D10's `pass`-before-`coverage`): an
  earlier draft recorded decisions before the edit, which left every woven document `stale` in both
  ledgers and made `verdict: pass` unreachable. The residual case is a human edit after the wave —
  that is the intended signal, and the report says so rather than re-proposing silently.
- **Writing into the gate's own contract** (closed by D6's hard rule): a wave that "normalizes" the
  frontmatter of a plan could flip the `status:` spec-gate reads, and a wave that reformats a
  `- Files:` line changes the gate's editable scope. The applier refuses both, with a test.
- **Ledger growth.** Decisions accumulate per document; a corpus of 10k documents with reasons is a
  few megabytes, rewritten per wave. Scoping a wave by prefix is the mitigation, not built here.

## Tasks

### Task 0: the manual pilot — measure before anything is built
- Source: D9, Decision 9, review ruling (5)
- Files: `docs/reviews/2026-12-23-kb-weave-pilot.md`
- Do:
  1. Over `docs/specs/**` only (ten documents), run the first plan's deterministic layer by hand: `kb.mjs build`, `kb.mjs pass`, `kb.mjs coverage --json`, `kb.mjs suggest --all --json`. Read faces and digests first, bodies at anchors — never a linear read.
  2. Judge the way the protocol will: for every document, name the typed edges you would accept (`related`, `depends_on`, `supersedes`, `parent`/`children`, `decisions`), each with a one-line reason, and the candidates you reject with their reasons. **Write nothing into any document** — no frontmatter, no `## Related` block, no ledger; the applier does not exist yet, and a hand edit here would be an unreviewable wave without dry-run, verify or report.
  3. Write the measurement into `docs/reviews/2026-12-23-kb-weave-pilot.md`: documents processed, edges proposed by type, accepted vs rejected with reasons, how many of the first plan's top-k suggestions you actually accepted (that is the number that validates or refutes its similarity floor before it is frozen as a constant), the taxonomy values the subtree really carries, and the cost — wall time and tokens when the host reports them.
  4. Stop and hand the report to the owner. Tasks 1–8 are built only after the owner reads it; a pilot that shows the suggestions are noise must change the first plan's thresholds, not be papered over by a smarter agent.
- Interfaces: consumes the first plan's `coverage` and `suggest --all`; produces the evidence the owner uses to approve or reject building this skill, and the vocabulary proposal Task 9 formalizes.
- Risk: the pilot's own bias — an agent judging its own suggestions. Mitigation: every rejection carries a reason, and the report states the acceptance rate as a number, not as an impression.
- Revert: delete the report file; nothing else was touched.
- Verify: `git status --porcelain` → only `docs/reviews/2026-12-23-kb-weave-pilot.md`; no document under `docs/specs/**` differs from `HEAD`.
- Commit: `docs(reviews): measure a manual weave pilot on the spec corpus`
- Done: 8c9536d

### Task 1: the taxonomy contract — `docTypes` and `statuses`
- Source: D4
- Files: `skills/kb-index/scripts/lib/kb-fs.mjs`, `skills/kb-index/scripts/lib/kb-fs.test.mjs`, `skills/kb-index/scripts/lib/kb-lint.mjs`, `skills/kb-index/scripts/lib/kb-lint.test.mjs`, `skills/kb-index/scripts/kb.mjs`, `skills/kb-index/scripts/kb.mjs.test.mjs`, `.kbindex.json`
- Do:
  1. Write the failing tests first: `readConfig` reads `docTypes` and `statuses` as lists, defaulting to empty; `lint` reports a document whose `docType` or `status` is outside the approved list, and stays silent about both fields while the lists are empty; a malformed value in the config reads as empty (fail-safe, like every other list); the `docType` rule reads **both** raw spellings (`doc-type` and `type`, D4), so the corpus's single `type:` document is seen once a vocabulary exists.
  2. Extend `kb-lint.mjs` with the two rules — the module the first plan's Task 7 creates, so this task is blocked by it.
  3. The owner approved the vocabulary during the Task 0 pilot review, so the lists go into `.kbindex.json` now: `docTypes` = spec, design, plan, adr, guide, arch-review, spec-review, quality-review; `statuses` = draft, proposed, approved, active, done, superseded (a review verdict is a separate `verdict` field, never a status). The corpus's three out-of-list values are reported by `lint`, not rewritten: a plan's `status: deferred` (missing from the list — the owner decides) and the product-layer arch review's sentence-valued `doc-type` and `status`.
- Interfaces: produces the approved-vocabulary check — Task 7's protocol and Task 9's pilot consume it.
- Risk: an empty vocabulary must mean "no constraint", not "everything is invalid" — the default-empty tests are the guard.
- Revert: `git revert` the commit.
- Verify (red): `node --test skills/kb-index/scripts/lib/kb-lint.test.mjs --test-name-pattern "vocabulary"` → fails.
- Verify: `node --test skills/kb-index/scripts/lib/kb-lint.test.mjs` → pass.
- Commit: `feat(kb-index): check docType and status against an approved vocabulary`
- Done: 6e56009

### Task 2: the wave planner — `weave.mjs plan`
- Source: D1, D2, D9
- Files: `skills/kb-weave/scripts/lib/weave-plan.mjs`, `skills/kb-weave/scripts/lib/weave-plan.test.mjs`, `skills/kb-weave/scripts/weave.mjs`, `skills/kb-weave/scripts/weave.mjs.test.mjs`
- Do:
  1. Write the failing tests first: the working set is exactly the canonical documents `coverage` reports `unprocessed` or `stale` **after a fresh `pass`** (a `verdict: unknown` from a stale index plans nothing and says so); a document with stored decisions at its current hash is not in it; batches hold 10 to 20 documents grouped by directory affinity, with no document in two batches; the priority order is orphans, then hub candidates, then documents without a digest, then the rest; each batch carries per document its face, its digest when fresh, its candidates with reasons and its existing edges; `--limit` bounds the run; a missing index answers "not indexed" and plans nothing; the planner writes nothing.
  2. Add the pure module `weave-plan.mjs` over the JSON of `coverage`, `suggest --all` and the index — no I/O of its own. It imports the first plan's lib modules the way `product-index` imports `kb-core`/`kb-fs`; it does not spawn `kb.mjs`.
  3. Wire `weave.mjs plan [--limit n] [--json]`, printing the batches and their sizes. This task creates `skills/kb-weave/` on disk, so **the suite is red from here until Task 8** (see the green declaration).
- Interfaces: consumes the first plan's `coverage --json` keys and `suggest --all --json` entries (contracts named in the header); produces the batch structure Task 7's protocol drives and Task 3 records against.
- Risk: a planner that silently drops documents would make coverage lie; the "no document in two batches, none missing" test is the guard.
- Revert: `git revert` the commit.
- Verify (red): `node --test skills/kb-weave/scripts/lib/weave-plan.test.mjs` → fails (module absent).
- Verify: `node --test skills/kb-weave/scripts/lib/weave-plan.test.mjs skills/kb-weave/scripts/weave.mjs.test.mjs` → pass; then `node skills/kb-weave/scripts/weave.mjs plan --json` → batches covering every canonical document exactly once.
- Commit: `feat(kb-weave): plan waves over the unprocessed and stale documents`
- Done: f2f2116

### Task 3: the decision ledger — accepted, rejected, and why
- Source: D2, D7
- Files: `skills/kb-weave/scripts/lib/weave-ledger.mjs`, `skills/kb-weave/scripts/lib/weave-ledger.test.mjs`, `skills/kb-weave/scripts/weave.mjs`, `skills/kb-weave/scripts/weave.mjs.test.mjs`
- Do:
  1. Write the failing tests first: `weave.mjs record` writes, per document, its hash and `accepted` (`target`, `type`, `reason`), `rejected` (`target`, `reason`), `metadata` (field → value), `bodyEdits` (kind, summary) and `digests` (`authored` — a flag, never the facts) — one-line reasons only, never prose; a second record at the same hash is byte-identical; a rejection is never re-proposed while the hash is unchanged; a changed hash makes the entry stale and the document re-enters the working set; `weave.mjs decisions` reads it back; a malformed ledger reads as empty and is reported, not trusted; **`record` reads the hash the index holds now**, so the protocol's order (apply → verify → record, D2) stores the post-apply hash and a wave does not re-enter its own working set.
  2. Add the pure module `weave-ledger.mjs` over its **own file** `.kbindex/weave-ledger.json` — never a section of the first plan's `link-pass.json`, whose contract is "one entry per canonical document and nothing else" with a byte-identical rewrite. No body text, no digest facts.
  3. Wire `record` and `decisions`; neither touches a document. `clean` removes the ledger with the store.
- Interfaces: consumes Task 2's batches; produces the decision memory Task 4 and Task 5 apply and Task 6 reports.
- Risk: a ledger that outlives a corpus change would replay stale decisions — the hash comparison is the guard, and no verdict is stored. The second risk is the ordering trap of D2: recording before `apply` makes every woven document stale in both ledgers.
- Revert: `git revert` the commit.
- Verify (red): `node --test skills/kb-weave/scripts/lib/weave-ledger.test.mjs` → fails (module absent).
- Verify: `node --test skills/kb-weave/scripts/lib/weave-ledger.test.mjs skills/kb-weave/scripts/weave.mjs.test.mjs` → pass; then `plan` twice over an unchanged corpus → the second run's working set is empty.
- Commit: `feat(kb-weave): remember accepted and rejected link decisions`
- Done: 00e0a22

### Task 4: the frontmatter applier — dry-run by default
- Source: D1, D6
- Files: `skills/kb-weave/scripts/lib/weave-apply.mjs`, `skills/kb-weave/scripts/lib/weave-apply.test.mjs`, `skills/kb-weave/scripts/weave.mjs`, `skills/kb-weave/scripts/weave.mjs.test.mjs`
- Do:
  1. Write the failing tests first: `apply` without `--write` prints the diff and changes nothing; with `--write` it merges fields into the frontmatter preserving key order, quoting style and line endings (a CRLF document stays CRLF); the body is byte-identical after the write; an existing conflicting value is **not** overwritten — it is reported as a finding; a document without frontmatter is refused and reported, never given one silently; a second apply writes nothing (idempotent); a nested map and a quoted value survive untouched; the taxonomy field is written as `doc-type` (D4); **a document under `docs/plans/**` or `docs/chains/**` is refused for every field, and `status`/`docType` are refused on those documents even when the frontmatter is otherwise writable** (D6 — `status:` on a plan is what spec-gate reads).
  2. Add the pure module `weave-apply.mjs` — frontmatter merge over the parsed map and the raw text, so formatting is preserved.
  3. Wire `weave.mjs apply [--write] [--json]`, reading the ledger's accepted metadata.
- Interfaces: consumes Task 3's decisions; produces frontmatter edits Task 6 reports.
- Risk: a formatter that rewrites a whole frontmatter block turns a one-field change into noise and can break a host that parses it — preserving order, quoting and line endings is the guard. The larger risk is writing into the gate's own contract (D6): the refusal tests are the guard, and a refusal is a finding, never a silent skip.
- Revert: `git revert` the commit.
- Verify (red): `node --test skills/kb-weave/scripts/lib/weave-apply.test.mjs` → fails (module absent).
- Verify: `node --test skills/kb-weave/scripts/lib/weave-apply.test.mjs skills/kb-weave/scripts/weave.mjs.test.mjs` → pass; on a fixture, `git diff` after `--write` touches frontmatter lines only.
- Commit: `feat(kb-weave): apply accepted metadata to frontmatter, dry-run by default`
- Done: 39ed988

### Task 5: the `## Related` block — one marked region, idempotent
- Source: D3, D6
- Files: `skills/kb-weave/scripts/lib/weave-related.mjs`, `skills/kb-weave/scripts/lib/weave-related.test.mjs`, `skills/kb-weave/scripts/weave.mjs`, `skills/kb-weave/scripts/weave.mjs.test.mjs`
- Do:
  1. Write the failing tests first: the block is rendered from the accepted edges grouped by type, each line a **markdown link** to the target (the target's id or title as the link text, its path as the href) followed by the one-line reason, inside `<!-- kb-weave:related -->` and `<!-- /kb-weave:related -->` — a link is a typed edge and satisfies the first plan's `linked`; a backticked path would only be a mention and, under its ruling, never would (Decision 11); a re-run replaces exactly that region and never duplicates it; a document without the block gets one appended at the end of the body; a document whose block was edited by hand outside the markers is left alone and reported; nothing else in the body changes; the anchors of existing headings are untouched; **a body line matching `- Files:` / `- Done:` / `- Файлы:` / `- Сделано:` is never rewritten** (D6).
  2. Add the pure renderer `weave-related.mjs`.
  3. Wire it into `apply` behind the same dry-run default.
- Interfaces: consumes Task 3's accepted edges; produces the only body content this tool writes.
- Risk: a block inserted in the wrong place shifts nothing (anchors are headings) but reads badly — appending at the end is the conservative default.
- Revert: `git revert` the commit.
- Verify (red): `node --test skills/kb-weave/scripts/lib/weave-related.test.mjs` → fails (module absent).
- Verify: `node --test skills/kb-weave/scripts/lib/weave-related.test.mjs skills/kb-weave/scripts/weave.mjs.test.mjs` → pass; two consecutive applies over a fixture leave it byte-identical.
- Commit: `feat(kb-weave): render the related block as one marked region`
- Done: e19ae05

### Task 6: verification and the wave report
- Source: D10, D11
- Files: `skills/kb-weave/scripts/lib/weave-report.mjs`, `skills/kb-weave/scripts/lib/weave-report.test.mjs`, `skills/kb-weave/scripts/lib/weave-ledger.mjs`, `skills/kb-weave/scripts/lib/weave-ledger.test.mjs`, `skills/kb-weave/scripts/lib/weave-related.mjs`, `skills/kb-weave/scripts/lib/weave-related.test.mjs`, `skills/kb-weave/scripts/weave.mjs`, `skills/kb-weave/scripts/weave.mjs.test.mjs`
- Do:
  1. Write the failing tests first: `verify` runs build, **`pass`**, audit, coverage and lint **in that order** (D10 — without `pass` before `coverage` every woven document reads `stale` and `pass` is unreachable) and renders the report under the report core — Summary, Findings, Verdict, Next actions; the findings carry edges by type, metadata written, digests authored, every body edit with a before/after quote of at most two lines each **taken from the wave's `git diff`** (the ledger holds one-line summaries, never prose), rejections with their reasons, and the proposals awaiting a human (split, merge, rename, move); the verdict is `pass` only when coverage passes and no broken edge exists, and says which of the two failed otherwise; a `verdict: unknown` from coverage is reported as unknown, never as `pass`; the report states how many records were skipped as mirrors or excluded documents; `verify` writes no document.
  2. Add the pure renderer `weave-report.mjs` over the command outputs. Two shapes settled here: the ledger gained an optional `proposals` list (split/merge/rename/move, one line each, never performed) so the report has a source for the proposals awaiting a human; and the `## Related` href is rendered relative to the document's directory (`docs/a.md` → `b.md`, `docs/plans/p.md` → `../sub/c.md`) — a corpus-root path inside `docs/` resolved to `docs/docs/…` and the verify's broken-edge half caught it.
  3. Wire `weave.mjs verify [--json]`.
- Interfaces: consumes every task above; produces the artifact the owner reviews with the diff.
- Risk: a verdict that hides a failing half is worse than no verdict — the report names each half and its result.
- Revert: `git revert` the commit.
- Verify (red): `node --test skills/kb-weave/scripts/lib/weave-report.test.mjs` → fails (module absent).
- Verify: `node --test skills/kb-weave/scripts/lib/weave-report.test.mjs skills/kb-weave/scripts/weave.mjs.test.mjs` → pass; on a fixture with one broken edge the verdict is not `pass` and names the edge.
- Commit: `feat(kb-weave): verify a wave and render its report`
- Done: 640a414

### Task 7: the skill — protocol, vocabulary, edit rules
- Source: D1, D3, D5, D6, D7, D8, D9
- Files: `skills/kb-weave/SKILL.md`, `skills/kb-weave/references/waves.md`, `skills/kb-weave/references/decisions.md`, `skills/kb-weave/references/edits.md`, `scripts/roles.mjs`, `scripts/roles.test.mjs`, `scripts/compliance.mjs`, `scripts/validator-exemptions.mjs`
- Do:
  1. Write `SKILL.md` as the protocol a fresh agent can run: prepare (build, pass, coverage) → plan → ask the scout grant once → judge per batch (face and digest first, bodies at anchors, never a linear read) → apply (dry-run, then `--write`) → verify → **record at the post-apply hash** (D2) → report. Name the kb-index commands only in the `<kb-index-skill-dir>/scripts/kb.mjs` form (F-10, see Constraints). Pin the report core with the marker line and cite `sh-contracts`'s `references/report-contract.md` in the owner form. Keep it within 220 lines and 13 KB.
  2. `references/waves.md` — batching, priority, budget, resumability, the grant question and the sequential fallback. `references/decisions.md` — the closed edge vocabulary (`depends_on` with an underscore, id-else-path tokens), the one-line reason rule, the taxonomy rule (propose, never invent; `doc-type` is the written key), digests and their stamp. `references/edits.md` — what may be written without asking, what becomes a finding, the hard refusals of D6 (plan and chain frontmatter, `status`/`docType` on them, `- Files:` / `- Done:` lines, headings), the split/merge/rename proposal format, mirrors and excluded documents.
  3. Register the skill: one entry in `ROLE_MAP` (`shared` by default) and one in `REPORT_CORE_SKILLS` — the suite has been red since Task 2 and stays red until Task 8 (see the green declaration); this task removes the "unassigned skill" part of it. Two registry follow-ups the gate named: the shared count in `scripts/roles.test.mjs` (8 → 9) and a `VALIDATOR_EXEMPTIONS` entry in `scripts/validator-exemptions.mjs` (the skill ships tool scripts, not a document-structure checker). What remains after this task is exactly the docs-parity findings Task 8 owns.
- Interfaces: the protocol every later task and every future wave runs under.
- Risk: SKILL.md over budget, or a description with a colon-space, fails the gates — `skill-size` and `compliance` are the check.
- Revert: `git revert` the commit; the skill directory disappears.
- Verify: `node scripts/skill-size.mjs` → no finding for `kb-weave`; `node scripts/compliance.mjs` → the only findings are the docs-parity ones Task 8 owns.
- Commit: `feat(kb-weave): the skill protocol, vocabulary and edit rules`
- Done: a4dc675

### Task 8: docs parity and the role mirrors
- Source: F-16 docs parity
- Files: `README.md`, `docs/skills.md`, `docs/installation.md`, `skills/kb-weave/references/decisions.md`, `.minimax-plugin/plugin.json`, `roles/**`, `docs/skill-index.md`, `docs/KNOWLEDGE-MAP.md`
- Do:
  1. Add the backticked mention and the shared-skills entry to `README.md`, a `## kb-weave` section and a bumped total to `docs/skills.md`, and the bumped autoload counts to `docs/installation.md`.
  2. After the source commits: `node scripts/compliance.mjs --fix` to regenerate `roles/**` and `docs/skill-index.md`, then `node skills/kb-index/scripts/kb.mjs build`.
  3. **The host manifests carry an explicit skill list**: `.minimax-plugin/plugin.json` gained `skills/kb-weave/SKILL.md` (the hooks-manifest test compares the list with the tree), and the map is rendered from the tracked corpus — so it is regenerated **after** the new `roles/**/skills/kb-weave` files are committed (before that they are untracked and `trackedOnly` leaves them out).
- Interfaces: consumes Task 7; makes the whole suite green from here on.
- Risk: `--fix` refuses a dirty `skills/` tree — run it after the sources are committed, in its own commit.
- Revert: `git revert` both commits, then `node scripts/compliance.mjs --fix`.
- Verify: `npm test` → exit 0.
- Commit: `docs(kb-weave): register the skill in the docs` + `docs(kb-weave): regenerate the role mirrors, catalog and knowledge map` + `chore(kb-weave): add the skill to the minimax manifest`
- Done: 114143c, f2f9c15, 9e6de65, 79e8969

### Task 9: the first tooled wave on `docs/specs/**`
- Source: D9, Decision 9
- Files: `docs/specs/**`, `.kbindex.json`
- Do:
  1. Run the skill on the subtree only, with a small scout grant or solo — the owner's call at run time. Judge, apply with `--write`, verify, then record at the post-apply hash (D2). Compare the outcome with Task 0's manual measurement: the acceptance rate and the cost are the numbers that say whether the machinery pays for itself.
  2. Report what the wave measured: documents processed, edges by type, rejections with reasons, metadata and digests written, body edits with quotes, proposals awaiting a decision, and the cost (wall time, and tokens when the host reports them).
  3. Propose a `docTypes` and `statuses` vocabulary from what the subtree actually carries — the owner approves it before any `docType` is written anywhere; once approved, the lists go into `.kbindex.json` (which is why that file is in scope here).
  4. Stop. The rest of the corpus waits for the owner's word.
- Interfaces: the first real exercise of Tasks 1 to 8, and the second measurement after Task 0.
- Risk: the wave edits ten real documents — the diff is the review, and the wave is one commit.
- Revert: `git revert` the wave commit and drop the approved vocabulary from `.kbindex.json`.
- Verify: `node skills/kb-weave/scripts/weave.mjs verify` → `verdict: pass`; `git diff --stat HEAD~1` → only `docs/specs/**` and `.kbindex.json`; `node skills/kb-index/scripts/kb.mjs health` → `verdict: pass`.
- Commit: `docs(specs): weave the spec corpus (first tooled wave)` (docs/specs only) + `docs(kb-index): refresh the knowledge map after the weave wave`
- Done: d4508a9, 4efb179
- Wave measurements: 10 documents judged (the Task 0 decisions), 11 accepted `related` edges, 35 rejected candidates with reasons, 7 documents gained the marked `## Related` block (46 added lines, body untouched), 0 metadata fields and 0 digests (nothing asked for), 0 proposals; verify `verdict: pass`, 0 broken links; after the wave `coverage`: 81 → 89 linked, 68 pending, 123 mentioned; `audit`: strict orphans 199 → 192, canonical 281; lint reports 262 findings corpus-wide (vocabulary + no-id across skills — the report, not a gate).
- Execution note: the planner's working set comes from `coverage` (`unprocessed` or `stale`), and a fresh `pass` marks every canonical document processed — so `weave.mjs plan` answered 0 documents and the subtree wave was driven by the Task 0 decisions instead. `references/waves.md` promises a prefix scope that is not built; a follow-up should add `plan --prefix <dir>` (or derive the weave working set from the weave decision ledger rather than the link pass).

### Task 10: full suite green
- Source: plan rule (multi-task plans end with the full-suite gate)
- Do:
  1. Run the whole chain. This task **edits nothing and commits nothing**: a failure belongs to the task that introduced it and is fixed there, in that task's file list — a task without a `- Files:` line opens no scope, so a fix committed from here would be blocked by the gate.
- Risk: none; the task adds no change of its own.
- Verify: `npm test` → exit 0, no previously-passing test regressed; `node skills/kb-index/scripts/kb.mjs health` → `verdict: pass`.
- Done: 4efb179 (branch tip of the last code/docs task). Full suite on the branch: \`npm test\` 1381 pass / 5 fail — the same five failures \`main\` has on this macOS machine (the \`/var\` → \`/private/var\` tmpdir symlink in product-index / product-gate / plan-context; confirmed against a clean clone of \`main\`); on ubuntu CI they pass. A clean clone of \`feat/kb-weave\`: compliance and skill-size green, map parity green, \`pass\` 279/279, coverage \`verdict: pass\`, audit 0 broken links / 0 mirror findings, the gates leave the tree untouched. 63 weave tests, none failing; the vocabulary check reports 3 out-of-list values in the corpus (a plan's \`status: deferred\` and the product-layer arch review's sentence-valued \`doc-type\`/\`status\`), left as findings for the owner.

### Task 11: the review findings of the branch (2026-12-23)
- Source: the branch review of PR #74 — the findings the owner asked to fix on 2026-12-23. This task opens the files the review touched; the fixes themselves are its "Do" list.
- Files: `skills/kb-weave/scripts/weave.mjs`, `skills/kb-weave/scripts/weave.mjs.test.mjs`, `skills/kb-weave/scripts/lib/weave-apply.mjs`, `skills/kb-weave/scripts/lib/weave-apply.test.mjs`, `skills/kb-weave/scripts/lib/weave-related.mjs`, `skills/kb-weave/scripts/lib/weave-related.test.mjs`, `skills/kb-weave/scripts/lib/weave-ledger.mjs`, `skills/kb-weave/scripts/lib/weave-ledger.test.mjs`, `skills/kb-weave/scripts/lib/weave-plan.mjs`, `skills/kb-weave/scripts/lib/weave-plan.test.mjs`, `skills/kb-weave/scripts/lib/weave-report.mjs`, `skills/kb-weave/scripts/lib/weave-report.test.mjs`, `skills/kb-weave/SKILL.md`, `skills/kb-weave/references/waves.md`, `skills/kb-weave/references/decisions.md`, `skills/kb-weave/references/edits.md`, `roles/**`
- Do:
  1. `apply [<decisions.json|->]` reads its decisions from the file (the ledger stays the source when no argument is given), so the documented flow — judge → apply → verify → record at the post-apply hash — can actually write; SKILL.md and the usage text carry the argument.
  2. `apply` writes only to canonical documents of the index: a ledger path that is not a canonical record (unknown, a mirror, an excluded document), a non-canonical spelling (`./`, a backslash, `..`) and a missing file are findings, never writes; the D6 refusal is checked on the normalized path.
  3. `record` skips mirrors and excluded documents (D8).
  4. The taxonomy is enforced at write time (D4): `docType` normalizes to `doc-type`, a `doc-type`/`status` outside the approved lists is a finding (an unapproved, empty list refuses both), and a metadata field name that is not a plain identifier is a finding.
  5. The edge type must come from the closed list; an unresolved or ambiguous target and an href that leaves the corpus root are findings, not rendered lines.
  6. The `## Related` markers are matched line-anchored and outside fenced code — a document that merely mentions them is left alone and reported (never silent).
  7. `applyMetadata` preserves the file's existing line endings (the body stays byte-identical on a mixed-EOL document) and reads a quoted scalar with its escapes, so a re-apply does not report a false conflict.
  8. `plan` derives its working set from the weave decision ledger (canonical documents without a decision at their current hash), scoped by `--prefix <dir>`; the stale-index refusal stays. The documented prepare step no longer empties the plan.
  9. Unknown flags and extra positional arguments are usage errors (exit 2).
  10. SKILL.md, the references and the usage text follow; a regression test per fix in the test file of the module it covers; then `node scripts/compliance.mjs --fix` (the derived `roles/**` and `docs/skill-index.md` follow).
- Interfaces: consumes the first plan's `coverage` and `suggest` as before; produces the same ledger and the same wave report.
- Risk: `apply` is the only tool in this repository that writes documents — every refusal must be a finding the owner can read, never a silent skip.
- Revert: `git revert` the commit, then `node scripts/compliance.mjs --fix`.
- Verify: `node --test skills/kb-weave/scripts/weave.mjs.test.mjs skills/kb-weave/scripts/lib/weave-apply.test.mjs skills/kb-weave/scripts/lib/weave-related.test.mjs skills/kb-weave/scripts/lib/weave-ledger.test.mjs skills/kb-weave/scripts/lib/weave-plan.test.mjs skills/kb-weave/scripts/lib/weave-report.test.mjs` → pass; `node scripts/skill-size.mjs` → no finding for kb-weave; `node scripts/compliance.mjs` → no finding; `npm test` → exit 0.
- Commit: `fix(kb-weave): the review findings — apply reads its decisions, the write path is validated, the markers are line-anchored`
- Done: 0ca3157. Result on the branch: the six weave suites pass (64 tests); `skill-size` and `compliance` report no finding; `npm test` 1407 pass / 2 fail — both `copy-skills` failures are environmental on this Windows machine (`scripts/copy-skills.sh: line 65: node: command not found`), unrelated to this task.

## Revert

Undos in reverse execution order, then one post-rollback verify:

- Task 9: `git revert` the wave commit — the ten documents return to their previous text, and the approved vocabulary leaves `.kbindex.json` with it.
- Task 8: `git revert` both commits, then `node scripts/compliance.mjs --fix` to bring the mirrors and `docs/skill-index.md` back.
- Task 7: `git revert` the commit — the skill and its two registry entries disappear together.
- Task 6, 5, 4, 3, 2: `git revert` each commit in that order; the weave CLI disappears and `.kbindex/weave-ledger.json` is deleted (the first plan's `link-pass.json` was never touched by this plan).
- Task 1: `git revert` the commit — the vocabulary check leaves `lint`.
- Task 0: delete `docs/reviews/2026-12-23-kb-weave-pilot.md`; no document was edited by it.
- After rollback: `node skills/kb-index/scripts/kb.mjs build && npm test` → the index rebuilds and the chain is green.
