# NFR and requirement coverage checklist

Walk this checklist before saving a business spec. It is a prompt for the
author, not a mechanical gate: a requirement class may be deliberately out of
scope, but the spec must say so rather than leave the class unmentioned.
The mechanical lint checks vague wording and bare TBDs in the acceptance
criteria; see the SKILL.md ambiguity rule.

## Requirement classes to consider

| Class | Questions the spec should answer | If not applicable |
|---|---|---|
| Roles and permissions | Who can perform each action? Who can see the result? What happens for another role? | Say so in scope: single role / no roles in this feature. |
| Error paths and boundaries | What happens on invalid input, an empty list, the maximum, a duplicate, a timeout? | Name the deferred error handling and where it is tracked. |
| Data lifecycle | What is stored, for how long, who can delete it, is it personal data? | Say no new data explicitly. |
| Audit and traceability | Does the business need a record of who changed what and when? | Say no audit requirement or point to the existing log. |
| Performance and load | What wait is acceptable, at what volume, on which channel? | Give a measurable threshold or name the baseline. |
| Availability and failure | What happens during a dependency outage? Is there a retry or a manual path? | Name the accepted degradation. |
| Security and privacy | What access control, secret handling, or privacy rule applies? | State the existing rule or unchanged. |
| Localization and language | Which languages, currencies, time zones, and formats? | State single locale or the requirement. |
| Accessibility | Does the interface need keyboard access, screen-reader support, contrast? | Name the standard or say internal tool, out of scope. |
| Integrations and contracts | Which external system, what data, what frequency, what failure mode? | Say no external integration. |
| Compliance and regulatory | Which law, policy, or industry rule constrains the work? | Name the rule or none identified. |
| Observability | How will the business know it works after release — a report, a metric, an alert? | Point to the success metric in section 6. |

## How to use it

1. For each class, either write the requirement into Scope, Acceptance
   criteria, or a business case — or record why it does not apply in Scope.
2. Do not invent a requirement just to fill a row. A class that does not
   apply is closed with one line, not a guessed threshold.
3. Any number that must be chosen by the business is `TBD — needs
   validation via <how>`, never a made-up standard value.
4. The checklist complements `references/ears-patterns.md` (EARS shape,
   Verify, Must-not) and `references/spec-format.md` (section 1 blocks and
   section 6 metric owners).
