// The review queue preset (PRESETS.md, plan 11.1): approvals and onboarding, where each record opens onto the lines it
// covers. It is only a list, like `recordsPreset()`: it spreads, takes each feature's options, and `false` leaves a
// feature out. The parts PRESETS.md names that are not built yet (quick filters, editing and history in DataTable) are
// left to the consumer until their features land; the preset never pretends to have them.

import type { GridFeature } from "@repo/ui/internal/data-grid";
import { expanding, type ExpandingOptions } from "@repo/ui/internal/data-grid/features/expanding/expanding";
import { sideSheet, type SideSheetOptions } from "@repo/ui/internal/data-grid/features/side-sheet/side-sheet";

import { recordsPreset, type RecordsPresetOptions } from "./data-table-presets";

/** The review queue preset's options: the records preset's, and the tree rows. */
export interface ReviewQueuePresetOptions extends RecordsPresetOptions {
  /** Tree rows, such as an application's sub-rows; on by default. */
  readonly expanding?: ExpandingOptions | false;
  /** One row at a time in a side sheet; off unless given. */
  readonly sideSheet?: SideSheetOptions;
}

/**
 * Approvals and onboarding (PRESETS.md `reviewQueuePreset`): the records preset with tree rows and, when given, a side
 * sheet. Quick filters, in-cell editing and history join it when their `DataTable` features land.
 */
export function reviewQueuePreset(options: ReviewQueuePresetOptions = {}): readonly GridFeature[] {
  const { expanding: expandingOptions, sideSheet: sideSheetOptions, ...records } = options;
  return [
    ...recordsPreset(records),
    ...(expandingOptions === false ? [] : [expanding(expandingOptions ?? {})]),
    ...(sideSheetOptions === undefined ? [] : [sideSheet(sideSheetOptions)]),
  ];
}
