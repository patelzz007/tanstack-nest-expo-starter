# Data grid: architecture

Status: Phase 1. The target design is in
[DATA-GRID-ARCHITECTURE.md](../../../../docs/initiatives/data-grid/DATA-GRID-ARCHITECTURE.md); this guide describes
what is built.

## Purpose

`DataTable` and, later, `Spreadsheet` share one engine. The engine renders; it does not fetch data, route or store
anything. The rules about data live in a framework-free domain, and the outside world is reached through ports.

## The layers

| Layer          | Where                                         | Knows                                | Never imports                               |
| -------------- | --------------------------------------------- | ------------------------------------ | ------------------------------------------- |
| Wire contracts | `packages/contracts/src/grid.ts`              | Zod                                  | Anything else                               |
| Domain         | `packages/ui-kit-logic/src/data-grid/`        | the contracts, plain TypeScript      | React, React Native, TanStack's React parts |
| Engine         | `packages/ui/src/internal/data-grid/`         | the domain, React, TanStack Table v9 | `@repo/query`, TanStack Query, a router     |
| Component      | `packages/ui/src/components/data-table/`      | the engine, the kit's table parts    | the same                                    |
| Adapters       | the app (data and router), `@repo/ui` (later) | the ports, and whatever they wrap    | —                                           |

`pnpm lint` enforces the two "never imports" columns with the `UI_HAS_NO_DATA_ACCESS` and `DOMAIN_IS_FRAMEWORK_FREE`
sets in `vite.config.ts`, and `packages/quality-gates/src/__tests__/lint-boundaries.test.ts` proves each set refuses
what it should.

## The domain

`packages/ui-kit-logic/src/data-grid/` is plain TypeScript, so the web kit, the native kit and the server can use it.

| Folder       | What it holds                                                                                                              |
| ------------ | -------------------------------------------------------------------------------------------------------------------------- |
| `query/`     | `createGridQuery`, the query value object: parsed with `GridQuerySchema`, so it always keeps its rules                     |
| `types/`     | `GridResult` (errors are values), the command base types, `GridRowSelection` (an alias of `SelectionScope`), `GridWarning` |
| `ports/`     | The read port, the write port, preferences, clipboard, clock, time zone and warnings                                       |
| `adapters/`  | Platform-free adapters: system and fixed clocks, console and memory warnings, an array read port                           |
| `features/`  | `resolveGridFeatures` and `createGridIntrospection`                                                                        |
| `ids/`       | `assertUniqueGridRowIds` and `assertUniqueGridColumnIds`                                                                   |
| `events/`    | `createGridEventBus`, typed over a union of events                                                                         |
| `lifecycle/` | `createGridLifecycle`: setup after mount, cleanup in reverse on unmount                                                    |
| `state/`     | `pickGridSlice` and `resolveGridState`: which value of a slice wins                                                        |

Parallel tracks add `csv/`, `formulas/`, `aggregation/`, `pivot/`, `money/`, `export/`, `format/`, `selection/`,
`keyboard/`, `transactions/` and `preferences/`, each against these ports.

## The engine

`useGrid` (`packages/ui/src/internal/data-grid/use-grid.ts`):

1. resolves the feature list once, on the first render, and sends each warning to the `warnings` port;
2. composes TanStack's `features` object from the active features only (`composeGridTableFeatures`);
3. builds the table with `useTable`;
4. throws if two rows or two columns share an id;
5. runs each feature's `setup` after mount and its cleanup on unmount, publishing `feature-setup` and
   `feature-cleanup` events.

It returns the TanStack table, the introspection (`has`, `list`, `disabled`) and the event bus.

TanStack's `features` object must stay the same for a table's life. `DataTable` therefore keys its inner table on
`gridFeatureSignature(features)`: a different list mounts a new table.

## Rendering on the server

The engine runs no effect on the server, so no feature's setup runs there. `DataTable` renders the same markup on the
server and on the first client render; its tests check this with `renderToString`.

## Decisions

[ADR-0030](../../../../docs/decisions/ADR-0030-data-grid-engine.md) (engine),
[ADR-0031](../../../../docs/decisions/ADR-0031-data-grid-components.md) (components),
[ADR-0032](../../../../docs/decisions/ADR-0032-data-grid-feature-registration.md) (registration),
[ADR-0033](../../../../docs/decisions/ADR-0033-data-grid-state.md) (state),
[ADR-0034](../../../../docs/decisions/ADR-0034-data-grid-ports.md) (ports),
[ADR-0039](../../../../docs/decisions/ADR-0039-data-grid-errors.md) (errors).
