---
id: knowledge-control-specialist
children: []
status: approved
last-updated: 2026-12-07
---

# Knowledge control in kb-index — implementation plan (specialist)

- Date: 2026-12-07
- Status: approved — the user approved execution on 2026-12-07 («implement plan»); the frontmatter flip records it
- Specs: none — no spec chain exists for this feature; the Design section of this file is the source of record
- Repository: specialist
- Branch: `feat/knowledge-control` — from `main` @ `7658aa3`, created before Task 1. A worktree is optional: the hosts' hooks run from the installed plugin cache, not from this tree. The exception is a pi or oh-my-pi session wired to this checkout by a live path — it picks the branch's extension up after a reload.
- Execution: one task = one commit, in order; each task is executable by a fresh agent holding this plan alone.
- Ambiguity: on an ambiguity the Design section does not cover — halt and ask. Silence is not an option.
- Green on the branch tip, stated before Task 1: every task's own tests pass at its commit; `npm test` as a whole is green from Task 12 on. The role mirrors under `roles/analyst/` regenerate only from a clean `skills/` tree (`scripts/compliance.mjs`, the WIP guard), so they follow the last source commit in one catch-up — a mirror regenerated after every task would double the commits for the same tree.
- After Task 13: `spec-review` on the branch. The release train — 0.50.0 through `node scripts/version.mjs set`, `compliance --fix`, the PR, the tag, the ZCode cache relink — runs on the user's word, as it did for 0.49.0.

## Source of record

The user's idea of 2026-12-07: a summarization layer between the index and the raw
documents — index → what a document knows → the body — grown in the same conversation into
a knowledge-control system: digests that are checked for freshness and grounding, not only
stored. No business, system, or repo spec exists for it, and the user asked for the plan
directly. So the numbered items of the Design section are what the tasks cite. Task 9
graduates them into `docs/kb-index-design.md`, the design record this repository keeps for
kb-index, and the rationale survives the conversation.

Two things the conversation got wrong are corrected here, not carried forward: an anchor in
a digest is a heading, never `§heading:line` (D4), and the pilot namespace is the design
notes, not `docs/decisions/` (Decisions, item 1).

## Constraints

Only what shapes the code. Sources: `CODESTYLE.md`, `docs/kb-index-design.md`, and the
gates themselves. Line numbers are those of `7658aa3`.

- Zero npm dependencies, ESM, imports with the `node:` prefix (CODESTYLE §4). The CLI
  writes inside `.kbindex/` only — never a document (`docs/kb-index-design.md` §12): the
  stamp is printed for a person or an agent to paste, not written by the tool.
- The pure core stays without I/O (`skills/kb-index/scripts/lib/kb-core.mjs`); the file
  layer is `kb-fs.mjs`; a hook adapter imports the core from the skill's directory
  (CODESTYLE §2; `hooks/lib/kb-gate-core.mjs:17`).
- `index.json` is a machine contract that hooks read at every Stop: fields are added,
  none is renamed, `"schema": 1` stays. A record-shape change bumps `INDEX_SHAPE_VERSION`
  (`kb-core.mjs:794`), or an incremental build reuses records of the old shape.
- An excluded document (`exclude` in `.kbindex.json`) gives up everything derived from its
  body — the digest with the rest (`docs/kb-index-design.md` §12).
- Hashes normalize line endings before hashing (`computeHash`, `kb-core.mjs:324`): a CRLF
  checkout is not a stale digest.
- Exit codes: 0 — success, 2 — usage, 1 — runtime (CODESTYLE §5). A finding is in the
  output or the JSON, not in the exit code. A hook error never blocks; a block names the
  way forward.
- Tests: `node --test` with `node:assert/strict`, no mocks; adapters spawn the real script
  over a temp repository made with `mkdtempSync` and cleaned on exit (CODESTYLE §6). A
  regression of new behavior is captured by a test in the same commit. New tests go into
  the existing test files; `package.json` is untouched.
- CI runs Node 22: `node --test` takes file arguments, never a positional directory.
- SKILL.md stays within 220 lines and 13 KB and every relative link resolves
  (`scripts/skill-size.mjs`). The description stays under 1024 characters and carries no
  colon-space in it (compliance `MAX_DESCRIPTION`; the pi host rejects `: ` in an unquoted
  description).
- Commits: `type(scope): message` (CODESTYLE §8).
- `docs/decisions/` is the user's uncommitted work: nothing in this plan stages, edits, or
  deletes it.

## Design — the contract this plan builds

