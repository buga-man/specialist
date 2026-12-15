---
name: change-impact
description: Assess a nontrivial edit before it starts (the blast radius — what it will touch across code, data, interfaces, tests, docs, release) or check the actual diff against promised scope after. Use before planning or to catch scope drift; full system specification is system-thinking, code quality is code-review.
---

# Change impact

Two passes around a nontrivial edit: measure the blast radius before the change starts,
align the actual diff with the promised scope after. Assessment only — the skill edits
nothing; its output is a list and a check, the edit itself belongs to the executing skill.

## Flow

```
before → six questions in order (code · data · interfaces · tests · docs · release) → the before-list
the edit happens — in whatever skill owns it (spec-implementation, root-cause, refactor, a direct order)
after → the actual diff vs the promised scope · every before-item closed or marked "not needed"
```

## Before the change — six questions, in order

Each answer lands in one written list — the before-list. A question with nothing to touch
gets an explicit "not touched", not silence.

1. **Code** — which modules the change really touches. Prove it by imports and call
   sites, not directory names.
2. **Data** — formats, schemas, migrations. Does old data still load and behave after
   the change.
3. **Interfaces** — contracts outward and inward (API, events, CLI, exports). Grep who
   else reads each.
4. **Tests** — which tests cover the touched paths; which will start lying once the
   change lands.
5. **Docs** — which documents describe the behavior being changed.
6. **Release** — how it rolls out and rolls back; what breaks in the transition window.

In a repo with mapped sources — JS/TS, Python, or Rust — the Code question runs the
derived code map instead of eyeballing imports — `impact <path>` for the reverse
closure (what breaks when this changes), `deps <path>` and `callers <name>` for the
forward picture:

    node <skill-dir>/scripts/codemap.mjs impact <path>

The map is derived: queries auto-build it when missing or stale, and it is never
edited by hand. Python absolute imports resolve root-relative first, then through
a documented suffix fallback on src-layout trees (`src/pkg/sub.py` answers `pkg.sub`);
a `from . import x` in a package `__init__` whose `x` is defined in the same file
resolves the call to that file. What still cannot resolve is counted as `unresolved`,
never silent. Where the map has nothing to say — another language, or no files
mapped — fall back to grep for the same proof. In Rust, read `cycles` with the
language in mind: `lib.rs → mod a; → a.rs → use crate::…` is idiomatic, not a smell.

## After the change — alignment

- Reread the actual diff — against the base, hunk by hunk, not from memory. The promised
  scope: a plan task's `- Files:` line when a plan is open; otherwise the scope stated
  in the request.
- Everything outside the scope — justify explicitly or revert. "It was nearby" is not
  a justification.
- Walk the before-list: every item either got its change or is marked "not needed" —
  an item silently gone from the check is a finding.
- Report: out-of-scope findings first (each with its justification or its revert), then
  the closed before-list.

## Nuances

- Nontrivial is reach, not size — a two-line edit in a shared helper is nontrivial; a
  new leaf file is not. Fast-lane-sized work skips this skill.
- Evidence, not impressions — every module in the blast radius carries its import or
  call site; every doc in the list carries its path.
- A test that will fail after the change is loud and cheap; a test that will lie — still
  green, asserting yesterday's subject — is the dangerous one. Name both.
- The before-list lives where the change's paper trail already lives — the plan task,
  the report — never a side channel.
- Irreversible changes — a breaking contract, a migration, a removal of existing
  behavior — carry three before-list entries or the change does not start: the rollback
  condition (what triggers going back), the recovery steps (who does what, in order),
  and the compatibility window (how long old and new coexist). A missing entry is a
  blocker — raise it, never proceed on an assumed answer, and never execute the
  rollback on the user's behalf.

## Boundaries

- **Can do autonomously** — read the repo, trace imports and callers, read the diff,
  write the before-list and the alignment report.
- **Requires confirmation / will not do** — changes no code: assessment, not editing
  (the edit is spec-implementation / root-cause / refactor work); cross-repo blast radius —
  system-thinking; the quality of the written code — code-review.

## Next

With the before-list written, the edit runs in its executing skill — `spec-implementation`
for features, `root-cause` for defects, `refactor` for standalone structure work. The
after-report, with the before-list, becomes the promised-scope map for `code-review`.
