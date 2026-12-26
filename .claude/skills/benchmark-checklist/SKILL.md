---
name: benchmark-checklist
description: Design and evaluate performance benchmarks without speculative optimization or misleading measurements.
user-invocable: false
---

# Benchmark Checklist

## Procedure
1. Identify a user-visible or operational performance objective and a measurable service-level target.
2. Define workload, dataset, environment, warm-up, sample size, concurrency and measurement window.
3. Capture a baseline before changing implementation.
4. Measure the relevant dimension: latency distribution, throughput, memory, CPU, database queries, bundle size, startup or battery/network behavior.
5. Control confounders and repeat runs; report variance and environment.
6. Profile before optimizing. Tie each proposed change to a measured bottleneck.
7. Re-run the same benchmark and compare like-for-like results.
8. Add regression budgets or automated checks only when stable and meaningful.
9. Never invent benchmark results or claim improvement from incomparable runs.

## Red Flags & Anti-Patterns

- **Skipping repository discovery:** this creates assumptions that conflict with actual code and decisions. Inspect first.
- **Treating instructions as evidence:** prose cannot prove a test, command, browser flow or remote action succeeded. Capture observed results.
- **Expanding scope silently:** stop, explain the impact and obtain approval.
- **Inventing tool capability or results:** detect available tools and report limitations honestly.
- **Ignoring project rules or ADRs:** follow approved project decisions unless the user explicitly authorizes a decision review.
