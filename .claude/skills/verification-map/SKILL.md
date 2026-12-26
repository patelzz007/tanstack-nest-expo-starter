---
name: verification-map
description: Create or refresh a repository-specific map of user-visible features and their verification paths.
disable-model-invocation: true
---

# Verification Map

## Create the map
1. Inventory user-visible features from routes, screens, API contracts, domain capabilities and docs.
2. Group by user journey and risk, not just source folders.
3. For each feature record entry point, prerequisites/fixtures, happy path, negative paths, expected state changes, verification method and evidence location.
4. Mark unavailable environments and manual-only checks honestly.
5. Prioritize critical flows: auth, authorization, tenant isolation, payments, data mutation, onboarding and core product journeys.
6. Produce a concise map with ownership and last-verified commit/date.
7. Do not claim every feature was tested merely because it appears in the map.

## Red Flags & Anti-Patterns

- **Skipping repository discovery:** this creates assumptions that conflict with actual code and decisions. Inspect first.
- **Treating instructions as evidence:** prose cannot prove a test, command, browser flow or remote action succeeded. Capture observed results.
- **Expanding scope silently:** stop, explain the impact and obtain approval.
- **Inventing tool capability or results:** detect available tools and report limitations honestly.
- **Ignoring project rules or ADRs:** follow approved project decisions unless the user explicitly authorizes a decision review.

## Composition and handoffs

verify, show-me-your-work