D1. **Three layers.** The index holds a document's face (id, title, gist, anchor). A new
    middle layer holds what the document knows — 3 to 8 facts. The body stays the raw
    layer. An agent answers from the middle layer and opens the body only at an anchor, to
    quote.

D2. **The digest lives in the frontmatter.** `digest` is a list of facts; a single string
    counts as one fact. Each fact is one claim, ends with at least one anchor
    `[§<heading>]`, and is at most 240 characters long. The limits are constants in the
    core (`DIGEST_LIMITS`), not configuration.

D3. **The stamp.** `digest-of` is the hash of the body — the text after the frontmatter —
    with line endings normalized. The body and not the whole file, for two reasons: the
    digest is part of the file, so a whole-file hash would go stale on every rewrite of
    the digest; and a metadata edit (a status flip, an alias) leaves the body intact, so
    the digest stays valid. The stamp does not depend on the digest text — the workflow
    "edit the body → ask for the stamp → write the facts" works in any order.

D4. **Anchors are headings, never line numbers.** An anchor names an ATX heading of the
    body by its exact text, outside fenced code. A `§heading:line` anchor would rot
    silently: growing the frontmatter shifts every absolute line while the body hash stays
    equal, so the digest would read fresh over dead anchors. A heading moves only when the
    body changes, and a changed body is stale by definition.

D5. **The verdict of one document.** A state — `none` (no digest), `unverified` (a digest
    without a stamp), `stale` (the stamp differs from the body hash), `fresh` (equal) — and
    a list of issues: a fact with no anchor, an anchor whose heading the body does not
    carry, a fact over the length limit, more facts than the cap. A document in a required
    namespace passes the contract when it is `fresh` and has no issues.

D6. **The record.** Four fields join the index record: `digest` (the facts), `digestOf`
    (the stamp), `bodyHash`, `digestIssues`. `INDEX_SHAPE_VERSION` goes from 2 to 3. An
    excluded document records `digest: []`, `digestOf: ""`, `digestIssues: []` and keeps
    its `bodyHash`. The digest is harvested from every document that carries one; only the
    contract — `health`, the gate, the consumer — is scoped by `digestRequired`.

D7. **The commands.** `kb.mjs digest <path|id> [--json]` prints the verdict of one
    document, read live from the file rather than from the index: the index may lag an
    edit, and the stamp must reflect the current body. `kb.mjs health [--json]` prints the
    contract over the required namespaces — coverage (`none`, `unverified`), freshness
    (`stale`), grounding (issues) — and a `verdict: pass | fail`. It exits 0; the verdict
    is the output. A search hit of a document with a fresh digest carries a `digest` tag,
    or the agent never learns that the middle layer exists.

D8. **The chain.** `supersedes` joins the relation fields: the new document names the old
    one, the resolver and the graph treat it like `parent` or `depends_on`, and `related`
    and `path` show it. `chainFindings` checks it both ways — a token that resolves to no
    document or to several, and a superseded document whose `status` does not start with
    `superseded`. The findings report in `audit`, next to broken links: the chain contract
    is structural and does not depend on a namespace.

D9. **The consumer.** When an approved plan has open tasks, `plan-context` names the
    documents that the open plan files cite in backticks, that sit in a required namespace,
    and that are below the contract — one line, at most three names: read their bodies,
    not their digests. It is the first hook to read the index as the API that
    `docs/kb-index-design.md` §13 promised.

D10. **The gate.** The Stop block carries the digest verdict in the same message as the
    stale index, because the plugin blocks once per turn: the kb-gate hook skips its check
    while `stop_hook_active` is set (`hooks/lib/kb-gate.mjs:21`), so a verdict that waits
    for a fresh index never fires. The verdict judges every required document from the
    disk, not from the index: a record whose mtime and size still match the file is
    trusted, a suspect is re-read. The way forward is one sequence — refresh each digest
    (`kb.mjs digest <document>` prints what is wrong and the stamp), then rebuild once,
    because the refreshed frontmatter changes the documents. A project without
    `digestRequired` is untouched.

D11. **The roll-out — the gate comes second.** The contract is built and reported before
    it blocks: harvest, read path, report, the digests themselves, the consumer, and the
    gate last. A namespace is required only when its documents carry digests. The pilot is
    `docs/*-design.md`.

The shape an author writes:

```yaml
---
id: REQ-015
title: Pass-through point
status: draft
digest:
  - "The point serves vehicles under 3.5 t only; heavier ones go to the north gate. [§Scope]"
  - "The checkpoint answers the carrier within 20 minutes. [§Service level]"
digest-of: 147d1d94fceb
---
```

## Decisions taken by default

