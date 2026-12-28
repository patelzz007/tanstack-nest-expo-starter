# Progress: starter kit port

Last updated: 2026-12-28

Completed 12 of 12 tasks.

- **Completed:** TASK-001 to TASK-012.
- **In progress:** none; the pull request awaits review.
- **Blocked:** none.

## Log

- 2026-12-28: branch and records created.
- 2026-12-28: ReUI/shadcn updated from the registry (14 files merged, 15 conflicts resolved); full gate passed.
- 2026-12-28: skill validator rewritten in TypeScript (`pnpm skills`); no `.py`, `.mjs` or `.cjs` files remain.
- 2026-12-28: `@repo/ui-kit-logic` ported from the starter kit.
- 2026-12-28: `@repo/tokens` replaces the previous theme in every app.
- 2026-12-28: starter kit helpers, hooks, component styles and testing helpers ported.
- 2026-12-28: `@repo/ui-native` created (all of `lib`, the primitive components), with its Jest report in the coverage gate.
- 2026-12-28: `@repo/ui-native`: navigation, layout, date and scheduling components ported; the accordion matches the web kit's.
- 2026-12-28: web primitives, navigation, layout, overlays and inputs, and most mobile components ported; full gate passed.
- 2026-12-28: every mobile component is ported into `packages/ui-native`; full gate passed.
- 2026-12-28: web forms, charts and rich content ported; Expo gallery with all 106 families; full gate passed.
- 2026-12-28: web accordion has the starter kit's features in this repository's design; default look compared in Chrome.
- 2026-12-28: web showcase in admin for the 86 ported families with kit documentation; their ReUI `c-*` examples removed.
- 2026-12-28: lint warnings fixed at their source; one is left (the PDF viewer's frame cannot be sandboxed).
- 2026-12-28: registry changes lost in the replacement carried over (date selector, event calendar over clock changes, gantt
  last-unit hint); `ci:local` waits for the showcase families still being added.
- 2026-12-28: every web component ported; showcase pages for accordion, date, data and sidebar families.
- 2026-12-28: pull request #14 opened; CI split into parallel jobs that report into `verify`, which passed.
