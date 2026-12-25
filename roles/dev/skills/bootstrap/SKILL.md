---
name: bootstrap
description: Set a repository up for the specialist framework in one confirmed pass — survey what exists, propose the gap list, then create and run what the user confirmed (.spec-gate, docs/chains, CODESTYLE.md, kb-index). Use when asked to set up, initialize, or onboard a repository.
---

# Bootstrap

One skill, one job: make a repository ready for the framework — the config files the
hooks read, the directories the pipeline writes to, the conventions document the
executor mimics, the derived index the gates police. Everything is created only after
the user confirms it; nothing existing is overwritten. Running it twice changes
nothing the second time.

## Flow

```
1 survey the repository and existing agent harness → 2 propose the gap list
→ 3 create and run the confirmed pieces → 4 reconcile/migrate existing docs and skills
(pilot first) → 5 report & next steps
```

## 1. Survey the repository

Read-only pass; report findings as facts:

- git repository, current branch, clean/dirty tree;
- `.spec-gate` (present? mode? role pin? guards?), `.suite-gate`, `.secrets-allow`,
  `.vuln-guard`/`.vuln-allow`, `CODESTYLE.md`, `.kbindex/`;
- `docs/` structure: `docs/chains/<slug>/` dossiers, legacy `docs/specs/` and
  `docs/plans/`, `docs/decisions/`, existing specs and reports (the slug convention
  `YYYY-MM-DD-<topic>*`), other documentation trees;
- existing context files, rule/workflow directories, skill/plugin directories, link/filter
  configuration and explicitly supplied methodology sources;
- the project's test command (package.json scripts, Makefile, CI config) — the
  candidate for `.suite-gate`.

For the agent-harness sources, first ask which harness to optimize, recommending the
current host when known. Use [references/harnesses.md](references/harnesses.md): OMP and
pi have separate supported branches; other hosts remain an explicit TODO, not inferred
support. Then build the reconciliation table in
[references/migration.md](references/migration.md): intent, trigger/output, existing
framework equivalent (including merges and intentional drops), project values, loading
scope and canonical owner. Same name alone does not prove duplication; a remaining old
source does not prove that migration is still needed.

## 2. Propose the gap list

Every missing piece is proposed with one line of why, and the user confirms each
class before anything is written or run:

| Missing | Proposal |
|---|---|
| `docs/chains/` | create empty with a one-line README naming the conventions: one `YYYY-MM-DD-<topic>/` folder per feature (`spec.md`, `system.md`, `repos/`, `plans/`, `reports/`, `tests/`) and `- Files:` task scopes. Legacy `docs/specs/`, `docs/plans/` are read, never created for new work |
| `.spec-gate` | `mode: soft` unless the user picks otherwise (`hard` for greenfield discipline, `fast` for a small-task repo) plus `mutation-guard: on` for a new project — proposed, never written before confirmation; the detected test command goes to the separate `.suite-gate` row |
| `CODESTYLE.md` | run the codestyle generate flow in step 3 — evidence-backed rules over the whole corpus; the document lands uncommitted, committing is the user's command |
| `.suite-gate` | propose the detected test command; the user owns the final line |
| kb-index | run the `kb.mjs build` in step 3 when a documentation corpus exists — seconds, deterministic; from then on the Stop gate polices index freshness |
| `.kbindex.json` `baseBranches` | ask once which branches must keep a fresh index (`main`/`dev`/`stage`…); an empty list keeps the gate on every branch — the default |
| `docs/decisions/` | opt-in per project — the directory plus the README index skeleton (ADR, Title, Status, Date — newest last); the first ADR belongs to the `decision-record` skill (technical mode) |
| Existing agent rules/skills | propose the reconciliation map — reuse/map/retain/propose/drop, canonical owner, loading scope and one pilot; no second autoloaded copy by default |
| OMP subagents | propose narrow agent profiles by mission — model role, tools, MCP, skills and memory explicitly scoped; verify with a real minimal spawn |
| `AGENTS.md` managed block | offer the framework's own block (the relations rule) — **appended only with the user's explicit consent**; an existing file is never rewritten, and a file whose own prose already states the rule is reported as an overlap, never duplicated |

An existing piece is never re-created — its current content is echoed back in one
line so the user sees what the framework will read.

## 3. Create and run the confirmed pieces

- Exactly the confirmed items, exactly once; a failed write is reported, not retried
  silently.
- The codestyle piece is the full generate flow of that skill — read the lint configs
  and history, sample the corpus, draft rules with `file:line` evidence, verify
  against a held-out sample — with its closing commit replaced: the document lands
  in the working tree uncommitted.
- The kb-index piece is one command — `node "<kb-index-skill-dir>/scripts/kb.mjs" build` —
  deterministic and local; no `.kbindex.json` is required (defaults cover the whole
  project — offer one when the corpus needs scoping). `<kb-index-skill-dir>` is the
  kb-index skill's directory in the installed plugin; the script is that skill's own
  file and ships with it.
- When the user names base branches, write them into `.kbindex.json` next to any other
  field (never overwrite an existing file — show the diff first).