Each one is a recommendation that the approval may overturn; a change is an edit to this
plan before Task 1.

1. **The pilot is the four design notes, not `docs/decisions/`.** An ADR has no frontmatter
   — its header is a bullet list (`skills/adr/references/adr-format.md`) — and the only
   home of a digest that does not hash itself is the frontmatter (D3). The decision corpus
   joins as the second namespace when the `adr` format admits a digest block. That is a
   ruling on the `adr` skill and on the user's uncommitted ADR-0001, not a task here.
2. **No quote requirement in v1.** A fact proves that its section exists, not that the
   claim is true. A mandatory verbatim quote per fact would make that mechanical, at twice
   the digest. Task 11's grounding assertion watches for invented facts; quotes become a
   contract if the watch sees them.
3. **The chain contract reports in `audit`, not in `health`.** It is structural (D8).
4. **No line in `tech-writer`.** The Stop block already names the way forward, and a host
   without the gate reads the duty in the kb-index skill; a third copy of the instruction
   waits for a measured need.
5. **Only `supersedes` joins the relations.** `contradicts` and `refines` wait for a
   document that draws them — an edge nobody draws is dead vocabulary.

## Not adopted (and why)

- **A new skill.** The contract lives in `kb.mjs` and the kb-index skill; a 33rd skill is
  permanent maintenance surface for a capability the analyst role already owns
  (CODESTYLE §6).
- **An LLM in the check.** A checker that is not deterministic cannot gate a turn. The
  model writes digests at write time; it never grades them.
- **Automatically detected contradictions between digests.** A semantic comparison is the
  vector search the user ruled out on 2026-12-03. A `contradicts` edge is data a person
  draws, not a machine inference.
- **A separate store or the hub.** The control runs on the repository's own `.kbindex/`;
  the central store is its own spec chain and its decision is still pending. The four
  record fields are shaped so that a hub snapshot can carry them unchanged.
- **Topic-level syntheses across documents.** A digest of several documents goes stale when
  any of them changes; per-document digests first.
- **The digest in the body of `search` output.** Eight facts per hit would spend the budget
  the index exists to save; the tag points at `kb.mjs digest`.

## Review focus

Failure modes the design implies and no task tests — for qa and arch-review; the gate
ignores this section.

- **The stamp covers the body only.** A status flip (`proposed` → `accepted`) leaves a fact
  that says "the ruling is pending" fresh. The rule is a line of doctrine in the authoring
  guide: a fact never restates the status, the face carries it next to the digest. Nothing
  checks it.
- **A heading anchor proves the section exists, not the claim.** An invented fact that
  cites a real heading passes fresh and grounded (Decisions, item 2).
- **A digest written by an agent that misread the document is fresh, grounded, and wrong.**
  Only a reader sees it; Task 11 grades quotes, not judgement.
- **Every digest refresh makes the index stale** — the frontmatter is part of the file
  hash. On a host with the Stop gate that is one more rebuild in the same continuation. On
  OpenCode, which has no turn-end interception, the staleness waits for the next manual
  build, as it does today.
- **The two-stage trust shares the index gate's blind spot.** A file replaced within one
  mtime tick with the same size keeps the verdict of its record.
- **The pi and oh-my-pi adapter cannot run in this repository's tests.**
  `scripts/check-extensions.mjs` checks imports and balance only. The live check belongs to
  the user's session after a reload.
- **plan-context sees backticked paths only.** A plan that cites a document by its id is
  not checked.
- **`docs/skills.md` and `docs/hooks.md` change every release** and stay outside the pilot
  for that reason: a digest per release is a tax, not knowledge.

## Tasks

### Task 1: the index record carries the digest, its stamp, and its issues
- Source: [design §D2, §D3, §D5, §D6]
- Files: `skills/kb-index/scripts/lib/kb-core.mjs`, `skills/kb-index/scripts/lib/kb-core.test.mjs`, `skills/kb-index/scripts/kb.mjs`, `skills/kb-index/scripts/kb.mjs.test.mjs`, `docs/plans/2026-12-07-knowledge-control-specialist.md`
- Do:
  1. Tests first, in `kb-core.test.mjs`: `parseDigest` (a list, a single string, an absent
     field, non-string items dropped); `digestIssues` (no anchor, a live anchor, a heading
     the body does not carry, a fact over the limit, more facts than the cap);
     `digestState` (the four states); `buildRecord` on a document with a digest writes the
     four fields of D6; a metadata-only edit leaves `bodyHash` equal and a body edit moves
     it; an excluded document records the empty digest and keeps its `bodyHash`.
  2. `kb-core.mjs`: the pure functions of D5 — `parseDigest(data)`, `digestIssues(digest,
     body)`, `digestState({ digest, digestOf, bodyHash })` — and `DIGEST_LIMITS`.
     `buildRecord` writes the four fields of D6. The provenance comment of
     `INDEX_SHAPE_VERSION` gains the line "3 — the digest fields", and the constant becomes
     3.
  3. `kb.mjs`: the build report gains one line — `digest: N fresh, N stale, N unverified,
     N none`.
  4. `kb.mjs.test.mjs`: the report line; an index written in the shape of 2 is rebuilt in
     full, nothing reused — the test at the tail of the file that proved it for `aliases`.
  5. The commit carries this plan file onto the branch: it is untracked on `main` until
     then.
