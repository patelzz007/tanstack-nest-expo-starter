/**
 * Every user-facing string the table engine renders or announces. English defaults live in `lib/table/labels.ts`; one
 * grid overrides individual strings with its `labels` prop (`<TableEngine labels={GRID_LABELS}>`, a module constant).
 *
 * Anything interpolated is a function, so pluralization and word order live in the label, never in string
 * concatenation at a call site. A component-level copy prop (`rowCreateLabel`, `loadingMessage`, `emptyMessage`, the
 * pagination label props) beats the grid's `labels` override, which beats the defaults.
 */
import type { TableEngineLabels } from "@repo/ui-kit-logic";

export type { TableEngineLabels, TableEnginePaginationInfo } from "@repo/ui-kit-logic";

/** A per-grid override of some of the family's strings. */
export type TableEngineLabelsOverride = Partial<TableEngineLabels>;
