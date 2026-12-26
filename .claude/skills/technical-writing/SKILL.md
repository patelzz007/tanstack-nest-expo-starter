---
name: technical-writing
description: Write concise, accurate engineering documentation that matches the implementation.
user-invocable: false
---

# Technical Writing

## Writing process
1. Identify reader, decision/task and required level of detail.
2. Inspect implementation and existing terminology before writing.
3. Lead with the decision or task; use consistent glossary terms.
4. Separate normative rules, explanations, examples and historical context.
5. Keep instructions testable; avoid vague words such as clean, robust or scalable without criteria.
6. Include prerequisites, commands, expected outputs, failure recovery and ownership where operational.
7. Update cross-references and remove stale claims.
8. Do not document behavior that has not been verified.

## Red Flags & Anti-Patterns

- **Skipping repository discovery:** this creates assumptions that conflict with actual code and decisions. Inspect first.
- **Treating instructions as evidence:** prose cannot prove a test, command, browser flow or remote action succeeded. Capture observed results.
- **Expanding scope silently:** stop, explain the impact and obtain approval.
- **Inventing tool capability or results:** detect available tools and report limitations honestly.
- **Ignoring project rules or ADRs:** follow approved project decisions unless the user explicitly authorizes a decision review.
