# The parallel execution profile

The protocol spec-implementation runs when the user picks parallel over the default
serial loop. Read at write time; the SKILL.md's serial rules stay canonical — this
file only changes who executes and how the work merges back.

## When the choice is offered

One question at the start of execution, only when all three hold:

- the plan's frontier has two or more tasks (`node <skill-dir>/scripts/frontier.mjs
  frontier <plan>` computes it — blocked-by edges are what makes work concurrent at all);
- the host supports subagents and git worktrees (Claude Code, ZCode; hosts without
  them stay serial and say so in one line);
- the user has not already named the mode.

Silence or a "no" means serial — the choice is the user's, never the agent's.

## The budget

The same question names the count: how many implementers run at once. Recommended:
min(3, frontier size). The count is the user's subscription — it never grows
silently, and work beyond it waits for a finished implementer.

## Pre-flight — fail-closed

1. Run the frontier command. Any **conflict** (same-file frontier pair without a
   `- Blocked by:` edge) or **defect** (duplicate numbers, missing blockers,
   pathless Files lines) → stop: the plan goes back to implementation-plan for
   edges, never "we will be careful".
2. Commit the approved plan to the plan branch before the first worktree — an
   implementer's fresh worktree only sees committed files, and the spec-gate inside
   it reads the plan from there (an uncommitted plan means a silent, ungated
   worktree).
3. `git worktree add <dir> -b <branch>-task-N` from that commit; one frontier task
   per implementer, never two sharing a file.

## An implementer

A fresh subagent per task. The charter follows dispatch's subagent handoff —
sanitized artifacts, never the conversation:

- the task section's path in the plan, the repo spec's path, the worktree path, and
  the branch name;
- the one-task boundary: "your `- Files:` lines are your scope; anything beyond goes
  back as a report note, never a silent edit";
- the SKILL.md's task-loop stages to run inside the worktree, unchanged.

**The gate caveat, stated in the charter honestly:** the spec-gate inside a worktree
sees the union of the plan's open tasks (the host's `CLAUDE_PROJECT_DIR` resolves to
the lead's checkout) — per-task scope is the charter's discipline plus the merger's
mechanical check below, not the gate's.

The implementer returns: its commit hash(es), the touched-surface report (the Final
report sections, scoped to its task), and any ruling it had to make.

## The merger — the lead, not a subagent

Per task, in dependency order:

1. **Scope check, mechanical**: `git diff --name-only <plan-branch>..<task-branch>`
   ⊆ `node <skill-dir>/scripts/frontier.mjs scope <plan> <N>` — a file outside the
   task's Files set stops the merge; the task goes back with the finding.
2. Merge the task branch into the plan branch; run the task's `Verify:` on the
   merged tree — a red Verify stops and routes like the serial loop's.
3. Append `- Done: <commit hash>` to the task — the lead writes it; the plan file
   lives on the plan branch and implementers never touch it.
4. Recompute the frontier and spawn the next implementers within the budget.

After the last task: the plan's full-suite task runs on the plan branch, exactly as
the serial loop closes the plan.

## Mechanical notes (measured, 2026-11-30)

- The implementer creates directories its Files imply (`mkdir -p`) — git does not
  track empty directories, a fresh worktree only has committed ones.
- `git worktree remove` may be denied on Windows — `--force` clears it; a failed
  attempt leaves a stale branch (`git branch -D`) and a husked directory
  (`git worktree prune` + delete) behind.

## Fan-in for qa

The implementers' reports compose into one integration touched-surface map — what
the change reaches beyond all the task diffs, where regression risk sits across
tasks — and one rulings list. qa reads the plan branch's diff as serial does; the
relay artifact is the plan plus the composed report.

## When parallel is the wrong answer

- The pre-flight leaves a one-task frontier — nothing to run concurrently; say so
  and run serial.
- Same-file-heavy plans: the required edges turn "parallel" into serial with extra
  worktrees — serial is the honest profile.
- One risky task — implementation-plan's risky-plan rule (a dedicated worktree on
  the serial path) already isolates it; parallel buys nothing and spends budget.
