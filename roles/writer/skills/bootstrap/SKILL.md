---
name: bootstrap
description: Set a repository up for the specialist framework in one confirmed pass — survey what exists, propose the gap list, then create and run what the user confirmed (.spec-gate, docs/chains, CODESTYLE.md, kb-index, optional decisions index and suite-gate). Existing docs migrate by porting content. Use when asked to set up, initialize, or onboard a repository.
---

# Bootstrap

One skill, one job: make a repository ready for the framework — the config files the
hooks read, the directories the pipeline writes to, the conventions document the
executor mimics, the derived index the gates police. Everything is created only after
the user confirms it; nothing existing is overwritten. Running it twice changes
nothing the second time.

## Flow

```
1 survey the repository → 2 propose the gap list → 3 create and run the confirmed pieces
→ 4 migrate existing docs (pilot first) → 5 report & next steps
```

## 1. Survey the repository

Read-only pass; report findings as facts:

- git repository, current branch, clean/dirty tree;
- `.spec-gate` (present? mode? role pin? guards?), `.suite-gate`, `.secrets-allow`,
  `.vuln-guard`/`.vuln-allow`, `CODESTYLE.md`, `.kbindex/`;
- `docs/` structure: `docs/chains/<slug>/` dossiers, legacy `docs/specs/` and
  `docs/plans/`, `docs/decisions/`, existing specs and reports (the slug convention
  `YYYY-MM-DD-<topic>*`), other documentation trees;
- the project's test command (package.json scripts, Makefile, CI config) — the
  candidate for `.suite-gate`.

## 2. Propose the gap list

Every missing piece is proposed with one line of why, and the user confirms each
class before anything is written or run:

| Missing | Proposal |
|---|---|
| `docs/chains/` | create empty with a one-line README naming the conventions: one `YYYY-MM-DD-<topic>/` folder per feature (`spec.md`, `system.md`, `repos/`, `plans/`, `reports/`, `tests/`) and `- Files:` task scopes. Legacy `docs/specs/`, `docs/plans/` are read, never created for new work |
| `.spec-gate` | `mode: soft` unless the user picks otherwise (`hard` for greenfield discipline, `fast` for a small-task repo); guards stay off until asked |
| `CODESTYLE.md` | run the codestyle generate flow in step 3 — evidence-backed rules over the whole corpus; the document lands uncommitted, committing is the user's command |
| `.suite-gate` | propose the detected test command; the user owns the final line |
| kb-index | run the `kb.mjs build` in step 3 when a documentation corpus exists — seconds, deterministic; from then on the Stop gate polices index freshness |
| `.kbindex.json` `baseBranches` | ask once which branches must keep a fresh index (`main`/`dev`/`stage`…); an empty list keeps the gate on every branch — the default |
| `docs/decisions/` | opt-in per project — the directory plus the README index skeleton (ADR, Title, Status, Date — newest last); the first ADR belongs to the adr skill |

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
  adr skill.
- No commits — files land in the working tree; committing is the user's command.

## 4. Migrate existing documentation — port, never rewrite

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
`references/report-contract.md`):

Report core: Summary / Findings / Verdict / Next actions.

- **Summary** — what was created and run.
- **Findings** — the survey findings as facts, and what was left alone and why.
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
