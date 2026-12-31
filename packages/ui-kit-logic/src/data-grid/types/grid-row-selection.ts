// The row-selection slice (spec §5.8, answer 56). Selecting the loaded rows and selecting everything a server query
// matches are two different states, never one boolean. The type, its transitions, the reset on a query change and the
// bulk-action plan live in `selection/selection-scope.ts` (ADR-0046); this is the name the grid's state uses for it.

import type { SelectionScope } from "../selection/selection-scope";

/** Which rows are selected: the grid state's name for its row `SelectionScope`, the same type. */
export type GridRowSelection = SelectionScope;
