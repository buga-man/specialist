# Structure lenses — deep modules, narrow interfaces

The detail behind review-code's quality-mode Structure pass: three questions at the borders of the
touched modules, from *A Philosophy of Software Design* — a module is deep when it hides
its complexity behind an interface much smaller than the functionality it carries. A
structural finding answers one of the three and its direction names the module that
should own the knowledge — a direction that only relocates the smell, with no owner
named, is not a direction.

## 1. Dependency direction

Does knowledge flow one way between the touched modules? A cycle — A imports B, B
imports A — or a parent and child reaching around each other's front door (no formal
cycle, but each knows the other's internals) means a concept is asking to be placed.
The finding names the concept and answers the placement question: who owns it, at which
layer of abstraction does it belong? The direction moves the concept to one owner so
knowledge flows one way again — not a re-export that hides the cycle from the compiler.

## 2. Whose state is touched

Code that writes, indexes, or resets another module's fields from outside is doing the
owner's work in the owner's data. The finding is against the owner's missing interface:
what operation does the owner owe so the outsiders stop counting its fields? The
direction moves all the call sites to the new operation, not just the one in the diff —
a leak fixed one caller at a time is a leak with extra steps.

## 3. How wide is the used interface

A caller consuming most of a module's exports is holding a data bag, not a module: the
interface is as wide as the implementation, nothing is hidden behind it. Which few entry
points would let the rest go internal? Width that is the product — a facade, an SDK
surface, a dispatch table — is not a finding: there the interface is the deliverable.

## Known false positives

- A barrel or re-export module whose width is assembly, not logic.
- Generated or schema-shaped code where the fields are the public contract (DTOs,
  ORM rows) — the owner is the schema, and the fix belongs to it.
- Two modules joined by a shared constant only — a one-value cycle is a placement note,
  not a finding. The pre-report gate still applies: a concrete scenario or the finding
  drops.
