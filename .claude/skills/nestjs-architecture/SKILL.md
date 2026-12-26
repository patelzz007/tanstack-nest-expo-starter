---
name: nestjs-architecture
description: NestJS-specific engineering boundaries
user-invocable: false
---

# NestJS Architecture

## Rules
- Treat NestJS as the delivery/composition framework, not the owner of domain policy.
- Keep domain code free of Nest decorators, modules, request objects and framework exceptions.
- Use Nest providers/modules at the composition boundary to wire application ports to infrastructure adapters.
- Keep controllers thin: transport validation/mapping and invocation only.
- Keep application use cases independent of Prisma clients and Nest request lifecycle.
- Scope request/tenant context explicitly; never rely on ambient mutable globals.
- Keep Prisma transactions, RLS/session setup and adapter mapping in infrastructure/application orchestration as appropriate.
- Use `@nestjs/cqrs` only if its abstractions provide real value; do not equate package usage with CQRS.
- Test domain behavior without Nest testing modules; test composition and adapters separately.

## Red Flags & Anti-Patterns
- Domain entities decorated with Nest or Prisma annotations.
- Controllers containing business workflows.
- Injecting PrismaService into domain/application policy.
- Request-scoped provider sprawl without measured need.

