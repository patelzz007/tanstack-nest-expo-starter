// The presets of large record lists (PRESETS.md, plan 11.1): `crmPreset` for prospect and customer lists, and
// `inventoryPreset` for stock and catalogue tables, both tens of thousands of rows in the browser. Each is the records
// preset without pages and without phone cards (the cards draw every row), plus windowed rows, so scrolling 100,000
// rows mounts only the ones in view. A CRM list opens one record at a time in a side sheet when given.
//
// PRESETS.md's rows also name the wiring features, which plug in where the TODOs below say; and, for the inventory,
// `grouping`, `totals` and `conditionalFormatting`, which draw the analytics view, where windowing does not reach yet,
// so a large list keeps its tones in its renderers.

import type { GridFeature } from "@repo/ui/internal/data-grid";
import { sideSheet, type SideSheetOptions } from "@repo/ui/internal/data-grid/features/side-sheet/side-sheet";
import { virtualization, type VirtualizationOptions } from "@repo/ui/internal/data-grid/features/virtualization/virtualization";

import { recordsPreset, type RecordsPresetOptions } from "./data-table-presets";

/** The options of a large list: the records preset's, less its pages, and the row window. */
export interface LargeRecordsPresetOptions extends Omit<RecordsPresetOptions, "pagination"> {
  /** The row window; on by default. */
  readonly virtualization?: VirtualizationOptions | false;
}

/** The options of {@link crmPreset}. */
export interface CrmPresetOptions extends LargeRecordsPresetOptions {
  /** One record at a time in a side sheet; off unless given. */
  readonly sideSheet?: SideSheetOptions;
}

/** The options of {@link inventoryPreset}. */
export type InventoryPresetOptions = LargeRecordsPresetOptions;

/** The records preset without pages or cards, and the rows windowed. */
function largeRecords(options: LargeRecordsPresetOptions): readonly GridFeature[] {
  const { virtualization: windows, ...records } = options;
  return [
    ...recordsPreset({ mobileCards: false, ...records, pagination: false }),
    ...(windows === false ? [] : [virtualization(windows)]),
  ];
}

/** A prospect or customer list: search, sort, select, act in bulk, windowed rows and, when given, a side sheet. */
export function crmPreset(options: CrmPresetOptions = {}): readonly GridFeature[] {
  const { sideSheet: sheet, ...records } = options;
  // TODO(#51 wiring): filterBuilder() and savedViews() join the list here once the wiring track lands them.
  return [...largeRecords(records), ...(sheet === undefined ? [] : [sideSheet(sheet)])];
}

/** A stock or catalogue list: search, sort, filters and selection over windowed rows. */
export function inventoryPreset(options: InventoryPresetOptions = {}): readonly GridFeature[] {
  // TODO(#51 wiring): importing({ formats: ["csv", "xlsx"] }) joins the list here once the wiring track lands it.
  return largeRecords(options);
}
