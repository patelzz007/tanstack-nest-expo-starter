---
name: interrogate
description: Ask the highest-value unanswered questions before committing to an ambiguous decision.
user-invocable: false
---

# Interrogate

## Question strategy
1. Inspect repository evidence before asking.
2. List unknowns by consequence, reversibility and likelihood of misunderstanding.
3. Ask one question at a time, starting with the decision that most changes scope or architecture.
4. Offer concrete options only when they clarify trade-offs; do not lead the user toward a preferred answer.
5. Stop asking when remaining uncertainty can be safely handled as an explicit assumption.
6. Record answers as decisions, constraints or open questions; never silently convert guesses into facts.

## Red Flags & Anti-Patterns

- **Skipping repository discovery:** this creates assumptions that conflict with actual code and decisions. Inspect first.
- **Treating instructions as evidence:** prose cannot prove a test, command, browser flow or remote action succeeded. Capture observed results.
- **Expanding scope silently:** stop, explain the impact and obtain approval.
- **Inventing tool capability or results:** detect available tools and report limitations honestly.
- **Ignoring project rules or ADRs:** follow approved project decisions unless the user explicitly authorizes a decision review.