- Interfaces: produces the record fields `digest`, `digestOf`, `bodyHash`, `digestIssues`
  (read by Tasks 2 and 4, and through them by Tasks 5 and 7) and the pure functions
  `parseDigest`, `digestIssues`, `digestState` (called by Tasks 2 and 4).
- Verify (red): `node --test skills/kb-index/scripts/lib/kb-core.test.mjs` → exit 1, the
  new digest tests fail before the functions exist.
- Verify: `node --test skills/kb-index/scripts/lib/kb-core.test.mjs skills/kb-index/scripts/kb.mjs.test.mjs`
  → exit 0. `node skills/kb-index/scripts/kb.mjs build` → exit 0, and the report carries
  `digest: 0 fresh, 0 stale, 0 unverified, <N> none`, where `<N>` is the document count of
  the report's first line.
- Commit: `feat(kb-index): the record carries the digest, its stamp, and its issues`

### Task 2: `digest` — the middle layer, read live with its verdict
- Source: [design §D4, §D5, §D7]
- Files: `skills/kb-index/scripts/lib/kb-fs.mjs`, `skills/kb-index/scripts/lib/kb-fs.test.mjs`, `skills/kb-index/scripts/kb.mjs`, `skills/kb-index/scripts/kb.mjs.test.mjs`
- Do:
  1. `kb-fs.mjs`: `readDigest(projectDir, relPath)` — the live verdict of one document.
     The file is read and the frontmatter split; the result is `{ digest, digestOf,
     bodyHash, issues, state }`, built from Task 1's pure functions. A missing file or one
     without frontmatter reads as state `none`.
  2. `kb.mjs`: the `digest <path|id> [--json]` command. A relative path is used as is when
     the file exists; anything else resolves through `resolveTarget`, and an unknown or
     ambiguous argument exits 1 with the messages `related` prints. The text output is the
     path; a `digest:` line in one of four wordings — `fresh — digest-of <8 chars> matches
     the body`, `STALE — the body changed after the digest was written (digest-of <8
     chars>, body <8 chars>)`, `unverified — the digest carries no digest-of stamp`,
     `none — the document carries no digest`; the numbered facts; the per-fact issue lines
     under an `issues: N` head; last, always, `body hash: <40 hex>` — the stamp to paste.
     `--json` returns the same data as one object.
  3. `kb.mjs`: a search hit whose record is `fresh` carries a `digest` tag beside the
     status and the type in the text output, and a `digest` field in `--json`.
  4. The usage text and the header comment of `kb.mjs` list the command.
  5. Tests in the two existing files: the four wordings; a fact whose heading is gone;
     `--json`; the unknown target; the path-first rule for a document the index does not
     carry yet; the search tag.
- Interfaces: consumes the pure functions of Task 1. Produces `readDigest(projectDir,
  relPath)` — the live half of the two-stage verdict in Tasks 4, 5, and 7.
- Verify (red): `node skills/kb-index/scripts/kb.mjs digest docs/kb-index-design.md` →
  exit 2, `kb-index: unknown command "digest"`.
- Verify: `node --test skills/kb-index/scripts/kb.mjs.test.mjs skills/kb-index/scripts/lib/kb-fs.test.mjs`
  → exit 0. `node skills/kb-index/scripts/kb.mjs digest docs/kb-index-design.md` → exit 0
  and three lines: the path, `digest: none — the document carries no digest`,
  `body hash: <40 hex>`.
- Commit: `feat(kb-index): the digest command — the middle layer, read live with its verdict`

