# Waku Framework

## Purpose and fit

Waku is a minimal React framework for applications using modern React server components and actions. It is a candidate for content-first websites, documentation, marketing, editorial experiences, and selected full-stack applications where its intentionally small framework surface is an advantage.

Waku is React-specific. Do not treat it as a SolidJS framework or as a TanStack Start variant. It composes with ecosystem libraries rather than attempting to own every application concern.

## Rendering model

- Server components are the default. They can perform server-side data access and async rendering but do not own browser interactivity or browser APIs.
- A `'use client'` boundary creates a client subtree. The client module and its transitive imports become part of the browser bundle.
- Keep client boundaries narrow. Pass serializable data and compose server-rendered children deliberately.
- Understand that SSR and React Server Components are related but distinct rendering concerns; verify actual deployment behavior and hydration.
- Waku supports static prerendering and dynamic server rendering. Select render mode per route/content freshness, personalization, and deployment constraints.

## Routing and application structure

Waku's documented file-based routing uses `src/pages`, with layouts and route configuration. Verify the installed Waku version and its current file/config routing APIs before implementation. Do not copy Next.js `app/` conventions or assume Next.js metadata/cache APIs exist.

Keep route/page components focused on composition. Put content retrieval, validation, authorization, and reusable business/application operations behind explicit server-side modules. Use a CMS or content source only when project requirements justify it.

## Data and mutations

- Fetch data close to the server-rendered content where possible.
- Keep privileged database/API access server-only.
- Validate all mutation inputs at runtime and authorize every mutation on the server.
- Keep client components limited to interactive controls and local interaction state.
- Avoid moving an entire page into a client component just to support a small interactive widget.
- Use cache/revalidation semantics that match content freshness and user privacy; never cache private personalized content publicly.

## DDD and Hexagonal boundaries

Waku pages, server components, server actions/functions and route handlers are inbound delivery adapters. They may call application use cases, but must not own core business invariants. External CMS, database, search, analytics and third-party APIs belong behind server-side adapters/ports when they represent meaningful dependencies.

For a static documentation page, do not manufacture aggregates or CQRS handlers. For product/business workflows embedded in Waku, preserve the same DDD/Hexagonal boundaries as the backend. If NestJS owns the authoritative business use case, Waku must call its API rather than duplicate the policy or write around it.

## Security

- Treat every server action/function and route handler as a public attack surface.
- Validate untrusted input and authorize at the server boundary.
- Never trust client-supplied user/tenant identifiers as authority.
- Keep secrets and server-only imports outside client component dependency graphs.
- Sanitize untrusted Markdown/HTML and use safe rendering defaults.
- Ensure static generation cannot publish drafts, private documents, user-specific information or secrets.
- Test direct requests to protected handlers; hiding a button is not authorization.

## SEO and content

Use semantic HTML, useful headings, descriptive metadata, canonical URLs, sitemap and robots behavior supported by the installed Waku version. Verify generated production HTML and metadata rather than copying Next.js SEO APIs. Documentation must be accurate, navigable, version-aware and useful; avoid thin AI-generated filler.

## Testing and verification

Test route resolution, static/dynamic rendering, server/client boundaries, mutation validation, authorization, content sanitization, metadata and production build output. Verify that client bundles do not contain server-only code or secrets. Inspect the production-like rendered page, not only the development server.

## Red Flags & Anti-Patterns

- Treating Waku as Next.js with renamed files: APIs and rendering model differ; use Waku's own current documentation.
- Making the whole page `'use client'`: increases client bundle and weakens server composition; isolate only interactive islands.
- Importing server-only dependencies below a client boundary: risks bundling secrets or incompatible modules; keep the boundary clean.
- Public static generation of private content: build output is public; classify routes and content before prerendering.
- Business rules in server components: couples policy to React rendering; call application use cases.
- Waku used as a Solid runtime: incompatible framework assumptions; Waku is a React framework.
- Assuming a particular router/rendering API without checking version: APIs evolve; verify installed version and tests.
