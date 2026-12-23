# Test design techniques

The catalog behind the manual mode of `skills/test-design/SKILL.md` — pick techniques by the
shape of the input space, not by habit. Every technique below produces cases that
carry an AC reference and a priority; a technique that cannot name what it verifies
is not applied.

## Specification-based (black-box)

| Technique | Input space it fits | What it yields |
|---|---|---|
| **Equivalence partitioning** | A field/parameter with a wide domain | Classes of valid/invalid values — one case per class, not per value |
| **Boundary value analysis** | Numeric ranges, sizes, dates, limits | The edge itself, ±1 around it, and the extremes — boundaries are where implementations break |
| **Decision tables** | Business rules combining several conditions | One column per rule combination; collapsed rules that cannot co-occur |
| **State transition** | Workflows, lifecycle states, sessions | Valid/invalid transitions and the round trips (state → action → state) |
| **Scenario modeling** | User journeys, multi-step flows | The main flow, alternate flows, exception flows — each as an end-to-end case |
| **Classification trees** | Complex combinatorial input spaces | A tree of the dimensions; leaves become pairwise or coverage-driven cases |
| **Pairwise / combinatorial** | Many parameters × many values | A minimal pair-covering set when the full matrix is untestable in size |

## Experience-based

| Technique | When it earns its place | What it yields |
|---|---|---|
| **Error guessing** | A known-buggy area, a legacy module, a hunch with history | Targeted probes at the remembered failure shapes |
| **Exploratory charters** | No spec yet, or the spec is thinner than the risk | Time-boxed sessions with a charter, not a script — see below |
| **Checklist-based** | A stable quality dimension (usability, localization, i18n) | A checklist walk with per-item verdicts |

## Risk-based prioritization

Rank every case by **likelihood × impact** before anything is written:

- likelihood — how often the path runs, how many users touch it, how fragile the
  area is;
- impact — data loss/corruption, money, security, compliance outweigh cosmetic
  damage;
- the P0 set must be runnable in one sitting; if it is not, the scope is wrong —
  say so, do not silently shrink it.

## Persona-based design

For UI-heavy features: name 2–4 concrete personas (role, goal, device, skill level)
and derive at least one case per persona per key scenario. The persona is a lens on
real usage variance — permission sets, screen sizes, data volumes — not a fictional
biography.

## Exploratory charters

A charter is a bounded mission, not a script:

```
Charter: explore <feature/area>
with: <roles, data, tools>
to discover: <the question or risk>
time-box: <minutes>
```

During the session — capture notes as findings with evidence (screenshot, request,
quote); after it — a one-line verdict per charter (coverage achieved / questions
opened / a defect filed with its cluster reference).

## The completeness gate of the design pass

Every AC of the parent requirement is covered by at least one case — positive plus a
negative/edge where the AC admits an invalid input. Uncovered ACs are named
explicitly, with the reason (no test data / out of scope this pass / waiting on a
requirements answer). "The rest is risk-accepted" is a user decision to record —
never the designer's default.