### Task 3: the `supersedes` edge — a typed link, audited both ways
- Source: [design §D8]
- Files: `skills/kb-index/scripts/lib/kb-core.mjs`, `skills/kb-index/scripts/lib/kb-core.test.mjs`, `skills/kb-index/scripts/kb.mjs`, `skills/kb-index/scripts/kb.mjs.test.mjs`
- Do:
  1. `RELATION_FIELDS` gains `"supersedes"`. Nothing else changes for the resolver, the
     graph, `related`, and `path` — they read the list.
  2. `chainFindings(records, refs)` in `kb-core.mjs`: for every record carrying
     `supersedes`, a token that resolves to no document or to several, and a resolved
     target whose `status` does not start with `superseded`. Each finding is one string
     naming the record, the token, and the target. An unresolved token of `supersedes` is a
     finding, where the same token in any other relation field is free text that
     `resolveRefs` discards — the function must see the tokens the resolver drops.
  3. `auditReport` gains `supersession`, computed from the refs it already resolves;
     `renderAudit` prints `supersession: N` with the lines under it, and the `--json`
     object carries the field.
  4. Tests: resolution by id and by slug; `related` prints `→ supersedes:`; the two
     findings; a pair whose old document says `superseded by ADR-0002` passes;
     `audit --json` carries the field.
- Verify (red): `node --test skills/kb-index/scripts/lib/kb-core.test.mjs` → exit 1 on
  the `chainFindings` tests.
- Verify: `node --test skills/kb-index/scripts/lib/kb-core.test.mjs skills/kb-index/scripts/kb.mjs.test.mjs`
  → exit 0. `node skills/kb-index/scripts/kb.mjs audit` → a `supersession: 0` line.
- Commit: `feat(kb-index): the supersedes edge — a typed link, audited both ways`

### Task 4: `health` — coverage, freshness, and grounding over the required namespaces
- Source: [design §D5, §D6, §D7, §D11]
- Files: `skills/kb-index/scripts/lib/kb-fs.mjs`, `skills/kb-index/scripts/lib/kb-fs.test.mjs`, `skills/kb-index/scripts/kb.mjs`, `skills/kb-index/scripts/kb.mjs.test.mjs`
- Do:
  1. `.kbindex.json` gains `digestRequired` — a list of glob patterns read with the same
     matcher as `exclude`. `readConfig` in `kb-fs.mjs` defaults it to `[]`.
  2. `kb-fs.mjs`: `digestVerdict(projectDir, relPath, record)` — the two-stage verdict.
     The file's mtime and size still equal the record's → the verdict is read from the
     record's four fields. Otherwise — or when the record carries no `digestOf` field, a
     shape older than 3, or there is no record at all — `readDigest` re-reads the file.
  3. `kb.mjs`: the `health [--json]` command. The scope is every markdown path of the
     corpus that matches a `digestRequired` pattern. An excluded path in the scope is
     reported under `excluded` and fails the verdict — the configuration contradicts
     itself. The text output is a line per contract — `coverage`, `freshness`,
     `grounding` — the documents below the contract with their state and issues, and
     `verdict: pass` or `verdict: fail`. With no `digestRequired` it is one line saying
     that nothing is required and `verdict: n/a`. `--json` returns the same data as one
     object. An absent index is built first, as `search` does. The exit code is 0.
  4. The usage text and the header comment list the command.
  5. Tests in the two existing files: no configuration; all fresh; each state counted under
     its contract; an issue counted under grounding; a record made stale on disk after the
     build is re-read, not trusted; a required path that is also excluded; `--json`.
- Interfaces: consumes `readDigest` (Task 2) and the record fields (Task 1). Produces
  `digestVerdict` and the configuration field — Tasks 5 and 7 call the first and read the
  second.
- Verify (red): `node skills/kb-index/scripts/kb.mjs health` → exit 2,
  `kb-index: unknown command "health"`.
- Verify: `node --test skills/kb-index/scripts/kb.mjs.test.mjs skills/kb-index/scripts/lib/kb-fs.test.mjs`
  → exit 0. `node skills/kb-index/scripts/kb.mjs health` → exit 0 and the line
  `digestRequired is not configured — nothing to hold to the contract`.
- Commit: `feat(kb-index): health — coverage, freshness, and grounding over the required namespaces`