- The decisions piece is `docs/decisions/` plus a `README.md` holding the empty
  index table; numbering starts at `0001` with the first real ADR, written by the
  `decision-record` skill (technical mode).
- No commits — files land in the working tree; committing is the user's command.
- For confirmed OMP subagent profiles, install the selected canonical definitions from
  `omp/agents/` with `bash scripts/install-omp-agents.sh`; never move them to the plugin's root
  `agents/`, which other hosts would discover. Re-run the installer to refresh changed
  profiles and verify one minimal spawn.

## 3a. The managed block in `AGENTS.md` / `CLAUDE.md`

A repository's own context files belong to its owners: they may hold project rules the
plugin knows nothing about. The framework may therefore only **add** its block, and only
with the user's explicit consent — never delete, never rewrite, never reorder an existing
byte outside the region it owns.

The mechanics live in `hooks/lib/managed-block.mjs` (pure; the skill calls it, it
never decides on its own):

- an existing file without a region gets the block **appended** — every existing byte stays;
- an existing managed region (`<!-- specialist:start -->` … `<!-- specialist:end -->`) is the
  **only** text that may be replaced;
- a hand-written fragment already covering the rule is reported as an **overlap** and left
  alone — the block is never duplicated over a rule the owner wrote;
- unbalanced markers are **refused** — nothing is guessed;
- a symlink or a generated `CLAUDE.md` is never overwritten; `CLAUDE.md` gets a one-line
  pointer to `AGENTS.md` when the host supports it, never a second copy of the block;
- the block names commands and skills, never a hard-coded plugin path;
- a later run **reports** a stale block (`blockState` answers `absent | fresh | stale`) and
  never fixes it on its own — the owner decides;
- after consent the block is one command away: `node <plugin>/hooks/lib/managed-block.mjs
  apply <path>` (appends, or replaces the region only; overlap and refused write nothing) and
  `report <path>` (prints the state); the SessionStart hook `agents-block-reminder` carries
  the same state as one context line — absent or stale, never fresh, never blocks, never writes.

A declined consent writes nothing, and the session-start hook line stays the only carrier.

## 4. Migrate existing documentation and agent harness — port, never rewrite

For existing rules, skills and methodology documents, follow
[references/migration.md](references/migration.md). Reuse an existing framework skill,
map merged/renamed behavior to its current owner, and keep project-specific values in the
project's profile or routed rules. Reference material stays a reference; a new generic skill
needs evidence that the existing skills cannot compose it. Record intentional drops rather
than resurrecting them.

Pilot one source with an existing equivalent and one without. The user accepts the mapping
and loading change before a batch runs. Cut over links/routers first and prove the result
with the host's actual skill listing or rendered prompt. Keep sources and git history
intact; source removal is a separate explicit cleanup after acceptance. Record source
revision and canonical owner so later source edits surface as drift, never auto-overwrite
a generalized plugin skill.

When the repository already carries specs or design docs outside the structure:

- **The source is primary until the migration is accepted.** Content is moved, not
  improved: no rephrasing, no new requirements, no gaps filled in, no scenarios
  invented — an agent "improving" legacy docs while moving them destroys information.
- Empty or missing sections become `Requires filling in` — never prose.
- **Pilot first**: one document migrates, the user reviews it, and only then the rest
  run under the same rules. A migrated feature lands as `docs/chains/<slug>/` (spec.md,
  system.md, repos/, plans/, reports/, tests/); legacy flat files stay readable while
  their chain is not yet moved. A migration the user has not seen is a rewrite wearing
  a badge.
- Frontmatter (`id`, `parent`, `children`, `status`) is added around the ported
  content, linking the family together — metadata is scaffolding, not content.
- Migration is a one-time mode, not a permanent one: when it ends, new docs are born
  in the structure.

## 5. Report & next steps

Chat-only, and it runs the report core (the report contract v2,
`sh-contracts`'s `references/report-contract.md`):

Report core: Summary / Findings / Verdict / Next actions.

Run `node scripts/check-report.mjs <report-path>` before handoff (exit 0 clean, 1 findings naming the heading).

- **Summary** — what was created and run.
- **Findings** — the survey findings as facts, what was left alone and why, and the
  harness reconciliation counts: reused, merged/renamed, retained as project-owned,
  proposed and intentionally dropped.
- **Verdict** — no scale: the terminal fact is the created pieces count (an idempotent
  re-run finds everything present and creates nothing).
- **Next actions** — what the user still owes a decision (the mode choice, the suite
  command, committing the fresh CODESTYLE.md, the pilot review). The next step for
  actual work is `dispatch` — classify the first task by role. The bootstrap ends
  here; it does not start features.

## Rules

- **Idempotent**: a second run finds everything present and creates nothing.
- **Confirm before create** — each piece is the user's decision; the survey proposes,
  the user disposes.
- **Never overwrite**: an existing file is diffed in the proposal, and only the user
  applies the change.
- **No commits, no pushes** — outward operations run on the user's explicit command.
