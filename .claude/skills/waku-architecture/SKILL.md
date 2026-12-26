---
name: waku-architecture
description: Waku React Server Components boundaries
user-invocable: false
---

# Waku Architecture

## Rules
- Treat Waku as a distinct minimal React framework, not a Next.js clone.
- Follow the installed Waku version's documented routing, rendering, server/client and mutation APIs.
- Keep server-only data access and secrets on the server; expose only deliberate serializable data to client components.
- Keep interactive client islands narrow and intentional.
- Keep business rules in domain/application modules independent of Waku.
- Use Waku for the project profile's approved content-first or minimal full-stack use case; do not assume it replaces every web platform.
- Verify static/dynamic rendering, metadata, navigation and deployment behavior in the actual target runtime.

## Red Flags & Anti-Patterns
- Copying Next.js conventions or APIs into Waku without verification.
- Importing server-only dependencies into client components.
- Putting business invariants inside route components.
- Claiming RSC behavior without runtime verification.

