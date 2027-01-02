# ADR-0036: Cross-platform boundaries

- **Status:** Accepted (2027-01-01, at the Phase 0 gate); built in Phases 1 and 12
- **Decided by:** Owner (answer 19: shared logic only, the native components keep working, no native spreadsheet;
  Phase 0 answer 6: native keeps its HTML export until someone asks for PDF). Spec (§7 "Expo and React Native
  boundary"). Rule 60 §6.3. Agent: the table of runtimes, the lint sets and the React Native bundle check; the owner did
  not choose those separately.
- **Related:** [ADR-0034](ADR-0034-data-grid-ports.md), [ADR-0035](ADR-0035-data-grid-preferences.md),
  [ADR-0042](ADR-0042-data-grid-jspdf.md)
- **Source:** [#51](https://github.com/patelzz007/tanstack-nest-expo-starter/issues/51); the
  [audit](../initiatives/data-grid/DATA-GRID-AUDIT.md) §6; the
  [architecture](../initiatives/data-grid/DATA-GRID-ARCHITECTURE.md) §9 and §10; rule
  [60](../../rules/02-platforms-and-technical-stack/60-frontend-architecture-and-folder-structure.md) §6.3

## Context

Lint already keeps web and native apart. `packages/ui/src/**` refuses React Native, Expo and `@repo/ui-native`
(`NO_NATIVE`), and `packages/ui-native/src/**` refuses `@repo/ui`, `react-dom`, the web router and Base UI (`NO_DOM`)
(`vite.config.ts:329-330`). `@repo/ui-kit-logic` runs on browser, node and React Native
(`packages/ui-kit-logic/package.json`, `repo.runtimes`), and its only browser check is the `isBrowserRuntime` guard
(`packages/ui-kit-logic/src/browser/runtime.ts:6`).

The native kit has its own grid and table, with its own feature bundle
(`packages/ui-native/src/lib/data-grid.ts:146`). It has no persistent storage adapter, its storage port is synchronous,
and its "pdf" export writes HTML (`packages/ui-native/src/lib/data-table.ts:195-201`). The money formatter is web-only
(`packages/ui/src/lib/format/money.ts`).

## Options

| Option                                                         | For                                                 | Against                                                                        |
| -------------------------------------------------------------- | --------------------------------------------------- | ------------------------------------------------------------------------------ |
| **Shared logic only; the native components keep their props**  | Answer 19; native gains the rules without a rewrite | Two renderers to keep in step                                                  |
| A native grid on the new engine and its registration functions | One API on both platforms                           | A large rewrite nobody asked for; the spreadsheet DOM has no native equivalent |
| One universal component through React Native Web. Not compared | One component                                       | Not compared                                                                   |

## Decision

| Layer                                                                                       | Runs on                              |
| ------------------------------------------------------------------------------------------- | ------------------------------------ |
| `@repo/ui-kit-logic` `data-grid/*`, `@repo/contracts`, `@repo/query`                        | Browser, Node, React Native          |
| `@repo/ui` component entries and renderers                                                  | Browser and server render (web only) |
| `@repo/ui` web adapters (storage, clipboard, download, Web Worker, ExcelJS, the jsPDF save) | Browser only, loaded when used       |
| `@repo/ui-native` grid and table                                                            | React Native                         |

- **Lint holds it.** `NO_NATIVE` and `NO_DOM` stay. `UI_HAS_NO_DATA_ACCESS` keeps `packages/ui` off data access and
  routers, and `packages/ui-kit-logic/src/data-grid/**` refuses React, React DOM and React Native
  ([ADR-0034](ADR-0034-data-grid-ports.md)). Both are added in Phase 1.
- **A quality-gate test in `packages/quality-gates`** (Phase 12) bundles the `ui-kit-logic` entry with React Native's
  resolution conditions and finds no DOM global.
- **In Phase 12 the native kit swaps internals** for the shared logic where the behaviour is the same: the filter tree
  and its evaluator, the CSV writer, versioned preferences with an async store (AsyncStorage), formatting and the
  selection reducer. Its props do not change, and its own feature bundle stays. Registration functions are web-only.
- **No native spreadsheet.** Native keeps its HTML export until someone asks for PDF.

## Consequences

- **Good:** the rules (filters, aggregation, preferences, formatting) are written once and run on every platform.
- **Good:** a browser-only module cannot reach the phone without failing lint or the bundle check.
- **Bad:** the web and native renderers are still two pieces of code.
- **Bad:** the native kit does not get the web's features, such as editing, pivot or the spreadsheet.

## Look at this again when

- Someone asks for PDF on the phone: the jsPDF renderer in `ui-kit-logic` can be called from native.
- The native kit needs a feature the web has: decide then whether its renderer takes the registration functions.
