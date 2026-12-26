---
name: how-why
description: Explain a technical choice through its purpose, constraints, trade-offs and alternatives.
user-invocable: false
---

# How Why

## Explanation format
Explain a technical choice in this order:
1. What it does.
2. Why the system needs it.
3. Which constraint or failure mode it addresses.
4. How it works in this repository.
5. Trade-offs and alternatives.
6. When not to use it.
7. How to verify it is working.

Use repository examples, not generic textbook filler. Distinguish established facts from recommendations.

## Red Flags & Anti-Patterns

- **Skipping repository discovery:** this creates assumptions that conflict with actual code and decisions. Inspect first.
- **Treating instructions as evidence:** prose cannot prove a test, command, browser flow or remote action succeeded. Capture observed results.
- **Expanding scope silently:** stop, explain the impact and obtain approval.
- **Inventing tool capability or results:** detect available tools and report limitations honestly.
- **Ignoring project rules or ADRs:** follow approved project decisions unless the user explicitly authorizes a decision review.
