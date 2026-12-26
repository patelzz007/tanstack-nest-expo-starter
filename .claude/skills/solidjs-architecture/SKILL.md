---
name: solidjs-architecture
description: SolidJS fine-grained reactivity boundaries
user-invocable: false
---

# SolidJS Architecture

## Rules
- Treat Solid as a fine-grained reactive system, not React with different syntax.
- Follow the project's pinned Solid version; distinguish Solid 1.x and Solid 2.x APIs and maturity.
- Use signals, stores, memos, resources and effects according to their documented semantics.
- Avoid copying React hook mental models, dependency arrays, memoization habits or component lifecycle assumptions.
- Keep reactive state ownership explicit; avoid unnecessary effects and duplicated derived state.
- Clean up subscriptions, observers, timers and external resources at their ownership boundary.
- Keep domain/application logic framework-independent.
- Choose routing, SSR and full-stack integration explicitly; do not assume SolidJS alone determines the application framework.

## Red Flags & Anti-Patterns
- Translating React hooks mechanically.
- Effects used to derive values that belong in memos or direct derivation.
- Leaked subscriptions or reactive computations.
- Mixing Solid and React component trees without an explicit interoperability boundary.