### Task 5: the Stop gate carries the digest verdict — one block, the whole way forward
- Source: [design §D10]
- Files: `hooks/lib/kb-gate-core.mjs`, `hooks/lib/kb-gate-core.test.mjs`, `hooks/lib/kb-gate.mjs`, `hooks/lib/kb-gate.test.mjs`
- Do:
  1. `digestStaleness(projectDir, paths)` in `kb-gate-core.mjs`: `null` when the project
     has no index or no `digestRequired`; otherwise the required documents below the
     contract as `[{ path, state, issues }]` — `null` when every one passes. `paths` are
     the corpus paths the index half already listed, so the hook runs `git ls-files` once.
     Each document is judged with Task 4's `digestVerdict`; an excluded required path
     counts as below the contract.
  2. `gateMessage({ staleness, digests }, cliPath, projectDir)` in the same file — the one
     block text. The stale-index sentence stays exactly as it is today. When `digests` is
     not null, the message also carries `digests below the contract: N` with the paths and
     their states, and the way forward: refresh each digest with `node "<cli>" digest
     "<document>"` — it prints what is wrong and the stamp — then rebuild once with the
     `build` command and `--project`. With no staleness the message starts at the digest
     sentence.
  3. `hooks/lib/kb-gate.mjs` computes both verdicts and prints `gateMessage`. The
     `stop_hook_active` fuse and the fail-safe catch stay as they are.
  4. Tests in the two existing files: no configuration — the behavior of today, byte for
     byte; a stale digest under a fresh index — exit 2 with the digest sentence; both
     stale — one message carrying both halves, the digest sentence before the rebuild
     command; all fresh — silence; a required document that is excluded — blocked.
- Interfaces: produces `digestStaleness(projectDir, paths)` and `gateMessage(...)`. Task 6
  migrates the Codex and pi adapters onto them.
- Risk: a wrong verdict here blocks legitimate work at the end of every turn in the
  project. The tests pin each branch of the verdict, and the fail-safe catch stays.
- Verify (red): `node --test hooks/lib/kb-gate.test.mjs` → exit 1: the stale-digest test
  gets exit 0 where 2 is expected.
- Verify: `node --test hooks/lib/kb-gate-core.test.mjs hooks/lib/kb-gate.test.mjs` →
  exit 0.
- Commit: `feat(kb-gate): the Stop block carries the digest verdict — one block, the whole way forward`

### Task 6: the Codex and pi gates print the same block
- Blocked by: task 5
- Source: [design §D10]
- Files: `hooks/lib/kb-gate-codex.mjs`, `hooks/lib/kb-gate-codex.test.mjs`, `extensions/kb-gate.ts`
- Do:
  1. The Codex adapter computes both verdicts and prints `gateMessage` inside its
     `{"decision": "block", "reason": …}` envelope.
  2. `hooks/lib/kb-gate-codex.test.mjs` is new — the adapter had no test. The real hook is
     spawned over a temp repository, the pattern of `kb-gate.test.mjs`: no configuration —
     silence; a stale digest — a block JSON whose reason carries the digest sentence.
  3. `extensions/kb-gate.ts`: `staleMessage` builds on the two verdicts and on
     `gateMessage`. The comment of the omp settle budget says that the one retry covers
     the digest refresh and the rebuild.
- Interfaces: consumes `digestStaleness` and `gateMessage` of Task 5. No message is
  assembled in an adapter after this task.
- Verify: `node --test hooks/lib/kb-gate-codex.test.mjs` → exit 0.
  `node scripts/check-extensions.mjs` → exit 0.
- Commit: `feat(kb-gate): Codex and pi print the same digest verdict`

### Task 7: plan-context names the cited documents that drifted
- Source: [design §D9]
- Files: `hooks/lib/plan-context-core.mjs`, `hooks/lib/plan-context-core.test.mjs`
- Do:
  1. In `buildPlanContext`, when an approved plan has open tasks and the project has an
     index and a `digestRequired`: the backticked paths ending in `.md` in the open plan
     files, outside code fences, that match a required pattern are judged with
     `digestVerdict`. The ones below the contract add one line to the block —
     `kb-index: the open plan cites N document(s) below the digest contract — <path>
     (<state>), … : read their bodies, not their digests.` — with at most three names.
  2. The line is absent when there is no index (the hook never builds one), no
     configuration, an unapproved plan, or nothing below the contract.
  3. Tests in the existing file, each over a temp project whose index is built by the real
     CLI: a cited stale document — the line; the same document fresh — no line; a cited
     document outside the required namespaces — no line; no index — no line, and no
     `.kbindex/` created.
- Interfaces: consumes `digestVerdict` and `readConfig` of Task 4.
- Verify (red): `node --test hooks/lib/plan-context-core.test.mjs` → exit 1: the
  stale-citation test finds no `kb-index:` line.
- Verify: `node --test hooks/lib/plan-context-core.test.mjs` → exit 0.
- Commit: `feat(plan-context): the open plan's cited documents are checked against the digest contract`

