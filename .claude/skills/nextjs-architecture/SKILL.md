---
name: nextjs-architecture
description: Next.js application boundaries
user-invocable: false
---

# Next.js Architecture

## Rules
- Treat React components, Server Components, Server Actions, Route Handlers and framework caches as presentation/delivery mechanisms.
- Keep business decisions in explicit application/domain modules, not in JSX, route files or server actions.
- Server Actions are transport entry points, not a replacement for use cases or authorization policy.
- Validate all untrusted inputs at server boundaries; authenticate and authorize on the server for every sensitive operation.
- Keep secrets and privileged adapters server-only; prevent server modules from entering client bundles.
- Keep client components narrow; avoid moving data access and business orchestration into the browser.
- Do not import NestJS implementation details into the frontend. Share stable contracts only.
- Verify caching, revalidation, streaming and navigation behavior against the installed Next.js version.

## Red Flags & Anti-Patterns
- Treating Server Actions as authorization.
- Importing Prisma or secret-bearing modules into client code.
- Duplicating domain invariants in forms and server actions.
- Using framework cache behavior without explicit invalidation tests.

