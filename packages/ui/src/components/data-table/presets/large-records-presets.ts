// The presets of large record lists (PRESETS.md, plan 11.1): `crmPreset` for prospect and customer lists, and
// `inventoryPreset` for stock and catalogue tables, both tens of thousands of rows in the browser. Each is the records
// preset without pages and without phone cards (the cards draw every row), plus windowed rows, so scrolling 100,000
// rows mounts only the ones in view. A CRM list opens one record at a time in a side sheet when given.
//
// PRESETS.md's rows also name the wiring features. Each of them needs the consumer's own words, so it is on only when
// given: a CRM list's filter builder names its columns and its saved views their grid's id; an inventory's import
// needs the record's schema and the committer that saves it. The inventory also names `grouping`, `totals` and
// `conditionalFormatting`, which draw the analytics view, where windowing does not reach yet, so a large list keeps
// its tones in its renderers.

import type { GridFeature } from "@repo/ui/internal/data-grid";
import { filterBuilder, type FilterBuilderOptions } from "@repo/ui/internal/data-grid/features/filter-builder/filter-builder";
import type { FilteringOptions } from "@repo/ui/internal/data-grid/features/filtering/filtering";
import { importing } from "@repo/ui/internal/data-grid/features/importing/importing";
import type { ImportingOptions } from "@repo/ui/internal/data-grid/features/importing/importing-options";
import { savedViews, type SavedViewsOptions } from "@repo/ui/internal/data-grid/features/saved-views/saved-views";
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
  /** Nested AND/OR conditions over the columns it names; off unless given. It turns the column filters on. */
  readonly filterBuilder?: FilterBuilderOptions;
  /** The person's named views of the list, kept under `gridId`; off unless given. */
  readonly savedViews?: SavedViewsOptions;
}

/** The options of {@link inventoryPreset}. */
export interface InventoryPresetOptions<TRecord = object> extends LargeRecordsPresetOptions {
  /** An Import button for the record's schema and committer; off unless given. CSV and XLSX unless `formats` says. */
  readonly importing?: ImportingOptions<TRecord>;
}

/** The records preset without pages or cards, and the rows windowed. */
function largeRecords(options: LargeRecordsPresetOptions): readonly GridFeature[] {
  const { virtualization: windows, ...records } = options;
  return [
    ...recordsPreset({ mobileCards: false, ...records, pagination: false }),
    ...(windows === false ? [] : [virtualization(windows)]),
  ];
}

/** The column filters a filter builder needs: the consumer's own, or none of the bar's when there are none. */
function filteringFor(options: CrmPresetOptions): FilteringOptions | undefined {
  return options.filtering ?? (options.filterBuilder === undefined ? undefined : {});
}

/**
 * A prospect or customer list: search, sort, select, act in bulk and windowed rows; and, when given, a filter builder,
 * saved views and a side sheet.
 */
export function crmPreset(options: CrmPresetOptions = {}): readonly GridFeature[] {
  const { sideSheet: sheet, filterBuilder: builder, savedViews: views, ...records } = options;
  const filtering = filteringFor(options);
  return [
    ...largeRecords(filtering === undefined ? records : { ...records, filtering }),
    ...(builder === undefined ? [] : [filterBuilder(builder)]),
    ...(views === undefined ? [] : [savedViews(views)]),
    ...(sheet === undefined ? [] : [sideSheet(sheet)]),
  ];
}

/** A stock or catalogue list: search, sort, filters and selection over windowed rows; and an import when given. */
export function inventoryPreset<TRecord = object>(options: InventoryPresetOptions<TRecord> = {}): readonly GridFeature[] {
  const { importing: imports, ...records } = options;
  return [...largeRecords(records), ...(imports === undefined ? [] : [importing({ formats: ["text", "xlsx"], ...imports })])];
}