### Task 8: the contract in the skill, the authoring guide in references
- Source: [design §D2, §D3, §D4, §D5, §D11]
- Files: `skills/kb-index/SKILL.md`, `skills/kb-index/references/digest.md`
- Do:
  1. `references/digest.md` is new — the authoring guide. The frontmatter shape; the rules
     (3 to 8 facts, at most 240 characters each, every fact ends in a `[§<heading>]`
     anchor that the body carries); the write-time workflow — edit the body, run
     `kb.mjs digest <document>`, refresh the facts, paste the printed hash into
     `digest-of`; what makes a fact worth its line (a claim a reader can act on without
     the body, never a restatement of the status — the face carries it); the table of the
     four states and what each asks for.
  2. `SKILL.md`: the description gains its triggers — what a document says or knows,
     whether the documentation's knowledge is fresh, which digests are stale — with no
     colon-space in it. A section "The digest — the middle layer" says when to read it
     instead of the body and what the `digest` tag on a search hit means. A section
     "Health — the knowledge contract" covers `health`, `digestRequired`, and what the
     Stop block asks and in what order. The configuration block lists `digestRequired`.
     "After editing a document" names the duty inside a required namespace.
  3. The detail stays in the reference: SKILL.md must pass `node scripts/skill-size.mjs` —
     220 lines, 13 KB — and its link to the reference must resolve.
- Interfaces: Task 11 runs against this text.
- Verify: `node scripts/skill-size.mjs` → exit 0.
- Commit: `docs(kb-index): the digest contract in the skill, the authoring guide in references`

### Task 9: the design record and the registration in the repository docs
- Source: [design §D1–§D11]
- Files: `docs/kb-index-design.md`, `docs/skills.md`, `docs/hooks.md`, `README.md`, `extensions/README.md`
- Do:
  1. `docs/kb-index-design.md` gains an entry at its end — "Evolution 2026-12-07 (0.50.0).
     Knowledge control." It carries the Design and the Not-adopted sections of this plan
     in the voice of the document: why the middle layer, the grammar, the stamp, heading
     anchors and why not line numbers, the four record fields, the commands, the `audit`
     addition, the consumer, the gate and why one block, the pilot.
  2. `docs/skills.md`, the kb-index section: `digest`, `health`, `digestRequired`, and the
     new triggers under "When".
  3. `docs/hooks.md`: the kb-gate section gains the digest half — what else blocks and the
     new message. The hook-table rows of `kb-gate` and `plan-context` say the new thing
     each one does.
  4. `README.md`: the `kb-index` row and the `plan-context` row of the hook table.
  5. `extensions/README.md`: one line where it describes the kb-gate verdict.
  6. Rebuild the index — the design note is a document of the corpus.
- Interfaces: the body of `docs/kb-index-design.md` must be final here. Task 10 stamps its
  digest, and any later edit to the note costs a digest refresh.
- Verify: `git grep -c "Evolution 2026-12-07" docs/kb-index-design.md` → `1`.
  `node skills/kb-index/scripts/kb.mjs status` → `index is fresh`.
- Commit: `docs(kb-index): the knowledge-control record and the registration of its commands`

### Task 10: the pilot — the four design notes carry digests, the namespace is required
- Source: [design §D2–§D5, §D11]
- Files: `.kbindex.json`, `docs/codestyle-design.md`, `docs/kb-index-design.md`, `docs/refactor-design.md`, `docs/subagents-design.md`
- Do:
  1. `.kbindex.json` is new: `{ "digestRequired": ["docs/*-design.md"] }` and nothing else
     — the other fields keep their defaults.
  2. For each of the four notes, a frontmatter block before the title: `digest` — 3 to 6
     facts chosen as the authoring guide of Task 8 asks, each ending in a `[§<heading>]`
     that the note carries — and `digest-of`, equal to the `body hash` that
     `node skills/kb-index/scripts/kb.mjs digest <note>` prints. The body stays
     byte-identical: the stamp is of the body, so a touched body is a stale stamp by
     construction.
  3. Rebuild the index.
- Interfaces: the pilot is the live fixture of Task 11 and of the gate from this commit on.
  From here, a pi or oh-my-pi session wired to this checkout enforces the contract after a
  reload.
- Verify (red): after step 1, `node skills/kb-index/scripts/kb.mjs health` →
  `verdict: fail` with four documents `none`.
- Verify: `node skills/kb-index/scripts/kb.mjs health` → `digestRequired:
  docs/*-design.md — 4 documents`, `fresh 4`, `verdict: pass`. For each note,
  `node skills/kb-index/scripts/kb.mjs digest <note>` → `digest: fresh` and no `issues:`
  line. `git diff --stat` → the four notes changed by added lines only.
- Commit: `feat(kb-index): the pilot — the four design notes carry digests, the namespace is required`

