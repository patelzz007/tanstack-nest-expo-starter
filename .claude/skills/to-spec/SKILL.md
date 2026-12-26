---
name: to-spec
description: Turn approved discovery into a testable engineering specification and phased implementation plan.
disable-model-invocation: true
---

# To Spec

## Preconditions
Use only after discovery is sufficiently complete. If material ambiguity remains, return to `grill-with-docs`.

## Procedure
1. Inspect existing specifications, ADRs, architecture and affected code.
2. Define problem, users/actors, desired outcomes, scope and explicit non-goals.
3. Specify domain concepts, invariants, authorization/tenant boundaries, contracts, state transitions and failure modes.
4. Describe UX flows and loading, empty, error, success, disabled and permission states when UI is involved.
5. Define acceptance criteria as observable examples; include negative and boundary cases.
6. Identify affected modules, dependencies, migration/rollout/rollback needs and operational impact.
7. Compare implementation options and record unresolved decisions rather than silently choosing.
8. Produce a phased plan: initiative → phase → sub-phase → atomic task. Every atomic task needs outcome, files/systems, dependencies, risk, verification and acceptance criteria.
9. Link each requirement to at least one acceptance criterion and verification method.
10. Ask for approval before implementation or issue creation.

## Required sections
Context; problem; goals; non-goals; terminology; user journeys; domain rules; functional requirements; non-functional requirements; security; data; API/contracts; UX states; acceptance criteria; risks; rollout; open decisions; implementation plan.

## Red Flags & Anti-Patterns

- **Skipping repository discovery:** this creates assumptions that conflict with actual code and decisions. Inspect first.
- **Treating instructions as evidence:** prose cannot prove a test, command, browser flow or remote action succeeded. Capture observed results.
- **Expanding scope silently:** stop, explain the impact and obtain approval.
- **Inventing tool capability or results:** detect available tools and report limitations honestly.
- **Ignoring project rules or ADRs:** follow approved project decisions unless the user explicitly authorizes a decision review.

## Composition and handoffs

interrogate, architect, technical-writing
