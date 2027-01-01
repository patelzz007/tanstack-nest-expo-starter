// The data grid's words in one language (#51, plan 12.4): the core copy and each feature's, as the UI kit's `dataGrid`
// label family. A feature keeps its English words as the defaults of its `labels` option, so a grid with no language
// provider reads in English; under a `UiKitLabelsProvider` the grid lays the pack's words over those defaults and the
// consumer's own `labels` over the pack's (`localisedGridFeature`). The catalogues in `lib/labels/messages` translate
// every family here, and `lib/labels/data-grid-messages.ts` binds them.
//
// A new feature with words adds its labels here, its messages to the four catalogues, its binding, and builds itself
// with `localisedGridFeature`.

import type { GridLabels } from "./grid-runtime";

/** Every word of the data grid, by the part that shows it. */
export interface DataGridLabels {
  /** The core copy: the body's empty, loading and error states, and the column menu. */
  readonly grid: GridLabels;
}
