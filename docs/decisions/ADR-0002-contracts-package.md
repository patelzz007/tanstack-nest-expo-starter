# ADR-0002: Every endpoint is defined once, in a package

- **Status:** Accepted (proposed and accepted 2026-12-30)
- **Decided by:** Plan. `packages/contracts` existed already, with the health schema only.
- **Related:** [ADR-0001](ADR-0001-own-wrapper-over-rest.md), [ADR-0004](ADR-0004-response-envelopes.md)
- **Source:** [#20](https://github.com/patelzz007/tanstack-nest-expo-starter/issues/20),
  [#21](https://github.com/patelzz007/tanstack-nest-expo-starter/issues/21)

## Context

The API and three clients must agree on the method, the path, the input and the output of each endpoint. The API runs on
Node from compiled JavaScript; the clients are bundled by Vite and Metro. All of them need the schemas while running, not
only the types, because both sides validate.

## Options

| Option                                                    | For                                                            | Against                                                                                                                               |
| --------------------------------------------------------- | -------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------- |
| **A package that describes endpoints with Zod**           | One definition for types, validation, Swagger, proxy and batch | It must be built before the API can start                                                                                             |
| Schemas in the API, with the clients importing its types  | No extra package                                               | The clients could then import server code, and would have no schemas at runtime                                                       |
| A plain shared folder without a package. **Not compared** | No build step                                                  | It has no dependencies, build or `exports` of its own (see [#48](https://github.com/patelzz007/tanstack-nest-expo-starter/issues/48)) |

## Decision

`packages/contracts` holds one definition per endpoint: method, path, input schemas, output schema, and whether a phone
may hold the change until it is online. The admin endpoints have an entry of their own, `@repo/contracts/admin`, so that
the bundles of web and mobile do not contain them.

## Why

- Everything else is derived from it: the client's types, the handlers' types, validation, Swagger, what the `/api`
  proxy forwards and what a batch may hold. A new endpoint cannot be forgotten in one of them.
- A handler that takes or returns something else than the contract says does not compile
  ([handler-types.spec.ts](../../apps/api/test/handler-types.spec.ts)).
- Its `exports` keep the admin part apart, which a folder cannot do.

## Consequences

- **Good:** fields that the contract does not name are dropped before they are sent, so an internal field cannot leak.
- **Bad:** the apps run on `dist`. After a change the package must be built; `pnpm dev` does it on save.
- **Bad:** an output schema cannot transform a value, because the server could not undo it. See the comment on `item` in
  [envelope.ts](../../packages/contracts/src/envelope.ts).
- **Bad:** a phone keeps an old version of the contract until it is updated. Add optional fields; do not rename or remove.

## Look at this again when

- The API is deployed apart from the apps, or gets clients outside this repository. The contract then needs versions.
