---
name: sh-tracker
description: The shared tracker discipline — read freely while the MCP/API is alive, write (create, update, comment, transition) only on an explicit user command. Use whenever the session touches a project tracker such as Jira, Linear, Azure DevOps, or a customer system. Commits and pushes follow the same explicit-command rule.
---

## The tracker profile — the mandatory first step

Every concrete value of the instance (the URL, the queue/space, the boards, the
statuses/columns, the fields, the priority mapping, the MCP tool names) — ask the
user on first tracker work in the project and record the answers in the session
report. No profile answers yet — work only with the values the user gives explicitly
and never guess queue/status/field IDs.

The read/write discipline below holds for any instance and is not overridden by
project values (a project may only **narrow** it, never widen).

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
- `qa-bug-ticket-creator` — the bug-ticket file before any tracker write.
