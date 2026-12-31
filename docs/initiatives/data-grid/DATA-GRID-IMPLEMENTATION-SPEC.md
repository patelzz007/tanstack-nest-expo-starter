# Data grid ecosystem: implementation specification

> [!IMPORTANT]
> **The owner's answers in issue #51 take precedence over this specification wherever they differ.** Those answers, and the summary of how they change the spec, are copied first below from the issue body (2027-01-01) as Part A. **Part C, the owner's answers at the Phase 0 gate (also 2027-01-01), comes right after Part A and wins over Part A wherever the two differ.** In particular, "Two answers I took literally" at the end of Part A is resolved by Part C answers 1 and 2: there is no public `DataGrid`, and dates show in the viewer's own time zone. The specification itself follows, as Part B, copied **word for word** from the issue's two comments (sections 1–8, then 9–18). Do not edit the specification text; record changes as owner answers ([OWNER-ANSWERS-PHASE0.md](OWNER-ANSWERS-PHASE0.md)) or ADRs (ADR-0030 to ADR-0050 in `docs/decisions/`).

Source: GitHub issue #51, "Data grid ecosystem: one engine, DataTable, DataGrid and Spreadsheet, with presets for the 30 ReUI Advanced examples".

---

# Part A: the owner's answers (from the issue body)

## The owner's answers (2027-01-01)

### A. Scope, delivery and process

| #   | Question                                          | Owner's answer                                                                       |
| --- | ------------------------------------------------- | ------------------------------------------------------------------------------------ |
| 1   | One issue, or an epic with a sub-issue per phase? | **One single issue** (this one)                                                      |
| 2   | One PR per phase?                                 | **No: a single PR**                                                                  |
| 3   | When to start?                                    | **Branch from `main` after #49 and #50 merge**                                       |
| 4   | Worktree, or a branch in the main checkout?       | **A worktree**                                                                       |
| 5   | Is Phase 0 a review gate?                         | **Yes: the audit and the migration plan are a gate**                                 |
| 6   | First release: everything, or a P0 MVP?           | **Everything.** The "everything" decision stands                                     |
| 7   | A review checkpoint after each phase?             | **No: one PR that covers everything**                                                |
| 8   | Where do the spec and plan live?                  | **`docs/initiatives/data-grid/`**: the spec, implementation plan, progress and audit |

### B. Where the spec meets the repository's rules

| #   | Question                                                                                                                                     | Owner's answer                                                                                                                                                                                        |
| --- | -------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 9   | Coverage: the spec's 95% or the repo's 100%?                                                                                                 | **Keep 100%.** The gate is stricter                                                                                                                                                                   |
| 10  | The spec's "no unnecessary type assertions" vs the repo's ban on `as`, `!`, `in`, `typeof` expressions, `Array.isArray` and numeric indexing | **The repository's stricter rules win**                                                                                                                                                               |
| 11  | The flat `packages/ui/src/components/` rule vs the spec's nested folders                                                                     | **Nested, and nested folders are now allowed for low-level components** in general                                                                                                                    |
| 12  | ADR location                                                                                                                                 | **Central ADRs, ADR-0030 onwards,** in `docs/decisions/`. The guides go in `packages/ui/docs/data-grid/`                                                                                              |
| 13  | Data fetching: the spec names TanStack Query directly                                                                                        | **Follow the guide we already follow:** apps never import TanStack Query; `@repo/query` is the only place that does. `packages/ui` defines a data-source port, and `@repo/query` provides the adapter |
| 14  | URL state                                                                                                                                    | **Same as 13:** a router-adapter port in `packages/ui`, filled by each app. `packages/ui` imports no router                                                                                           |
| 15  | Test placement                                                                                                                               | **`__tests__/` beside the code** (rule 11)                                                                                                                                                            |

### C. Naming and the existing code

| #   | Question                                                                          | Owner's answer                                                                                                                                                           |
| --- | --------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| 16  | The existing ReUI-derived `DataGrid` clashes with the spec's analytics `DataGrid` | **Extract whatever in the current `data-grid` can be used. The end goal is to combine `data-grid` and `data-table` into one** (see "Two answers I took literally" below) |
| 17  | The `upstream-sync` copy of ReUI's data-grid                                      | **Stop syncing it and remove the copy**                                                                                                                                  |
| 18  | Migrating consumers                                                               | **Yes: every consumer moves when the API changes. No deprecation period; the old code is deleted in Phase 13**                                                           |
| 19  | Native scope                                                                      | **Shared logic only.** The existing native components keep working; no native spreadsheet                                                                                |
| 20  | The grid's React Compiler opt-out                                                 | **Keep it, and record it in an ADR**                                                                                                                                     |

### D. ReUI and licensing

| #   | Question                                      | Owner's answer                                                                                       |
| --- | --------------------------------------------- | ---------------------------------------------------------------------------------------------------- |
| 21  | Use ReUI Pro (licence or MCP) for the blocks? | **No.** Build from the public catalogue pages and docs only, so no Pro source is ever seen or copied |
| 22  | Parity: functional, or visual too?            | **Functional parity, in our own design**                                                             |
| 23  | A block's details aren't visible publicly     | **Define the features ourselves and record them in `PRESETS.md`**                                    |

### E. Presets and sample data

| #   | Question                                                                                                 | Owner's answer                                                                                  |
| --- | -------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------- |
| 24  | Generic presets in `packages/ui`; the 30 ReUI-inspired and 12 extra scenarios as admin showcase examples | **Yes**                                                                                         |
| 25  | Generated sample data in the showcase                                                                    | **Yes, in the showcase only, never in the app pages** (seeded and generated, never real people) |
| 26  | Mobile showcase                                                                                          | **Show whatever the native side can show**                                                      |
| 27  | Locale and currency                                                                                      | **They come from the consumer.** The showcase demos use `en-MY` and MYR                         |

### F. Public API

| #   | Question                                                         | Owner's answer                                                                                                     |
| --- | ---------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------ |
| 28  | `features={{ sorting: true }}` objects or registration functions | **Registration functions** (`features={[sorting(), filtering({ … })]}`), **with presets that bundle them**         |
| 29  | Controlled state shape                                           | **A pair per slice, as TanStack does** (`sorting` and `onSortingChange`, …), **plus an optional whole-state pair** |
| 30  | A missing feature dependency                                     | **Warn, in every environment** (development, test and production); never throw                                     |
| 31  | Spreadsheet model                                                | **Typed records with A1 addressing**, plus a matrix mode only if a preset needs one                                |
| 32  | Several sheets or tabs in one spreadsheet                        | **Yes, in the first release**                                                                                      |

### G. Data source and backend

| #   | Question                                                                | Owner's answer                                                                                                 |
| --- | ----------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------- |
| 33  | API work                                                                | **Contracts in `@repo/contracts` plus one reference endpoint (todos).** Other endpoints come later             |
| 34  | A test-only endpoint that generates records for the million-record test | **Yes**                                                                                                        |
| 35  | Remote user preferences                                                 | **The port and the local adapters now; the remote adapter after #41**                                          |
| 36  | Saved views                                                             | **Personal only for now, but build "saved views" fully, with tests.** It connects to real users once #41 lands |
| 37  | Conflicts                                                               | **The port reports conflicts, and the consumer chooses.** The todos reference keeps last write wins (ADR-0011) |
| 38  | Exporting all matching rows                                             | **Through a consumer-supplied server export callback.** The grid never fetches everything itself               |

### H. Dependencies (the owner's approval, where an answer adds one)

| #   | Capability                | Owner's answer                                                                                                                                                       |
| --- | ------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 39  | CSV                       | **Build what Papa Parse does in our own code**, so we control it: no Papa Parse dependency. Papa Parse is MIT; if any of its code is ported, keep its licence notice |
| 40  | XLSX                      | **ExcelJS, imported dynamically** (approved)                                                                                                                         |
| 41  | PDF                       | **Add jsPDF and jspdf-autotable** (approved), behind the existing PDF writer in `ui-kit-logic`, and build from there                                                 |
| 42  | Decimal maths             | **big.js for aggregations** (approved), **and integer minor units for currency**                                                                                     |
| 43  | Formulas                  | **Extend our own parser and evaluator** (no HyperFormula, which is GPL v3 without a commercial licence)                                                              |
| 44  | Property-based tests      | **`fast-check`** (approved, as a dev dependency)                                                                                                                     |
| 45  | Visual regression tooling | **Left to the implementer** (see "Implementer's choices")                                                                                                            |
| 46  | Benchmarks                | **Vitest bench, run locally on the owner's Mac. Results go in `PERFORMANCE.md`; no CI gate**                                                                         |
| 47  | Bundle size               | **Lazy chunks, a budget recorded per component, and a warning (not a failure) when one is exceeded**                                                                 |

### I. Behaviour

| #   | Question                            | Owner's answer                                                                                                                                                                                                                   |
| --- | ----------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 48  | Undo history limit                  | **100 transactions, configurable**                                                                                                                                                                                               |
| 49  | Import limits                       | **100 MB and 500,000 rows by default, parsed in a Web Worker, both configurable**                                                                                                                                                |
| 50  | Pasting from Excel or Google Sheets | **TSV and plain text only. Never parse clipboard HTML**                                                                                                                                                                          |
| 51  | Keyboard model                      | **Excel-style, with Cmd on macOS and Ctrl elsewhere,** documented in a table                                                                                                                                                     |
| 52  | Dates and time zones                | **Every date is an epoch value in code, and converted to UTC when the user views it** (see "Two answers I took literally")                                                                                                       |
| 53  | Density                             | **Keep the existing three densities,** as compact, default and spacious                                                                                                                                                          |
| 54  | RTL                                 | **Test it with a test-only RTL locale**                                                                                                                                                                                          |
| 55  | Charts in cells                     | **Lightweight SVG sparklines, bars and heatmaps** (building on `chart-marks.tsx`). **Recharts only in panels**                                                                                                                   |
| 56  | "Select all matching"               | **The spec's model:** explicit IDs, excluded IDs, an all-matching flag tied to a query identity, and a reset when the filters change. **Plus a confirmation that shows the count before any bulk action on everything matching** |

### J. Accessibility and verification

