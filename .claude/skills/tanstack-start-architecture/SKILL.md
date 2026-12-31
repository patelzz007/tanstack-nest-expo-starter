---
name: tanstack-start-architecture
description: TanStack Start full-stack boundaries
user-invocable: false
---

# TanStack Start Architecture

## Rules
- Before creating or moving frontend files, read `rules/02-platforms-and-technical-stack/60-frontend-architecture-and-folder-structure.md`; routes compose, features own capability code, and shared packages require demonstrated reuse.
- Import API Zod schemas from `@repo/contracts`; never redeclare transport schemas or derive Swagger contracts from Prisma.
- Keep route files thin and use feature public APIs; do not deep-import another feature internals.
- Start is the application framework; Router is the routing foundation. Treat Query, Form, Table, DB integrations, Store, AI integrations, Virtual, Pacer, Hotkeys and Devtools as separately evaluated capabilities—not a mandatory bundle.
- Select React or Solid deliberately; do not mix their component/runtime assumptions.
- Keep server functions as transport/application entry points. Validate input, authenticate, authorize and invoke explicit use cases.
- Server-only modules, secrets and privileged adapters must never cross into client bundles.
- Use Router loaders/actions, Query and server functions according to clear data ownership; avoid duplicate caches and competing sources of truth.
- Adopt TanStack Form/Table/Virtual/Pacer/Hotkeys/Devtools only when the product needs them; document alternatives and maturity.
- Verify installed versions, adapter compatibility, alpha/beta status and official docs before adoption.
- Treat DB integration as infrastructure; do not let generated ORM types leak into domain/application.
- Use Intent/Oracles/AI libraries only after validating actual package maturity, security and purpose.

## Red Flags & Anti-Patterns
- Installing every TanStack library because it appears in the ecosystem catalogue.
- Treating a server function as authorization by itself.
- Assuming React and Solid integrations are interchangeable.
- Duplicating loader, Query and local store state without ownership rules.

