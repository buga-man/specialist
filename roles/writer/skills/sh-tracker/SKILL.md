---
name: sh-tracker
description: Shared tracker discipline — read freely while the MCP or API is alive, write (create, update, comment, transition) only on an explicit user command. Use whenever the session touches a project tracker such as Jira, Linear, Azure DevOps, or a customer system. Commits and pushes follow the same explicit-command rule.
---

## The tracker profile — the mandatory first step

Load the project tracker-profile skill (convention: `<project>-<tracker>`). It owns
the concrete instance values: URL, queue/space, boards, statuses/columns, fields,
priority mapping, MCP server and tool names, plus the orchestrator skills that consume
tracker work. Without a profile, work only with values the user gives explicitly and
never guess queue/status/field IDs.

The read/write discipline below holds for any instance and is not overridden by
project values (a project may only **narrow** it, never widen).

## Delegation — generic roles, project binding

`tracker-scout` performs focused read missions; `tracker-op` performs exactly commanded
writes. Both are abstract OMP roles: their shipped frontmatter grants no MCP, and both
preload this discipline. A project binds the same role names to its tracker MCP in
`.omp/config.yml`, with the server itself defined only in `.omp/mcp.json`:

```yaml
task:
  agentMcp:
    tracker-scout: [<tracker-mcp>]
    tracker-op: [<tracker-mcp>]
```

The dispatching orchestrator names its project profile skill and its own skill in the
mission. The scout needs the question and scope; the operative additionally needs the
user's explicit write command, exact object/action/content and all required fields.
The parent keeps business judgment and local artifact edits. Do not copy a concrete
tracker name into the generic role or create project-named role duplicates.

## When allowed

- **Read** — always, while the MCP/API is alive: fetch a ticket, search, comments,
  history, the allowed transitions.
- **Create / update / comment / transition** — only when the user says so explicitly
  ("create a ticket", "file the bug in the tracker", "move it to …", "add a
  comment" — or an unambiguous equivalent).
- A plan with a step "comment in the ticket" — that step is the explicit command for
  that one comment on that one ticket.
- A bug-ticket file (`BUG-<...>.md`) + an optional tracker task — the project
  profile may set the default queue/type; the write stays explicit-command
  discipline.
- Before a create — search the queue for duplicates; a duplicate found → a link,
  never a second ticket.

## When forbidden

- The agent found a defect on its own; "by default after a failed test"; assuming a
  ticket is awaited.
- Create, until the user asked and the queue/type/priority are agreed.
- Delete, archive, time logs, an ownership change, writes outside the profiled
  queue/space.

## After a mutation

- Comment: return the comment ID and the ticket URL; do not change the status unless
  asked.
- Transition: fetch the allowed transitions from the current status first; return
  the old and the new status.
- Create: put the ticket URL into the related project artifact (a bug file / an open
  question / a cluster card).
- A priority field: use the instance's own scale, never another project's scale; if
  the project declares priority mandatory — remind the user and propose a value
  before the create; never leave it empty after an explicit create.

## Commits and pushes

The same explicit-command rule governs git: **commit and push only when the user
says so** — the triage family writes artifacts (`docs/qa/`) but never commits on its
own. A green test run, a finished triage, or a passed gate is not a commit command.

## Related

- `sh-traceability` — the traceability model whose DoR gate reads the tracker.
- `qa-analyze-test-run` — the bug-ticket file before any tracker write.