| #   | Question                    | Owner's answer                                                                             |
| --- | --------------------------- | ------------------------------------------------------------------------------------------ |
| 57  | Manual screen-reader passes | **Skip.** No manual VoiceOver or NVDA pass. Automated checks and announcement tests remain |
| 58  | WCAG 2.2 AA scope           | **The three components and the cell renderers fully; each preset with an axe scan**        |

## How the answers change the spec

Where the spec below says otherwise, these win:

- **Delivery:** one issue and **one PR** for everything, in a worktree branched from `main` after #49 and #50 merge. The spec's phases (0–13) and its Phase → Subphase → Task → Subtask → Verification → Documentation discipline still structure the work and the progress log inside that PR. **Phase 0 is a hard gate:** stop for the owner's review of the audit and the migration plan.
- **Quality:** 100% coverage on all four measures (not 95%). The repository's bans apply everywhere: `any`, `unknown`, `never`, `as` including `as const`, `!`, `typeof` expressions, `in`, `Array.isArray`, numeric indexing, suppression comments. Explicit return types, a doc comment on every function, `pnpm strict` "no change from the baseline", and `pnpm ci:local` green.
- **Folders:** nested folders are allowed (now also for other low-level components). Tests go in `__tests__/` beside the code. The spec's documents go in `packages/ui/docs/data-grid/`, except its `decisions/ADR-001…008`: those become central ADRs, **ADR-0030 onwards** in `docs/decisions/`. The initiative's spec, plan, progress and audit go in **`docs/initiatives/data-grid/`** (so [DATA-GRID-AUDIT.md](DATA-GRID-AUDIT.md), [DATA-GRID-ARCHITECTURE.md](DATA-GRID-ARCHITECTURE.md), [DATA-GRID-MIGRATION-PLAN.md](DATA-GRID-MIGRATION-PLAN.md) and `DATA-GRID-IMPLEMENTATION-SPEC.md` live there).
- **Data fetching and URL state:** `packages/ui` defines ports and never imports TanStack Query, `@repo/query` or a router. `@repo/query` provides the grid's data-source adapter; each app provides the router adapter. The spec's "Data fetching: TanStack Query" row means "through `@repo/query`".
- **Existing grid:** what can be reused from today's `components/data-grid` is extracted into the shared engine, with the goal of one combined `data-grid` and `data-table`. The `upstream-sync` copy of ReUI's data-grid is removed, and that component is no longer synced. Every consumer migrates in the same PR; the old code is deleted in Phase 13.
- **Dependencies:** no Papa Parse (its behaviour is rebuilt in our code). These are approved: **ExcelJS** (dynamically imported), **jsPDF + jspdf-autotable** (behind the existing PDF writer), **big.js**, **fast-check** (dev), and the visual-regression tool below. Nothing else may be added without asking; the spec's acceptance criteria (section 7) are recorded in an ADR for each one.
- **API:** features are registration functions bundled by presets, controlled state is a pair per slice plus an optional whole-state pair, and a missing feature dependency **warns** (it never throws) in every environment.
- **Spreadsheet:** typed records with A1 addressing; **several sheets per spreadsheet in the first release**.
- **Limits and defaults:** history 100, imports 100 MB / 500,000 rows in a Web Worker, TSV and plain-text paste only, Excel-style keys, three densities, SVG in-cell charts, a count confirmation before an "everything matching" bulk action.
- **Backend:** grid query contracts in `@repo/contracts`, the todos endpoint as the reference, plus a test-only generated-records endpoint for the million-record test. Remote preferences come after #41; saved views are built and tested now, personal only.
- **Accessibility:** WCAG 2.2 AA for the components and renderers; an axe scan for each preset; **no manual screen-reader pass** (the spec's "test with actual screen readers" is dropped).
- **ReUI:** public pages and docs only; functional parity in our own design; no Pro source or assets, never through the ReUI MCP connector either.

## Implementer's choices (the owner left these open)

- **Visual regression (45):** Playwright screenshot tests of the grid's reference screens (the list in spec section 11.7), with Playwright as a dev dependency. Run them with a `pnpm` script locally and in a separate CI job; baselines are committed. To be confirmed in an ADR during Phase 0.

## Two answers I took literally (to confirm at the Phase 0 gate)

1. **16, "combine data-grid and data-table into one".** I read this as "build one shared engine and fold today's `DataGrid` and `DataTable` into it". The spec's three public components (`DataTable`, `DataGrid`, `Spreadsheet`) stay as entry points over it. If the owner meant one single public table component (records and analytics together, with `Spreadsheet` separate), the Phase 0 architecture proposes that instead.
2. **52, dates.** Values are epoch milliseconds everywhere in code, and **displayed in UTC**, not in the viewer's time zone. Date-only values are never shifted. If the owner meant the viewer's own time zone, only the display formatter changes.

---

# Part C: the owner's Phase 0 answers (2027-01-01)

The owner answered the twelve Phase 0 questions on 2027-01-01, in the last comment of #51, after reading the Phase 0 summary. These answers approve the Phase 0 gate. **They win over Part A, and over the audit's recommendations, wherever they differ.** Answers 1 and 2 settle "Two answers I took literally" above. [OWNER-ANSWERS-PHASE0.md](OWNER-ANSWERS-PHASE0.md) keeps the same table, with the ADR and the document section that records each answer.

| #   | Question                                                                    | Options offered                                                                                                                                                                                   | Owner's answer                                                                                                                                                                                                                                                                    | What it means for the plan                                                                                                                                                                                                                                                                                                                                                  |
| --- | --------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | Answer 16: what does "combine data-grid and data-table into one" mean?      | A. Three entry points (`DataTable`, `DataGrid`, `Spreadsheet`) over one engine (recommended). B. One table component plus `Spreadsheet`. C. One component for everything                          | "If data-table and data-grid are doing the same thing, why do I need data-grid..? I also don't think that there are things that data-grid can do that data-table can't.."                                                                                                         | **B: one table component, `DataTable`, plus `Spreadsheet`.** There is no public `DataGrid`. Grouping, aggregation, pivot, faceting, renderers and KPI cells are features that `DataTable` registers. The ReUI copy in `components/data-grid` is deleted once its few unique behaviours are in the engine. Resolves Part A answer 16 and the first "answer I took literally" |
| 2   | Answer 52: which time zone does the grid show dates in?                     | A. Always UTC. B. A `DisplayRegion` from the consumer, the showcase in UTC (recommended). C. The viewer's own zone                                                                                | "Say I update something at 1:00am 1st Jan 2027 in KL, but it's 1pm 31st Dec 2026 in USA, people from KL and USA should view it based on their current timezone"                                                                                                                   | **C: store epoch values; show each in the viewer's own time zone.** Replaces the "UTC" reading of answer 52. Renderers take the zone; the consumer passes the viewer's. A server render must match the first client render, so the zone is resolved deliberately (ADR-0038). Resolves the second "answer I took literally"                                                  |
| 3   | Where do the grid query contract and the ports live?                        | The wire schema in `@repo/contracts` and the ports in `@repo/ui-kit-logic` (recommended), or a copy of the query shape in each package                                                            | The wire schema (`GridQuerySchema`, `GridPageSchema`) in `@repo/contracts`; the port interfaces in `@repo/ui-kit-logic`, which gains a dependency on `@repo/contracts`; `@repo/query` gains one on `@repo/ui-kit-logic`. `packages/ui` re-exports the port types from its entries | As written                                                                                                                                                                                                                                                                                                                                                                  |
| 4   | The 34 ReUI free examples (`c-data-grid-1…34`)                              | Rewrite each on the new component (recommended), or delete them                                                                                                                                   | "Show all the examples at showcase, both free and paid one (paid as in the ones that we're gonna implement)"                                                                                                                                                                      | **The showcase shows every example:** the free ReUI-style ones, rebuilt on the new `DataTable`, and the 30 Advanced and 12 extra scenarios that we build                                                                                                                                                                                                                    |
| 5   | Remove only the data-grid part of the upstream mirror, or the whole mirror? | Only the data-grid part (recommended), or the whole mirror and `upstream-sync`                                                                                                                    | Remove only the data-grid files, their manifest entries and their examples. Keep the tool and the rest of the mirror                                                                                                                                                              | As written. The removal happens in Phase 13                                                                                                                                                                                                                                                                                                                                 |
| 6   | Where does jsPDF run, and does native get real PDFs?                        | jsPDF in `ui-kit-logic`, loaded on demand, native keeps its HTML export (recommended)                                                                                                             | jsPDF and autotable as dependencies of `ui-kit-logic`, loaded with dynamic `import()` only when a PDF is made. Web uses it in Phase 10. Native keeps its HTML export until someone asks for PDF (answer 19: shared logic only)                                                    | As written (ADR-0042)                                                                                                                                                                                                                                                                                                                                                       |
| 7   | Do configuration errors other than a missing feature also warn?             | Throw for duplicate ids, warn for the rest (recommended)                                                                                                                                          | Keep throwing for duplicate ids, which would corrupt selection and editing. Warn for everything else, including orphan filters and unknown saved columns                                                                                                                          | As written (ADR-0039)                                                                                                                                                                                                                                                                                                                                                       |
| 8   | Keep jsPDF's optional dependencies out of the lockfile?                     | List them under pnpm's `ignoredOptionalDependencies` (recommended), or let pnpm install them                                                                                                      | List them under pnpm's `ignoredOptionalDependencies`, so they are never installed                                                                                                                                                                                                 | As written                                                                                                                                                                                                                                                                                                                                                                  |
| 9   | May the old components move to `components/legacy/` in Phase 1?             | Yes (recommended), or build the new code under temporary names and rename it in Phase 13                                                                                                          | Yes                                                                                                                                                                                                                                                                               | They move in Phase 1 and are deleted in Phase 13                                                                                                                                                                                                                                                                                                                            |
| 10  | Density names: `comfortable` or `default`?                                  | Rename to `default` and migrate saved preferences (recommended)                                                                                                                                   | Rename it to `default`, and migrate saved preferences from `comfortable` (the new versioned preferences can do this)                                                                                                                                                              | As written                                                                                                                                                                                                                                                                                                                                                                  |
| 11  | Which currencies does the grid accept?                                      | Any ISO 4217 code, with a minor-unit table in `ui-kit-logic` (recommended)                                                                                                                        | The grid's currency renderer takes any ISO 4217 code, with a minor-unit exponent table in `ui-kit-logic`. `SaleCurrencySchema` stays as the app's own list                                                                                                                        | As written (ADR-0040)                                                                                                                                                                                                                                                                                                                                                       |
| 12  | Which Phase 0 files go into the repository, and when?                       | The spec, plan, progress, audit, architecture, migration plan, dependency decisions and the answers in `docs/initiatives/data-grid/`; `PRESETS.md` in `packages/ui/docs/data-grid/` (recommended) | "Create them once PR 50 has been merged, but don't push yet.. I'd want you to commit & push once all the phases are done.."                                                                                                                                                       | **The Phase 0 files are committed on the new branch after #50 merges. Commits stay local; the branch is pushed, and the PR opened, only when every phase is done**                                                                                                                                                                                                          |

---

# Part B: the specification, verbatim

**Specification, part 1 of 2 (sections 1–8), verbatim**

# Production implementation specification: Universal Data Grid Ecosystem

`Architecture approved` · `Full feature scope` · `Breaking redesign permitted`

**Project:** `patelzz007/tanstack-nest-expo-starter`

**Package:** `packages/ui`

**Primary objective:** Build an independently composable, production-grade Data Grid ecosystem that reproduces the functional capabilities of ReUI Advanced without requiring ReUI Pro, while incorporating additional spreadsheet, analytics, reporting and enterprise data-management capabilities.

Your three decisions establish the architectural direction:

1. **Ecosystem:** Three public components sharing a common engine.
2. **Everything:** Full feature scope, including specialised grid presets.
3. **Redesign:** Existing APIs are not constraints. We can restructure the implementation properly rather than carrying forward architectural compromises.

I would establish one non-negotiable principle:

> Build the engine once, build capabilities independently, and compose those capabilities into specialised user experiences.

We should not create three independent table implementations. Nor should we create one enormous component with hundreds of boolean props.

The implementation must be modular, strongly typed, tree-shakeable where practical, accessible, testable and suitable for long-term maintenance.

---

## 1. Reference and technology decisions

The primary reference is the [ReUI Advanced Data Grid](https://reui.io/blocks/data-grid/advanced), with its 30 specialised examples. Its current catalogue includes advertising performance, regional P&L, SLO reliability, inventory, HR scorecards, supplier quality, forecasting, scheduling, project budgets and invoice management.

There is an important technical opportunity here: the current TanStack Table documentation describes a feature/plugin architecture with opt-in capabilities, including cell selection, cell spanning, grouping, aggregation, faceting, filtering, pinning and resizing. This aligns very closely with the architecture we want.

**Technology policy:**

| Area                 | Decision                                       |
| -------------------- | ---------------------------------------------- |
| Core engine          | TanStack Table                                 |
| Virtualisation       | TanStack Virtual                               |
| Drag and drop        | Existing compatible DnD dependency, or dnd-kit |
| Forms and validation | TanStack Form + Zod                            |
| Data fetching        | TanStack Query                                 |
| URL state            | Router adapter                                 |
| Charts               | Existing chart library, or Recharts            |
| CSV                  | Papa Parse                                     |
| Excel                | ExcelJS                                        |
| Date operations      | Existing date utility                          |
| Styling              | Existing `packages/ui` design system           |
| Icons                | Existing icon system                           |

The versions must be verified against the actual workspace before installation. In particular, the specification must not blindly mix TanStack Table v8 and v9 APIs. The current documentation describes v9's opt-in feature registration, which is materially different from older implementations.

---

# 2. Product definition and boundaries

We will build four things:

1. A shared table engine.
2. Three public-facing components.
3. A collection of reusable feature modules.
4. A collection of specialised, ready-to-use grid configurations.

### Component responsibilities

| Component     | Responsibility                     | Intended use                             |
| ------------- | ---------------------------------- | ---------------------------------------- |
| `DataTable`   | Records and operational management | CRUD, admin, reporting                   |
| `DataGrid`    | High-density data exploration      | Analytics, scorecards, monitoring        |
| `Spreadsheet` | Spreadsheet interactions           | Planning, bulk editing, financial models |

All three share:

- Column definitions and metadata.
- Data adapters.
- State contracts.
- Feature registration.
- Rendering primitives.
- Selection infrastructure.
- Keyboard infrastructure.
- Virtualisation.
- Persistence.
- Accessibility infrastructure.
- Export/import infrastructure where applicable.

### What does not belong in the engine?

The engine must never know about:

- Customers.
- Employees.
- Orders.
- Invoices.
- Products.
- Inventory.
- Sales.
- Organisation-specific permissions.
- Backend-specific API endpoints.

Those belong in the consuming application.

For example, an invoice grid can define its own invoice columns, status renderers and permitted actions. The engine only provides the generic capability to render, select, filter, edit and act on records.

This separation is mandatory.

---

## 3. Repository audit and redesign requirements

I inspected the actual repository source and package manifest rather than designing against an imaginary starter kit.

There are several important findings.

### Existing implementation

The current `data-table.tsx` already delegates substantial functionality to:

- `internal/data-table`
- `internal/spreadsheet`
- `internal/table-engine`
- `@repo/ui-kit-logic`

It also already includes a useful separation between the record-management component and the lower-level engine.

The current UI package also already has:

| Dependency       | Current version range |
| ---------------- | --------------------: |
| React            |                19.3.1 |
| TanStack Table   |                 9.3.8 |
| TanStack Virtual |                3.15.4 |
| dnd-kit core     |                 6.3.1 |
| dnd-kit sortable |                10.0.0 |
| Recharts         |                3.11.3 |
| Zod              |                 4.6.7 |
| date-fns         |                 4.4.0 |
| Base UI          |                1.10.0 |

These are the ranges published in the current `packages/ui/package.json`.

**This changes my earlier dependency recommendation.**

We should not introduce Papa Parse, ExcelJS, another chart library or another DnD library just because they appeared in the initial recommendations.

We should first determine which functionality can be implemented using the existing stack and which dependencies genuinely add value.

### Required architectural audit before implementation

Claude must inspect the complete repository, not just `data-table.tsx`.

It must inspect:

1. `packages/ui/src/components/internal/data-table/`
2. `packages/ui/src/components/internal/spreadsheet/`
3. `packages/ui/src/components/internal/table-engine/`
4. `packages/ui/src/components/data-table.tsx`
5. `packages/ui/src/components/spreadsheet.tsx`, if present.
6. `packages/ui/src/lib/table/`
7. `packages/ui-kit-logic/`
8. `packages/ui/src/styles/`
9. Existing component exports.
10. Existing tests and fixtures.
11. Existing documentation and examples.
12. Workspace dependency catalog and lockfile.

The audit must produce a feature inventory with four statuses:

- Implemented and production-ready.
- Implemented but incomplete.
- Implemented with architectural problems.
- Missing entirely.

Every existing capability must be accounted for before removal or replacement.

**No blind deletion. No duplicate implementations. No rewriting functionality simply because the new architecture has a different folder structure.**

### Current architectural gaps to address

The source already distinguishes single-cell editing from spreadsheet range selection and clipboard functionality. Its records component deliberately excludes spreadsheet-only operations such as cut, paste and fill.

That separation should become a formal public architectural boundary.

The new system must also address:

- Shared feature contracts.
- Consistent controlled/uncontrolled state.
- Feature dependency declarations.
- A unified data-source contract.
- Consistent server/client query semantics.
- A shared interaction and keyboard model.
- Explicit transaction and editing semantics.
- Persistent view configurations.
- Cross-platform dependency boundaries.
- Predictable public APIs.
- Plugin lifecycle and cleanup.

---

# 4. Target folder structure

This is the proposed target structure. It is deliberately more granular than the current implementation.

```text
packages/
│
├── ui/
│   │
│   └── src/
│       │
│       ├── components/
│       │   │
│       │   ├── data-table/
│       │   │   ├── index.ts
│       │   │   ├── data-table.tsx
│       │   │   ├── data-table-provider.tsx
│       │   │   ├── data-table-context.ts
│       │   │   ├── data-table-toolbar.tsx
│       │   │   ├── data-table-footer.tsx
│       │   │   ├── data-table-pagination.tsx
│       │   │   ├── data-table-empty-state.tsx
│       │   │   ├── data-table-loading.tsx
│       │   │   ├── data-table-error.tsx
│       │   │   └── presets/
│       │   │
│       │   ├── data-grid/
│       │   │   ├── index.ts
│       │   │   ├── data-grid.tsx
│       │   │   ├── data-grid-toolbar.tsx
│       │   │   ├── data-grid-header.tsx
│       │   │   ├── data-grid-row.tsx
│       │   │   ├── data-grid-cell.tsx
│       │   │   ├── data-grid-footer.tsx
│       │   │   ├── data-grid-pagination.tsx
│       │   │   └── presets/
│       │   │
│       │   ├── spreadsheet/
│       │   │   ├── index.ts
│       │   │   ├── spreadsheet.tsx
│       │   │   ├── spreadsheet-toolbar.tsx
│       │   │   ├── spreadsheet-formula-bar.tsx
│       │   │   ├── spreadsheet-status-bar.tsx
│       │   │   └── presets/
│       │   │
│       │   └── data-table-cells/
│       │       ├── index.ts
│       │       ├── progress-cell.tsx
│       │       ├── sparkline-cell.tsx
│       │       ├── bar-cell.tsx
│       │       ├── heatmap-cell.tsx
│       │       ├── trend-cell.tsx
│       │       ├── badge-cell.tsx
│       │       ├── currency-cell.tsx
│       │       ├── percentage-cell.tsx
│       │       ├── date-cell.tsx
│       │       ├── rating-cell.tsx
│       │       └── status-cell.tsx
│       │
│       ├── internal/
│       │   │
│       │   └── data-grid/
│       │       │
│       │       ├── core/
│       │       │   ├── create-grid.ts
│       │       │   ├── grid-instance.ts
│       │       │   ├── grid-options.ts
│       │       │   ├── grid-state.ts
│       │       │   ├── grid-events.ts
│       │       │   ├── grid-errors.ts
│       │       │   └── grid-lifecycle.ts
│       │       │
│       │       ├── engine/
│       │       │   ├── table-adapter.ts
│       │       │   ├── row-model.ts
│       │       │   ├── column-model.ts
│       │       │   ├── cell-model.ts
│       │       │   └── feature-registry.ts
│       │       │
│       │       ├── features/
│       │       │   ├── sorting/
│       │       │   ├── filtering/
│       │       │   ├── faceting/
│       │       │   ├── pagination/
│       │       │   ├── infinite-scroll/
│       │       │   ├── grouping/
│       │       │   ├── aggregation/
│       │       │   ├── pivoting/
│       │       │   ├── selection/
│       │       │   ├── column-management/
│       │       │   ├── row-management/
│       │       │   ├── editing/
│       │       │   ├── transactions/
│       │       │   ├── clipboard/
│       │       │   ├── exporting/
│       │       │   ├── importing/
│       │       │   ├── analytics/
│       │       │   ├── virtualization/
│       │       │   ├── preferences/
│       │       │   ├── accessibility/
│       │       │   └── keyboard/
│       │       │
│       │       ├── adapters/
│       │       │   ├── data-source/
│       │       │   ├── persistence/
│       │       │   ├── clipboard/
│       │       │   ├── export/
│       │       │   ├── import/
│       │       │   └── router/
│       │       │
│       │       ├── rendering/
│       │       │   ├── table-renderer.tsx
│       │       │   ├── row-renderer.tsx
│       │       │   ├── cell-renderer.tsx
│       │       │   ├── header-renderer.tsx
│       │       │   └── footer-renderer.tsx
│       │       │
│       │       ├── interactions/
│       │       │   ├── pointer-controller.ts
│       │       │   ├── keyboard-controller.ts
│       │       │   ├── selection-controller.ts
│       │       │   └── focus-controller.ts
│       │       │
│       │       └── utils/
│       │
│       └── lib/
│           ├── data-grid/
│           │   ├── types.ts
│           │   ├── schemas.ts
│           │   ├── defaults.ts
│           │   ├── constants.ts
│           │   └── utilities.ts
│           │
│           └── table/
│               ├── labels/
│               ├── formatting/
│               ├── storage/
│               └── export/
│
└── ui-kit-logic/
    └── src/
        └── data-grid/
            ├── types/
            ├── state/
            ├── query/
            ├── filters/
            ├── aggregation/
            ├── pivot/
            ├── transactions/
            ├── formulas/
            ├── validation/
            ├── serialization/
            └── utilities/
```

### Architectural boundaries

| Package/location              | Owns                                      |
| ----------------------------- | ----------------------------------------- |
| `ui-kit-logic`                | Framework-independent logic and contracts |
| `components/data-table`       | Record-management experience              |
| `components/data-grid`        | Analytics and high-density presentation   |
| `components/spreadsheet`      | Spreadsheet interaction experience        |
| `components/data-table-cells` | Reusable visual cell renderers            |
| `internal/data-grid/core`     | Lifecycle, registry and core engine       |
| `internal/data-grid/features` | Independent capabilities                  |
| `internal/data-grid/adapters` | External integrations                     |

The engine should not import public components. Feature modules should not depend on individual presets.

The public components compose features; they do not own the business logic of those features.

### Important refinement: don't overengineer the registry

Not every capability needs a custom plugin system.

Use TanStack Table's own feature registration wherever it already provides the required behaviour. Build custom feature modules for functionality that TanStack Table doesn't provide.

For example:

- Sorting: native TanStack feature.
- Grouping: native TanStack feature.
- Row selection: native TanStack feature.
- Formula evaluation: custom module.
- Spreadsheet clipboard: custom module.
- Transaction history: custom module.
- Advanced filter builder: custom module.

This avoids creating a second table engine on top of TanStack Table.

---

# 5. Feature specifications

The following is the complete functional scope.

## 5.1 Core engine

| ID       | Requirement                      | Priority |
| -------- | -------------------------------- | -------- |
| CORE-001 | Generic row and column typing    | P0       |
| CORE-002 | Stable row identity              | P0       |
| CORE-003 | Stable column identity           | P0       |
| CORE-004 | Feature registration             | P0       |
| CORE-005 | Feature dependency validation    | P0       |
| CORE-006 | Controlled state                 | P0       |
| CORE-007 | Uncontrolled state               | P0       |
| CORE-008 | State change callbacks           | P0       |
| CORE-009 | Initial state configuration      | P0       |
| CORE-010 | Lifecycle management             | P0       |
| CORE-011 | Feature enable/disable           | P0       |
| CORE-012 | Shared event contracts           | P0       |
| CORE-013 | Runtime configuration validation | P1       |
| CORE-014 | Feature capability introspection | P1       |
| CORE-015 | SSR-safe initial rendering       | P0       |

The engine must be deterministic.

Given the same data, configuration and state, it must produce the same logical result.

It must not depend on implicit global state, browser-only globals or hidden mutable singletons.

## 5.2 Data source and query system

Support:

- Static local arrays.
- Controlled data.
- Remote API data.
- Server pagination.
- Cursor pagination.
- Infinite scrolling.
- Lazy loading.
- Server sorting.
- Server filtering.
- Server faceting.
- Server grouping.
- Server aggregation.
- Refreshing.
- Cancellation.
- Retry.
- Prefetching.
- Optimistic updates.
- Rollback.
- Stale data indicators.
- Background refresh.
- Total record counts.
- Unknown record counts.
- Empty result handling.

### Unified query contract

The logic package should define a framework-independent query model.

```ts
interface GridQuery {
  readonly sorting: readonly GridSort[];
  readonly filters: readonly GridFilterGroup[];
  readonly pagination: GridPagination;
  readonly grouping: readonly string[];
  readonly search: string;
}
```

This is illustrative, not final source code. Claude must define the actual types and schemas in the repository.

Important requirements:

- The query model must be serialisable.
- Filter operators must be typed.
- Sort direction must be explicit.
- Null ordering must be explicit.
- Dates must have well-defined timezone semantics.
- Query changes must be predictable.
- Invalid query state must be rejected or normalised through a documented process.

Do not couple the grid query model to TanStack Query's internal cache structures.

## 5.3 Filtering

| ID      | Capability                     |
| ------- | ------------------------------ |
| FIL-001 | Global search                  |
| FIL-002 | Column search                  |
| FIL-003 | Text operators                 |
| FIL-004 | Numeric operators              |
| FIL-005 | Date operators                 |
| FIL-006 | Date ranges                    |
| FIL-007 | Multi-select filters           |
| FIL-008 | Boolean filters                |
| FIL-009 | Empty/non-empty filters        |
| FIL-010 | Faceted filtering              |
| FIL-011 | Filter counts                  |
| FIL-012 | AND/OR conditions              |
| FIL-013 | Nested filter groups           |
| FIL-014 | Quick filters                  |
| FIL-015 | Filter chips                   |
| FIL-016 | Saved filters                  |
| FIL-017 | URL synchronisation            |
| FIL-018 | Clear individual filters       |
| FIL-019 | Clear all filters              |
| FIL-020 | Filter presets                 |
| FIL-021 | Server-side filter translation |
| FIL-022 | Filter validation              |

### Filter expression model

Support expressions such as:

```text
(
  status = "ACTIVE"
  AND revenue > 10000
)
OR
(
  region = "APAC"
  AND createdAt >= 2026-01-01
)
```

Nested conditions must have a bounded depth to prevent pathological query complexity.

Do not directly convert arbitrary user-supplied filter expressions into SQL.

The backend must validate, authorise and translate the query using its own trusted query implementation.

## 5.4 Sorting and column management

Include:

- Single-column sorting.
- Multi-column sorting.
- Sort priority indicators.
- Custom sort comparators.
- Stable sorting.
- Null ordering.
- Sort cycles.
- Column visibility.
- Column ordering.
- Column resizing.
- Column auto-sizing.
- Column pinning.
- Column freezing.
- Column grouping.
- Nested headers.
- Collapsible groups.
- Column templates.
- Computed columns.
- Dynamic columns.
- Column metadata.
- Column permissions.
- Column layout presets.
- Reset layout.
- Per-user preferences.

Column permissions in the UI are presentation controls, not security boundaries. Backend authorisation remains authoritative.

## 5.5 Grouping and aggregation

Implement:

- Single-level grouping.
- Multi-level grouping.
- Expand/collapse.
- Group-level sorting.
- Group-level filtering.
- Group counts.
- Sum.
- Average.
- Minimum.
- Maximum.
- Count.
- Distinct count.
- Median.
- Percentage of total.
- Running totals.
- Weighted average.
- Custom aggregators.
- Subtotals.
- Grand totals.
- Aggregation formatting.
- Server aggregation.

Aggregations must have explicit handling for:

- Empty groups.
- Null values.
- Decimal precision.
- Currency precision.
- Invalid numeric values.
- Large numeric values.
- Division by zero.

Never use floating-point arithmetic blindly for financial calculations.

Use an appropriate decimal representation where precision is required.

## 5.6 Pivot tables

`Major capability`

Pivoting should be a dedicated module, not just another grouping configuration.

Required functionality:

- Row dimensions.
- Column dimensions.
- Value dimensions.
- Multiple value aggregations.
- Dynamic pivot columns.
- Multiple aggregations per dimension.
- Row totals.
- Column totals.
- Grand totals.
- Expand/collapse.
- Sorting.
- Filtering.
- Formatting.
- Export.
- Server-side pivot support.
- Empty bucket handling.
- Pivot configuration persistence.

Pivot configuration must be serialisable and versioned.

A pivot should never silently discard values because a dynamically generated column exceeds a rendering limit.

## 5.7 Spreadsheet functionality

This is a separate major subsystem.

### Selection

- Single-cell selection.
- Rectangular range selection.
- Multi-range selection.
- Drag selection.
- Shift-click extension.
- Row selection.
- Column selection.
- Select all.
- Selection anchor.
- Selection focus.
- Selection navigation.
- Selection across virtualised rows.

### Clipboard

- Copy.
- Cut.
- Paste.
- TSV.
- CSV.
- Multi-cell paste.
- Paste from Excel.
- Paste from Google Sheets.
- Paste validation.
- Paste preview.
- Clipboard permissions.
- Clipboard fallback.
- Copy visible selection.
- Copy with formatting where supported.

### Editing

- Single-cell editing.
- Multi-cell editing.
- Inline row editing.
- Bulk editing.
- Draft values.
- Commit.
- Cancel.
- Validation.
- Async validation.
- Optimistic editing.
- Conflict handling.
- Save indicators.
- Failed save recovery.

### Fill operations

- Fill down.
- Fill up.
- Fill left.
- Fill right.
- Fill handle.
- Sequential number generation.
- Date sequence generation.
- Pattern-based filling.

### Formatting

- Number.
- Currency.
- Percentage.
- Date.
- Time.
- Date/time.
- Text.
- Boolean.
- Custom formats.
- Decimal places.
- Negative number formatting.
- Conditional formatting.

### Formula engine

This requires its own independent design.

Initial formula support:

- Arithmetic.
- Parentheses.
- Cell references.
- Range references.
- SUM.
- AVERAGE.
- MIN.
- MAX.
- COUNT.
- IF.
- AND.
- OR.
- ROUND.
- ABS.
- CONCAT.

Advanced support:

- Dependency graph.
- Formula recalculation.
- Circular-reference detection.
- Error values.
- Formula caching.
- Named ranges.
- Relative references.
- Absolute references.
- Formula copy/fill semantics.

Do not attempt to implement all Excel formulas in the first release.

The formula engine must be isolated so additional functions can be added without changing the spreadsheet component.

### History and transactions

- Undo.
- Redo.
- Grouped transactions.
- Transaction history.
- Multi-cell atomic updates.
- Rollback.
- Undo after server rejection.
- Conflict detection.
- History limits.
- History serialisation where appropriate.

A critical rule: undoing a local visual change must not falsely imply that a server-side mutation was reversed.

Server-side operations need explicit compensation or a supported rollback mechanism.

## 5.8 Row management and workflow capabilities

Implement:

- Row selection.
- Multi-row selection.
- Cross-page selection.
- Select all matching records.
- Row pinning.
- Row reordering.
- Tree rows.
- Nested rows.
- Expandable rows.
- Detail panels.
- Side sheets.
- Row actions.
- Conditional actions.
- Context menus.
- Draft rows.
- Row creation.
- Row duplication.
- Row deletion.
- Soft deletion.
- Restoration.
- Bulk actions.
- Row status indicators.
- Audit history.
- Record comparison.
- Review queues.
- Approval workflows.
- Optimistic mutations.
- Mutation rollback.

### Bulk selection semantics

This deserves special attention.

There are two different concepts:

1. Select the records currently loaded in the browser.
2. Select every record matching the current server-side query.

These must never be represented by the same ambiguous boolean.

The state model must distinguish:

- Explicitly selected IDs.
- Explicitly excluded IDs.
- All matching query selection.
- Selection snapshot/query identity.
- Selection invalidation when filters change.

For example, selecting 20 loaded records must not accidentally trigger an operation on 20,000 matching backend records.

## 5.9 Analytics and specialised cell rendering

Build a renderer registry with typed configuration.

| Renderer   | Capabilities                     |
| ---------- | -------------------------------- |
| Text       | Truncation, highlighting, copy   |
| Number     | Precision, separators            |
| Currency   | Currency and locale              |
| Percentage | Precision and suffix             |
| Progress   | Minimum, maximum, target         |
| Sparkline  | Trend and time series            |
| Bar chart  | In-cell comparison               |
| Heatmap    | Threshold and intensity          |
| Trend      | Up/down/neutral                  |
| Status     | Configurable status variants     |
| Badge      | Labels and visual states         |
| Rating     | Numeric or star rating           |
| Date       | Relative and absolute formatting |
| Avatar     | Image and fallback               |
| Link       | Safe navigation                  |
| Action     | Contextual interaction           |

### Conditional formatting

Support:

- Value thresholds.
- Numeric ranges.
- Text matching.
- Date ranges.
- Percentage thresholds.
- Formula-based conditions.
- Row-level conditions.
- Cell-level conditions.
- Priority ordering.
- Conflicting rule resolution.

Rendering rules must not mutate source records.

### KPI calculations

Include:

- Current value.
- Previous-period value.
- Absolute change.
- Percentage change.
- Target.
- Target achievement.
- Forecast.
- Variance.
- Trend direction.
- Trend history.

The grid should render these values, not become responsible for calculating business KPIs.

Business calculations belong to the data provider or application domain.

## 5.10 Import and export

### Export

- CSV.
- XLSX.
- JSON.
- PDF.
- Clipboard.
- Current page.
- Selected rows.
- All matching rows.
- Visible columns.
- All permitted columns.
- Grouped exports.
- Pivot exports.
- Formula exports.
- Formatted values.
- Raw values.
- Custom export mappings.

### Import

- CSV.
- XLSX.
- JSON.
- Preview.
- Column mapping.
- Type inference.
- Validation.
- Duplicate detection.
- Row-level errors.
- Error downloads.
- Import progress.
- Cancel.
- Retry.
- Partial import.
- Atomic import where supported.

**Security requirements:**

- Prevent spreadsheet formula injection in CSV/XLSX exports.
- Never trust imported MIME types or file extensions.
- Enforce file size and row-count limits.
- Validate imported content.
- Avoid unsafe formula evaluation.
- Escape untrusted values.
- Avoid loading enormous files entirely into memory.
- Clearly distinguish imported formulas from literal text.

## 5.11 Virtualisation and performance

TanStack Virtual provides headless vertical and horizontal virtualisation, allowing us to retain control over rendering and layout.

Required capabilities:

- Row virtualisation.
- Column virtualisation.
- Two-dimensional virtualisation.
- Dynamic row heights.
- Overscan.
- Sticky headers.
- Sticky footers.
- Sticky columns.
- Pinned rows.
- Infinite loading.
- Scroll restoration.
- Focus restoration.
- Selection across virtual boundaries.
- Variable-size content.
- Virtualised grouped rows.

### Performance targets

These are proposed engineering budgets to validate on a documented reference machine, not claims about existing performance.

| Scenario                 | Target                                                           |
| ------------------------ | ---------------------------------------------------------------- |
| Initial interactive grid | Under 100 ms for local data, excluding network and first-load JS |
| Common state update      | Under 16 ms at the 95th percentile                               |
| Scroll rendering         | Maintain approximately 60 FPS on the reference desktop           |
| Selection update         | No full-dataset rerender                                         |
| Filter input             | Debounced and cancellable                                        |
| 100,000-row dataset      | Virtualised, no full DOM rendering                               |
| 100+ columns             | Horizontal virtualisation available                              |
| 1,000,000 remote records | Cursor-based/server-side operation                               |
| Memory                   | No unbounded edit history, caches or subscriptions               |

Test at:

- 1,000 records.
- 10,000 records.
- 100,000 records.
- 1,000,000 remote records.
- 100 columns.
- 500 columns.

The million-record scenario is a server-backed test, not a requirement to store a million objects in the browser.

## 5.12 Accessibility and internationalisation

Accessibility is a first-class feature, not a final polishing task.

Requirements:

- Semantic table markup where appropriate.
- ARIA grid semantics for interactive spreadsheet experiences.
- Correct row/column indices.
- Accessible sort announcements.
- Accessible selection announcements.
- Keyboard navigation.
- Screen-reader descriptions.
- Focus management.
- Focus restoration.
- High contrast support.
- Reduced motion.
- Visible focus indicators.
- RTL.
- Locale-aware number formatting.
- Locale-aware dates.
- Timezone-aware date display.
- Translatable labels.
- Localised error messages.

Target WCAG 2.2 AA.

Also test with actual screen readers. Automated accessibility scans alone are insufficient.

---

# 6. Public API design

The public API must be composable without becoming excessively complicated.

I recommend a feature-oriented configuration.

### DataTable example

```tsx
<DataTable
  data={users}
  columns={columns}
  features={{
    sorting: true,
    filtering: true,
    pagination: true,
    selection: true,
    columnManagement: true,
    editing: true,
    exporting: true,
    virtualization: true,
  }}
/>
```

### DataGrid example

```tsx
<DataGrid
  data={sales}
  columns={columns}
  features={{
    grouping: true,
    aggregation: true,
    pivoting: true,
    filtering: true,
    faceting: true,
    virtualization: true,
    analytics: true,
  }}
/>
```

### Spreadsheet example

```tsx
<Spreadsheet
  data={budget}
  columns={columns}
  features={{
    rangeSelection: true,
    clipboard: true,
    editing: true,
    history: true,
    fillHandle: true,
    formatting: true,
    formulas: true,
    validation: true,
  }}
/>
```

These examples describe the intended API, not the final TypeScript signatures.

### Configuration design rules

1. Features are explicitly registered or enabled.
2. Missing feature dependencies must produce useful development-time errors.
3. Disabled features must not register unnecessary event handlers.
4. Features must expose typed configuration.
5. Feature-specific state must remain independent.
6. Controlled state must be supported.
7. Uncontrolled state must be supported.
8. Callbacks must expose meaningful typed events.
9. Public components must not expose private engine internals.
10. Feature configurations must not become an untyped bag of options.

### Avoid boolean-prop explosion

Don't create APIs like:

<!-- prettier-ignore -->
```tsx
<DataTable
  enableSorting
  enableFiltering
  enableGrouping
  enablePivoting
  enableSpreadsheet
  enableFormulas
  enableEverything
/>
```

Prefer grouped configuration objects, sensible presets and feature composition.

The goal is to make it obvious what a grid supports without requiring developers to understand the internal engine.

---

# 7. Dependencies and integration policy

The current repository already has a strong dependency foundation.

`Reuse existing dependencies first`

| Technology                 | Decision | Reason                     |
| -------------------------- | -------- | -------------------------- |
| TanStack Table v9          | Retain   | Primary table engine       |
| TanStack Virtual           | Retain   | Virtualisation             |
| dnd-kit                    | Retain   | Drag-and-drop              |
| Recharts                   | Retain   | Analytics rendering        |
| Zod v4                     | Retain   | Runtime schemas            |
| date-fns v4                | Retain   | Date operations            |
| Base UI                    | Retain   | Accessible primitives      |
| React 19                   | Retain   | Existing UI framework      |
| Papa Parse                 | Evaluate | CSV parsing                |
| ExcelJS                    | Evaluate | XLSX processing            |
| Decimal arithmetic library | Evaluate | Financial calculations     |
| Formula parser/evaluator   | Evaluate | Spreadsheet formula engine |

### Dependency acceptance criteria

Before adding any package, Claude must document:

- What exact capability is missing?
- Can the existing dependencies solve it?
- Is the package actively maintained?
- Is it compatible with React 19?
- Is it compatible with the current Node/runtime targets?
- Does it introduce browser-only dependencies?
- Does it support the required TypeScript strictness?
- What is the bundle-size impact?
- What is the licensing model?
- What happens if the dependency becomes unmaintained?

Don't install a dependency merely because another library uses it.

### Expo and React Native boundary

Your repository includes an Expo application, so this is important.

The web DataTable, DataGrid and Spreadsheet must not make the shared UI package impossible to consume from React Native.

I'd use the following boundaries:

- `ui-kit-logic`: framework-independent.
- Grid domain types and query models: framework-independent.
- Browser grid rendering: web-only.
- Clipboard browser adapter: web-only.
- DOM virtualisation: web-only.
- Native rendering: separate native adapter and presentation components.

Do not force the spreadsheet DOM implementation into React Native.

The native side should be able to reuse compatible logic, schemas, formatting and query contracts without importing browser-only modules.

---

# 8. The 30 ReUI Advanced blocks: implementation coverage

I want to explicitly account for every block rather than claim broad feature parity without checking the actual catalogue.

The following is the proposed implementation mapping.

| ReUI Advanced block      | Our implementation                   |
| ------------------------ | ------------------------------------ |
| Ad Campaign Performance  | Analytics grid, KPI cells            |
| Regional Store P&L       | Financial grid, aggregation          |
| Campaign Target Review   | Target and variance analysis         |
| SLO Reliability Index    | Reliability scorecard                |
| Wholesale Onboarding     | Review workflow grid                 |
| Stock Mix                | Inventory and distribution analytics |
| Fourplex Pro Forma       | Financial planning grid              |
| Product KPI Grid         | KPI and trend renderers              |
| Service Visit Planner    | Scheduling grid                      |
| Technician Capacity      | Resource allocation                  |
| Factory Scorecard        | Operational scorecard                |
| Freight & Cargo Services | Logistics grid                       |
| HR Scorecard             | HR performance grid                  |
| Strategy Scorecard       | Strategic KPI grid                   |
| Retail P&L Outlook       | Financial forecasting                |
| Store KPI Board          | Store performance analytics          |
| Support Scorecard        | SLA and support metrics              |
| Supplier Quality Board   | Supplier scorecard                   |
| Category Forecast        | Forecasting grid                     |
| Scale-up Index           | Growth analytics                     |
| Sales to Target          | Sales performance                    |
| Job Schedule             | Scheduling and planning              |
| Prospect Database        | CRM-style records grid               |
| Category Margin          | Margin analysis                      |
| Brand Scorecard          | Brand analytics                      |
| Project Budget           | Project financial management         |
| Invoice Manager          | Invoice management                   |
| Family Budget            | Budget planning                      |
| Inventory Manager        | Inventory management                 |
| Vendor SLA Scorecard     | Vendor performance                   |

The original catalogue is available at [ReUI Advanced Data Grid](https://reui.io/blocks/data-grid/advanced).

## 8.1 How the presets should work

Do not create 30 separate table components.

Create reusable configurations and domain-neutral renderers.

For example:

### Financial grid preset

<!-- prettier-ignore -->
*Illustrative data, not actual repository data.*

| Metric   | Actual | Budget | Variance |
| -------- | -----: | -----: | -------: |
| Revenue  |   120k |   110k |     +10k |
| Expenses |    80k |    85k |      -5k |
| Profit   |    40k |    25k |     +15k |

Example KPI summaries:

- Revenue: RM120k.
- Margin: 18.5%.

The financial preset would provide:

- Currency-aware cells.
- Financial number formatting.
- Variance calculations.
- Subtotals.
- Grand totals.
- Conditional formatting.
- Budget versus actual presentation.
- Export configuration.

It should not contain assumptions about a particular organisation's accounting rules.

The consuming application supplies those rules.

## 8.2 Additional presets beyond ReUI

I'd add these as well:

| Preset                  | Primary capabilities                    |
| ----------------------- | --------------------------------------- |
| Customer management     | CRM, segmentation, bulk operations      |
| Order management        | Order status, tracking, fulfilment      |
| Product catalogue       | Product attributes, variants, pricing   |
| Revenue analytics       | Period comparisons and forecasts        |
| Project management      | Budgets, workload, status               |
| Resource planning       | Capacity and allocation                 |
| Audit log               | Chronological records and filtering     |
| Approval queue          | Review, approve, reject                 |
| Risk register           | Risk scoring and conditional formatting |
| Compliance tracker      | Evidence, status and deadlines          |
| Agent monitoring        | Task state, duration, activity          |
| Subscription management | Plans, renewals, billing metrics        |

These are not separate engines. They are reference implementations that prove the underlying capabilities work together.

---

**Specification, part 2 of 2 (sections 9–18), verbatim**

# 9. State management and persistence

This is a critical area because a grid with 30 independently configurable features can become difficult to manage.

I recommend dividing state into five categories.

| State category    | Examples                              |
| ----------------- | ------------------------------------- |
| Data state        | Records, loading, errors              |
| Query state       | Sorting, filters, pagination          |
| View state        | Column widths, visibility, density    |
| Interaction state | Selection, focus, editing             |
| Transaction state | Drafts, undo, redo, pending mutations |

### State ownership

The application should own:

- Actual records.
- Business permissions.
- Business-specific validation.
- API mutations.
- Business workflows.

The grid should own or accept controlled versions of:

- Sorting.
- Filtering.
- Grouping.
- Pagination.
- Column configuration.
- Selection.
- Focus.
- Editing sessions.
- View preferences.

### Persistence

Support multiple persistence adapters:

1. In-memory.
2. Browser local storage.
3. Browser session storage.
4. Application-provided persistence.
5. Remote user preferences.

Do not hardcode local storage into the engine.

### Versioned preferences

Persisted configuration must include:

- Schema version.
- Grid identifier.
- User/view identifier where applicable.
- Column order.
- Column widths.
- Column visibility.
- Pinning.
- Density.
- Saved filters.
- Grouping.
- Sorting.
- Pivot configuration.

When the schema changes, migrate or safely discard incompatible preferences.

Never crash a grid because a previously saved column no longer exists.

---

# 10. Security and data integrity

Even though this is a UI package, the system handles user data and potentially sensitive business information.

These rules are mandatory.

### Security

- Never treat hidden columns as authorised data protection.
- Never assume client-side permissions are authoritative.
- Never execute imported formulas as arbitrary JavaScript.
- Never interpolate filter values into SQL.
- Never render untrusted HTML.
- Never trust file extensions.
- Validate imported files.
- Prevent CSV formula injection.
- Prevent prototype pollution through untrusted configuration.
- Restrict resource-intensive operations.
- Bound nested filter complexity.
- Bound formula evaluation depth.
- Clean up event listeners.
- Cancel obsolete requests.
- Avoid leaking records through exports.

### Data integrity

- Stable IDs are mandatory.
- Mutations must be deterministic.
- Multi-cell edits must be atomic at the grid transaction level.
- Server rejection must not silently discard user changes.
- Undo/redo must preserve data consistency.
- Decimal precision must be handled deliberately.
- Timezone conversions must be explicit.
- Concurrent updates must have a conflict strategy.

### Multi-tenancy awareness

Your backend architecture may be multi-tenant, but the grid must remain tenant-agnostic.

It must accept already-authorised data and query adapters from the application.

It must never infer or construct organisation IDs, tenant filters or permissions itself.

The API remains the enforcement boundary.

---

# 11. Testing strategy

I would make testing one of the most heavily enforced parts of this project.

A feature is not complete merely because its happy path works.

## 11.1 Unit testing

Every framework-independent module must have unit tests.

| Module         | Test coverage                    |
| -------------- | -------------------------------- |
| Query model    | Serialisation, parsing, defaults |
| Filter engine  | Operators, nested groups         |
| Sorting        | Stable ordering, nulls           |
| Aggregation    | Precision, empty groups          |
| Pivoting       | Dimensions, totals               |
| Selection      | Range calculations               |
| Transactions   | Commit, rollback                 |
| History        | Undo, redo                       |
| Formula engine | Parsing, evaluation              |
| Validation     | Valid and invalid inputs         |
| Import         | Type conversion and errors       |
| Export         | Correct values and escaping      |
| Persistence    | Migration and invalid data       |

## 11.2 Component testing

Use the existing Vitest and Testing Library infrastructure.

Test:

- Initial rendering.
- Loading.
- Refreshing.
- Empty state.
- Error state.
- Filtering.
- Sorting.
- Pagination.
- Column controls.
- Grouping.
- Selection.
- Inline editing.
- Bulk actions.
- Detail panels.
- Export dialogs.
- Import dialogs.
- Responsive behaviour.
- Density changes.
- Keyboard interactions.

## 11.3 Interaction testing

Spreadsheet interactions require their own test suite.

Test the following sequences:

1. Click a cell.
2. Extend a selection with Shift.
3. Drag across a range.
4. Copy the selection.
5. Paste into another range.
6. Edit multiple cells.
7. Commit changes.
8. Undo.
9. Redo.
10. Trigger validation failure.
11. Recover from failure.
12. Navigate across virtualised rows.
13. Navigate across pinned columns.
14. Paste invalid data.
15. Cancel an editing session.

Also test macOS keyboard shortcuts separately from Windows/Linux shortcuts.

## 11.4 Property-based testing

I'd introduce property-based tests for particularly complex pure logic.

Examples:

- Sorting should be deterministic.
- A valid selection range should always contain its anchor and focus.
- Undo followed by redo should restore the original state.
- Serialisation followed by deserialisation should preserve valid query state.
- Aggregation should handle arbitrary input ordering.
- Pivoting should not silently lose source records.
- Filter simplification should preserve logical equivalence.

For transaction history, test long sequences of edits rather than just one undo/redo.

## 11.5 Integration testing

Test combinations, not only isolated features.

Examples:

- Filtering + sorting + server pagination.
- Grouping + aggregation + virtualisation.
- Selection + bulk actions + server rejection.
- Column pinning + resizing + horizontal scrolling.
- Editing + validation + history.
- Pivoting + export.
- URL state + saved preferences.
- Tree rows + selection + keyboard navigation.

Feature interactions are where many grid bugs occur.

## 11.6 Accessibility testing

Include:

- Automated axe-core tests.
- Keyboard-only tests.
- Focus order tests.
- Focus restoration tests.
- Screen-reader announcement tests.
- High-contrast checks.
- Reduced-motion checks.
- RTL checks.

## 11.7 Visual regression testing

Create reference screenshots for:

- Light theme.
- Dark theme.
- Compact density.
- Default density.
- Spacious density.
- Grouped tables.
- Analytics grids.
- Spreadsheet selection.
- Editing states.
- Empty/loading/error states.
- Mobile layouts.
- Pinned columns.
- Sticky headers.

Do not accept visual changes simply because the component still renders.

---

# 12. Phased implementation plan

I would divide the work into 14 phases.

The order matters. For example, implementing pivot tables before establishing a reliable query and aggregation model creates unnecessary rework.

1. **Phase 0 — Repository discovery and architectural audit**
   - Inspect all existing grid-related modules.
   - Inventory existing functionality.
   - Inspect dependency versions and package exports.
   - Map existing tests.
   - Identify duplicated state and rendering logic.
   - Identify browser/native boundaries.
   - Produce current-versus-target architecture diagrams.
   - Produce a migration and removal plan.

   Deliverables:
   - `DATA-GRID-AUDIT.md`
   - `DATA-GRID-ARCHITECTURE.md`
   - `DATA-GRID-MIGRATION-PLAN.md`
   - Feature inventory.
   - Dependency decision record.

   **Exit criterion:** Every existing capability has an explicit disposition.

2. **Phase 1 — Core engine and public contracts**
   - Establish shared types.
   - Establish feature registration.
   - Implement lifecycle management.
   - Implement controlled/uncontrolled state.
   - Define events and callbacks.
   - Establish data-source contracts.
   - Establish column and row metadata.
   - Implement feature dependency validation.

   Deliverables:
   - Core engine.
   - Public TypeScript contracts.
   - Feature registry.
   - Unit tests.

   **Exit criterion:** A minimal grid can be instantiated without any optional features.

3. **Phase 2 — Basic grid capabilities**
   - Sorting.
   - Filtering.
   - Pagination.
   - Column visibility.
   - Column ordering.
   - Column resizing.
   - Row selection.
   - Row actions.
   - Loading and error states.

   Deliverables:
   - Initial `DataTable`.
   - Initial `DataGrid`.

   **Exit criterion:** Existing essential record-management use cases work through the redesigned components.

4. **Phase 3 — Advanced filtering and query infrastructure**
   - Nested filter builder.
   - AND/OR groups.
   - Faceting.
   - Saved filters.
   - URL state adapter.
   - Server-side query adapter.
   - Query serialisation.
   - Filter validation.

   **Exit criterion:** Equivalent client/server query behaviour for supported operators.

5. **Phase 4 — Advanced column and row management**
   - Column grouping.
   - Pinning.
   - Freezing.
   - Auto-sizing.
   - Tree rows.
   - Expandable rows.
   - Detail panels.
   - Row pinning.
   - Row reordering.
   - Bulk operations.

   **Exit criterion:** Column and row operations work independently and in combination.

6. **Phase 5 — Grouping, aggregation and pivoting**
   - Multi-level grouping.
   - Aggregation engine.
   - Subtotals.
   - Grand totals.
   - Pivot configuration.
   - Dynamic pivot columns.
   - Server-side aggregation contracts.

   **Exit criterion:** Grouping and pivot calculations are deterministic and verified against reference datasets.

7. **Phase 6 — Spreadsheet selection and interaction**
   - Range selection.
   - Multi-cell selection.
   - Pointer interactions.
   - Keyboard navigation.
   - Focus management.
   - Clipboard.
   - TSV and CSV handling.
   - Virtualised selection.

   **Exit criterion:** Users can perform standard spreadsheet selection and clipboard operations reliably.

8. **Phase 7 — Spreadsheet editing and transactions**
   - Cell editing.
   - Bulk editing.
   - Validation.
   - Fill handle.
   - Formatting.
   - Undo/redo.
   - Transaction management.
   - Optimistic updates.
   - Conflict handling.

   **Exit criterion:** Editing remains consistent after validation failures, server rejection and undo/redo.

9. **Phase 8 — Formula engine**
   - Formula parser.
   - Formula AST.
   - Cell references.
   - Dependency graph.
   - Recalculation.
   - Circular-reference detection.
   - Built-in functions.
   - Error handling.
   - Formula fill semantics.

   **Exit criterion:** Supported formulas pass parsing, evaluation and dependency tests.

10. **Phase 9 — Analytics and visual rendering**
    - Sparkline.
    - Progress.
    - Bar.
    - Heatmap.
    - Trend.
    - KPI cells.
    - Conditional formatting.
    - Financial formatting.
    - Custom renderers.

    **Exit criterion:** All renderers work with generic typed data and do not introduce business-specific dependencies.

11. **Phase 10 — Import/export**
    - CSV export/import.
    - XLSX export/import.
    - JSON export/import.
    - PDF export.
    - Column mapping.
    - Validation preview.
    - Large-file handling.
    - Formula-injection protection.

    **Exit criterion:** Round-trip and security tests pass.

12. **Phase 11 — Specialised presets**
    - All 30 ReUI-inspired configurations.
    - Additional operational configurations.
    - Reference datasets.
    - Example integrations.
    - Documentation and screenshots.

    **Exit criterion:** All 30 reference scenarios can be reproduced using the shared ecosystem without bespoke engine modifications.

13. **Phase 12 — Cross-platform and accessibility**
    - Native import boundary.
    - Web/native dependency isolation.
    - Keyboard accessibility.
    - Screen-reader support.
    - RTL.
    - Internationalisation.
    - Reduced motion.
    - Mobile presentation.

    **Exit criterion:** No browser-only dependency leaks into shared/native entry points.

14. **Phase 13 — Production hardening and migration**
    - Full integration suite.
    - Performance benchmarking.
    - Memory profiling.
    - Bundle-size analysis.
    - Security review.
    - API documentation.
    - Migration documentation.
    - Existing consumer migration.
    - Removal of obsolete implementations.

    **Exit criterion:** All production gates pass and no legacy consumer is left on an undocumented implementation.

### Important execution rule

Claude must not interpret these phases as permission to implement everything in one enormous change.

Within every phase, it must work through:

```text
Phase
  └── Subphase
       └── Task
            └── Subtask
                 └── Verification
                      └── Documentation update
```

Every completed task must update:

- Implementation plan.
- Progress report.
- Test results.
- Outstanding issues.
- Architecture decisions, if changed.

If a task reveals an architectural problem, stop and resolve the root cause before continuing.

---

# 13. Definition of done and quality gates

These are non-negotiable.

## 13.1 TypeScript and code quality

- Strict TypeScript.
- No `any`.
- No `unknown`.
- No `never` as a type escape hatch.
- No unnecessary type assertions.
- No `as const`.
- No `z.any()`, `z.unknown()` or `z.never()`.
- No `eslint-disable` or equivalent suppression to bypass quality rules.
- No unused imports.
- No unused variables.
- Explicit return types where required by repository conventions.
- No duplicate state.
- No hidden global mutable state.
- No unnecessary abstractions.
- No circular dependencies.

Follow the repository's existing Oxlint/Oxfmt and quality-gate conventions.

## 13.2 Architecture

- DDD-inspired module boundaries where meaningful.
- Separation of concerns.
- SOLID principles.
- Appropriate design patterns.
- Dependency inversion.
- Framework-independent business logic.
- Clear adapter boundaries.
- No application-specific logic in reusable components.
- No direct backend dependencies in the UI engine.

Do not introduce DDD aggregates, repositories and factories unnecessarily into simple UI rendering modules. Use architectural patterns where they solve an actual problem.

## 13.3 Testing thresholds

**Minimum coverage target: 95%+**

- Statements.
- Branches.
- Functions.
- Lines.

**Stretch target: 100%**

For critical pure logic, query processing, transactions, formulas and validation.

Coverage must not be inflated by:

- Excluding difficult code.
- Adding meaningless tests.
- Testing only implementation details.
- Mocking away the actual behaviour.
- Weakening coverage thresholds.

## 13.4 Mandatory repository checks

The repository's current root scripts include:

```bash
pnpm format:check
pnpm lint
pnpm strict
pnpm typecheck
pnpm test
pnpm coverage
pnpm build
pnpm test:ssr
pnpm skills
pnpm ci:local
```

The root `ci:local` script already combines multiple quality checks and build/SSR verification.

Claude must use the actual current root scripts rather than invent replacement commands.

**A task is not complete because its individual package tests pass.**

The entire repository must pass its required gates.

## 13.5 Performance and memory

Require:

- No unbounded subscriptions.
- No unbounded undo history.
- No stale event listeners.
- No unnecessary full-grid rerenders.
- No repeated expensive aggregation during unrelated state changes.
- No unbounded clipboard payloads.
- No huge synchronous import operations on the main thread.
- No duplicate cached datasets.
- Correct cleanup of virtualisers and observers.
- Cancellation of obsolete asynchronous operations.

Memory behaviour must be benchmarked under repeated mount/unmount and long editing sessions.

---

# 14. Documentation deliverables

Claude must create and maintain documentation alongside implementation.

I would require this structure:

```text
packages/ui/
│
└── docs/
    │
    └── data-grid/
        │
        ├── README.md
        ├── ARCHITECTURE.md
        ├── FEATURE-REGISTRY.md
        ├── FEATURE-COMPATIBILITY.md
        ├── DATA-SOURCES.md
        ├── STATE-MANAGEMENT.md
        ├── FILTERING.md
        ├── GROUPING-AND-AGGREGATION.md
        ├── PIVOTING.md
        ├── SPREADSHEET.md
        ├── FORMULA-ENGINE.md
        ├── TRANSACTIONS.md
        ├── CLIPBOARD.md
        ├── IMPORT-EXPORT.md
        ├── VIRTUALIZATION.md
        ├── ACCESSIBILITY.md
        ├── PERFORMANCE.md
        ├── SECURITY.md
        ├── NATIVE-COMPATIBILITY.md
        ├── PRESETS.md
        ├── TESTING.md
        ├── MIGRATION.md
        │
        ├── examples/
        │   ├── data-table.md
        │   ├── analytics-grid.md
        │   ├── spreadsheet.md
        │   ├── financial-grid.md
        │   ├── inventory-grid.md
        │   └── operational-grid.md
        │
        └── decisions/
            ├── ADR-001-engine-selection.md
            ├── ADR-002-feature-architecture.md
            ├── ADR-003-state-management.md
            ├── ADR-004-spreadsheet-transactions.md
            ├── ADR-005-formula-engine.md
            ├── ADR-006-virtualization.md
            ├── ADR-007-data-source-contract.md
            └── ADR-008-cross-platform-boundaries.md
```

Every document must contain:

- Purpose.
- Scope.
- Architecture.
- Responsibilities.
- How to use it.
- How not to use it.
- Dependencies.
- Examples.
- Testing requirements.
- Known limitations.
- Red Flags & Anti-Patterns.

The documentation must describe the actual implementation, not aspirational features that have not been delivered.

---

# 15. Do's and Don'ts — mandatory engineering rules

This section should be treated as an implementation contract for Claude.

## Do's

1. **Do** inspect existing implementations before creating replacements.
2. **Do** reuse existing dependencies wherever possible.
3. **Do** keep the engine framework-independent where practical.
4. **Do** use TanStack Table's native capabilities before writing custom equivalents.
5. **Do** use independent feature modules.
6. **Do** establish explicit feature dependencies.
7. **Do** keep application-specific data and business logic outside the engine.
8. **Do** implement controlled and uncontrolled state.
9. **Do** provide deterministic state transitions.
10. **Do** use stable row and column identifiers.
11. **Do** validate external data at boundaries.
12. **Do** support server-side operations.
13. **Do** test combinations of features.
14. **Do** implement keyboard interactions deliberately.
15. **Do** benchmark large datasets.
16. **Do** clean up subscriptions and event listeners.
17. **Do** document architectural decisions.
18. **Do** provide examples for every public feature.
19. **Do** preserve existing useful functionality during migration.
20. **Do** update the implementation plan after each task.
21. **Do** make error handling explicit.
22. **Do** support graceful degradation when optional features are unavailable.
23. **Do** ensure exports respect the user's permitted data scope.
24. **Do** keep accessibility in the design from the beginning.
25. **Do** build reusable cell renderers rather than repeating visual implementations.

## Don'ts

1. **Don't** create another table engine on top of TanStack Table.
2. **Don't** put every feature inside `data-table.tsx`.
3. **Don't** create 30 separate implementations for the 30 ReUI blocks.
4. **Don't** duplicate sorting, filtering or pagination logic.
5. **Don't** introduce dependencies without a documented reason.
6. **Don't** couple the engine to NestJS, Prisma or a particular backend.
7. **Don't** couple shared logic to browser APIs.
8. **Don't** use client-side filtering as a replacement for server-side filtering on large datasets.
9. **Don't** assume virtualisation solves memory problems.
10. **Don't** use floating-point arithmetic blindly for financial values.
11. **Don't** store business permissions in column visibility state.
12. **Don't** silently discard unsaved changes.
13. **Don't** allow asynchronous operations to overwrite newer state.
14. **Don't** implement arbitrary JavaScript formula execution.
15. **Don't** trust imported files.
16. **Don't** allow CSV formula injection.
17. **Don't** implement a formula engine without circular-reference detection.
18. **Don't** make undo/redo pretend to reverse irreversible server operations.
19. **Don't** make inaccessible custom keyboard interactions.
20. **Don't** introduce generic abstractions without concrete use cases.
21. **Don't** make feature configuration an untyped collection of booleans.
22. **Don't** expose internal implementation details as public APIs.
23. **Don't** silently break consuming applications during migration.
24. **Don't** copy proprietary ReUI Pro source code or assets.
25. **Don't** mark incomplete features as production-ready.

## Red Flags & Anti-Patterns

| Red flag                                    | Why it is wrong                    | Correct alternative                        |
| ------------------------------------------- | ---------------------------------- | ------------------------------------------ |
| One 3,000-line component                    | Impossible to maintain confidently | Compose independent modules                |
| One custom engine for every feature         | Duplicates TanStack functionality  | Use native features and extend selectively |
| `any` everywhere                            | Destroys type safety               | Generic, schema-derived types              |
| Every state slice in Zustand                | Unnecessary global coupling        | Explicit local and controlled state        |
| Full array copied on every interaction      | Memory and performance problems    | Targeted immutable updates                 |
| Filtering only loaded records               | Incorrect server-side semantics    | Unified query contract                     |
| Formula evaluation using `eval`             | Security risk                      | Parser and controlled evaluator            |
| Business calculations inside cell renderers | Violates separation of concerns    | Domain calculations supplied by consumer   |
| Hundreds of feature flags                   | API complexity                     | Typed feature configurations               |
| Unbounded undo history                      | Memory leaks                       | Bounded transaction history                |
| Virtualisation without focus design         | Keyboard navigation breaks         | Virtualisation-aware focus management      |
| Testing only isolated features              | Interaction bugs escape            | Integration and property-based testing     |
| Ignoring mobile/native imports              | Cross-platform build failures      | Explicit platform adapters                 |

---

# 16. Claude implementation workflow

I would give Claude a very strict workflow.

### Mandatory implementation cycle

1. **Understand**
   - Read architecture, relevant source files, existing rules and tests.

2. **Plan**
   - Break work into phase, subphase, task and subtask.

3. **Challenge**
   - Identify missing requirements, architectural conflicts and edge cases.

4. **Implement**
   - Complete one small task at a time.

5. **Verify**
   - Run focused tests and relevant type checks.

6. **Review**
   - Inspect for anti-patterns, duplication, security issues and regressions.

7. **Document**
   - Update documentation, ADRs and implementation notes.

8. **Report**
   - Update progress, completed work, test results and remaining risks.

### Mandatory progress report

At the end of each task, Claude must report:

```text
PHASE:
SUBPHASE:
TASK:

STATUS:
COMPLETED / BLOCKED / INCOMPLETE

IMPLEMENTATION:
- Files created
- Files modified
- Files removed
- Architectural decisions

TESTING:
- Unit tests
- Integration tests
- Type checking
- Coverage
- Performance checks

QUALITY:
- Lint
- Format
- Strict checks

DOCUMENTATION:
- Documents updated
- ADRs updated

REMAINING:
- Outstanding work
- Known limitations
- Technical debt

NEXT TASK:
- Exact next implementation step
```

### Stop conditions

Claude must stop implementation and report back if:

- A dependency cannot satisfy an architectural requirement.
- Existing functionality cannot be safely migrated.
- A feature introduces an unresolved security vulnerability.
- A core architectural assumption is invalid.
- A breaking change affects an undiscovered consumer.
- A required quality gate fails and the root cause is unclear.

It must not conceal failures or work around quality gates to make the build green.

---

# 17. Final acceptance checklist

This is the checklist I would use before declaring the ecosystem production-ready.

## Architecture

- [ ] Three public components share one engine.
- [ ] Feature registration and dependency validation work.
- [ ] Framework-independent logic is separated.
- [ ] Public API and internal implementation are separated.
- [ ] Web/native boundaries are verified.

## Core grid

- [ ] Sorting and advanced filtering work.
- [ ] Pagination and infinite loading work.
- [ ] Column management works.
- [ ] Grouping and aggregation work.
- [ ] Pivoting works.
- [ ] Row workflows and bulk actions work.

## Spreadsheet

- [ ] Range and multi-range selection work.
- [ ] Clipboard operations work.
- [ ] Editing and validation work.
- [ ] Undo/redo and transactions work.
- [ ] Fill handle works.
- [ ] Formula engine and circular-reference detection work.
- [ ] Formatting and conditional formatting work.

## Analytics

- [ ] All specialised cell renderers work.
- [ ] KPI and variance displays work.
- [ ] Conditional formatting works.
- [ ] All 30 reference scenarios are implemented.

## Data integration

- [ ] Client and server data sources work.
- [ ] CSV and XLSX imports work.
- [ ] CSV, XLSX, JSON and PDF exports work.
- [ ] Persistence and migrations work.
- [ ] Security and data-integrity tests pass.

## Production quality

- [ ] Coverage targets pass.
- [ ] Integration and property-based tests pass.
- [ ] Accessibility target is met.
- [ ] Performance benchmarks pass.
- [ ] Memory and lifecycle tests pass.
- [ ] Documentation and ADRs are complete.
- [ ] Root `ci:local` passes.

---

# 18. Final architectural decisions

For clarity, these are the decisions I would record in the architecture decision documents.

| Decision             | Final direction                                                       |
| -------------------- | --------------------------------------------------------------------- |
| Architecture         | Three-component ecosystem                                             |
| Shared engine        | Yes                                                                   |
| Core table library   | TanStack Table v9                                                     |
| Virtualisation       | TanStack Virtual                                                      |
| Feature architecture | Composable and selectively enabled                                    |
| Spreadsheet          | Independent public component                                          |
| Formula engine       | Independent subsystem                                                 |
| Editing              | Transaction-based                                                     |
| State                | Controlled and uncontrolled                                           |
| Data fetching        | Adapter-based                                                         |
| Persistence          | Adapter-based                                                         |
| Analytics            | Reusable cell renderers                                               |
| Presets              | 30 ReUI-inspired + additional presets                                 |
| Platform support     | Shared logic, separate web/native rendering                           |
| Licensing            | Independent implementation using permissible open-source dependencies |
| Existing APIs        | Breaking redesign permitted                                           |
| Testing              | 95%+ across all four coverage metrics                                 |
| Quality gates        | Full repository CI                                                    |

**One final point about ReUI:** our target is functional parity with the 30 Advanced examples, not a pixel-for-pixel clone or a copy of their proprietary implementations. Their public [Data Grid documentation](https://reui.io/docs/components/base/data-grid) is useful for understanding the feature surface; our implementation should have its own design system, API and source code.

---

## My recommendation on execution

I would make Phase 0 particularly thorough before allowing Claude to modify anything.

Your repository already has a meaningful amount of data-table, spreadsheet and engine infrastructure. A rushed redesign could easily throw away good work and replace it with a more complicated version of the same thing.

The first milestone should therefore be an architectural audit and a migration proposal, not code generation.

**The deliverable I would hand Claude is a single `DATA-GRID-IMPLEMENTATION-SPEC.md` containing this entire specification, followed by the Phase 0 audit instructions.** That becomes the source of truth throughout implementation.
