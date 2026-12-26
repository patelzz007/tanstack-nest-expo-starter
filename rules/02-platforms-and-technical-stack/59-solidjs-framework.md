# SolidJS Framework & UI Engineering

## Purpose and fit

Solid is a reactive UI framework with fine-grained updates. Its component functions establish reactive computations; signals/stores update the exact expressions that depend on changed values rather than relying on a React-style virtual-DOM component rerender model.

Use Solid when the product benefits from its reactive model, performance characteristics, or a deliberate framework choice. Do not choose it solely because benchmarks or slogans say it is faster. Evaluate team knowledge, ecosystem/library compatibility, SSR, routing, accessibility, testing and maintenance.

## Version awareness

The current Solid documentation describes Solid 2.0 as a coordinated platform including core, DOM renderer, router, head management and Vite integration. Solid 1.x and SolidStart have separate legacy documentation and migration guidance. Before implementing or upgrading, inspect the installed major version and use the matching documentation. Never mix 1.x examples and 2.0 APIs without an explicit migration plan.

TanStack Start's official CLI currently exposes React and Solid framework choices. This does not mean every TanStack ecosystem package has identical support across frameworks; verify each library and add-on against the selected Solid version.

## Reactivity rules

- Use signals for scalar reactive values and stores for structured reactive state when their semantics fit.
- Understand tracked reads and writes. Read reactive values inside the reactive scope that should update.
- Avoid unnecessary effects. Prefer derived values/memos and direct data flow over effects that copy state into other state.
- Do not destructure reactive values in ways that lose tracking; follow current Solid guidance for props, stores and accessors.
- Components are not React components. Do not import React hooks, use React mental models, or add memoization/dependency arrays by habit.
- Clean up subscriptions, event listeners, timers and external resources with the framework's ownership/lifecycle APIs.
- Treat async reactivity, mutations and boundaries according to the installed Solid major version.

## Routing and full-stack integration

Choose a router intentionally: Solid Router for a Solid-native app, or TanStack Router/Start when their typed routing and full-stack features are needed and compatibility is verified. Do not combine multiple routers for the same route tree.

For TanStack Start + Solid, use the official CLI/framework template and verify support for every selected add-on. Keep framework-specific route files and server entry points as presentation adapters; business rules remain in application/domain modules.

## Architecture boundaries

Solid components, route definitions, server functions and UI stores belong to presentation/application-facing concerns. They must not become the authoritative home for backend business invariants. Use DDD only where domain complexity warrants it; use Hexagonal ports/adapters for meaningful external dependencies; use CQRS selectively. A simple UI state signal is not a domain aggregate, and a query resource is not automatically CQRS.

In a client application, isolate API transport, local persistence, browser APIs and third-party SDKs behind focused modules/adapters when replacement, security, or testability requires it. The backend remains authoritative for permissions, tenant isolation and business rules.

## Accessibility and UX

Fine-grained reactivity does not guarantee accessible UX. Use semantic HTML, keyboard-operable controls, focus management, reduced-motion support, accessible async/loading/error states, and explicit recovery. Verify screen-reader names and state, not just visual appearance.

## Testing and verification

Test derived reactive behavior, async pending/error/success states, cleanup/disposal, route loading, server/client boundaries and real user interactions. Use the current Solid testing tools and version-specific APIs. Test production build and SSR/hydration paths where enabled.

## Red Flags & Anti-Patterns

- React mental model copied into Solid: component lifecycle and tracking differ; learn the run-once/reactive expression model.
- Unnecessary effects copying derived state: creates glitches and synchronization bugs; derive values directly.
- Reactive reads outside tracked scopes: UI fails to update; read accessors in JSX/memos/effects as appropriate.
- Destructuring that loses reactivity: values become stale; use current props/store access patterns.
- Mixing Solid 1.x and 2.0 APIs: type/runtime failures; follow one pinned major and its migration guide.
- Multiple routers for one app: duplicated navigation state; choose one route owner.
- Assuming all TanStack libraries support Solid equally: adapters/framework support vary; verify package compatibility before adoption.
- Client UI owns authorization: insecure; enforce authorization on the server.