### Task 11: the A/B — the digest against the raw documents
- Source: [design §D1, §D7, §D11]
- Files: `docs/kb-index-design.md`
- Do:
  1. Two scratch clones outside the repository: the branch tip (`with`) and `main`
     (`baseline`).
  2. Two fresh background agents, started in the same turn — the host's limit is two —
     each in its clone, with the same prompt: answer six questions about the design notes
     using the kb-index skill; every answer is a claim plus a verbatim quote and the place
     it came from; every file read is appended to `reads.log` in the clone.
  3. The questions, each with the section that holds its answer:
     - Q1. Why does kb-index-design say a separate MCP server is unnecessary? —
       `docs/kb-index-design.md` §13.
     - Q2. What does the Stop reconcile cost on a large corpus, and what is the cheaper
       path? — `docs/kb-index-design.md` §12.
     - Q3. How does the freshness check decide that CODESTYLE.md is stale? —
       `docs/codestyle-design.md` §6.
     - Q4. What are the two tiers of candidates, and which direction is the default? —
       `docs/refactor-design.md` §4.5.
     - Q5. Why was the baseline waived, and how is the bar paid? —
       `docs/refactor-design.md` §6.
     - Q6. What was not adopted for subagents, and why? — `docs/subagents-design.md` §5.
  4. Grade from the artifacts, not from the self-reports. Each quote is checked against its
     named section as a whitespace-normalized substring. The read cost is the design-note
     bytes in `reads.log`; where the host's session transcript is reachable it settles the
     number, otherwise the record says "self-reported".
  5. The assertions. Cost — the with-run reads less than half the design-note bytes of the
     baseline. Grounding — every with-run quote is found in its section. Anchors — the
     with-run's answers carry `§` anchors that resolve. Regression guard — both runs answer
     at least five of six with a grounded quote; both are expected to pass it, so it grades
     nothing and only catches a loss. A baseline that also passes the cost assertion is
     recorded as not discriminated. A with-run that answers worse than the baseline is the
     skill-hurts signal.
  6. The record — the runs, the numbers, what discriminated, what it cost — is appended to
     the Evolution entry of `docs/kb-index-design.md`. A weak or negative result is written
     as such and leaves the pilot at four documents.
  7. Refresh the digest of `docs/kb-index-design.md` — its body just changed — and rebuild
     the index.
- Risk: two background agents at the host's concurrency limit. A run that fails to start is
  rerun, not replaced by the lead's own attempt.
- Verify: `node skills/kb-index/scripts/kb.mjs health` → `verdict: pass`.
  `git grep -c "A/B record" docs/kb-index-design.md` → `1`.
- Commit: `docs(kb-index): the A/B record — the digest against the raw documents`

### Task 12: the derived trees follow the sources
- Source: [constraints — the role mirrors]
- Files: `docs/skill-index.md`, `roles/analyst/**`
- Do:
  1. From a clean `skills/` tree: `node scripts/compliance.mjs --fix`.
  2. Check the diff: the analyst mirror of kb-index equals its source, the catalog carries
     the new description, and nothing else moved.
  3. Commit the regenerated files only.
- Interfaces: every task that touched `skills/` is closed before this one. A wording fix
  after it repeats the three steps.
- Verify: `node scripts/compliance.mjs` → exit 0.
- Commit: `chore(compliance): the derived trees follow the map and the boundary edits`

## Revert

Undos in reverse execution order; each is the revert of the task's commit.

- Task 12: revert — the mirrors return to the sources of `main`.
- Task 11: revert; then `node skills/kb-index/scripts/kb.mjs digest docs/kb-index-design.md`
  reads `fresh` again — the body is back to the stamped one.
- Task 10: revert — `.kbindex.json` and the four frontmatter blocks are gone, and no
  project is held to the contract.
- Tasks 9, 8, 7, 6, 5, 4, 3, 2: revert each commit in that order.
- Task 1: revert — the record loses its four fields, and this plan file leaves the branch
  with the commit that carried it.
- After rollback: `npm test` → exit 0, and `node skills/kb-index/scripts/kb.mjs health`
  → `verdict: n/a`, the configuration being gone with Task 10.

### Task 13: full suite green
- Verify: `npm test` → exit 0 — the unit suite with the new tests, `check-extensions`,
  `skill-size`, and `compliance`; no previously-passing test regressed (789 on `main` @
  `7658aa3`). `node skills/kb-index/scripts/kb.mjs health` → `verdict: pass`.
- No commit: the task verifies the branch tip and closes by naming it in its closure line.
