---
name: reflect
description: Review the completed work for lessons, residual risks and improvements to future execution.
user-invocable: false
---

# Reflect

## Reflection
1. Compare intent, plan and actual result.
2. Inspect evidence for rework, failed assumptions, escaped bugs and verification gaps.
3. Identify one or more causal factors without blame.
4. Recommend changes to code, tests, automation, architecture or concise instructions.
5. Prefer a durable executable check over another paragraph when possible.
6. Do not edit policy or skills without authorization.
7. Output lessons, proposed actions, owner/approval needs and residual risks.

## Red Flags & Anti-Patterns

- **Skipping repository discovery:** this creates assumptions that conflict with actual code and decisions. Inspect first.
- **Treating instructions as evidence:** prose cannot prove a test, command, browser flow or remote action succeeded. Capture observed results.
- **Expanding scope silently:** stop, explain the impact and obtain approval.
- **Inventing tool capability or results:** detect available tools and report limitations honestly.
- **Ignoring project rules or ADRs:** follow approved project decisions unless the user explicitly authorizes a decision review.
