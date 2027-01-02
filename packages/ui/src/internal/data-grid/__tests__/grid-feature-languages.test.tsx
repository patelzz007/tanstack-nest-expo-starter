// Every feature with words follows the language pack (#51, plan 12.4): built again for a pack, its configuration
// carries the pack's words, and a consumer's own words still win.

import { type CommitOutcome, gridApplied, type GridCommandResult, type ImportField } from "@repo/ui-kit-logic";
import {
  aggregation,
  analytics,
  bulkActions,
  columnGroups,
  columnLayout,
  columnOrdering,
  columnPinning,
  columnSizing,
  columnVisibility,
  density,
  detailPanel,
  draftRows,
  expanding,
  exporting,
  filterBuilder,
  filterChips,
  filtering,
  globalSearch,
  grouping,
  importing,
  infiniteScroll,
  mobileCards,
  pagination,
  pivoting,
  quickFilters,
  rowActions,
  rowCommands,
  rowPinning,
  rowReorder,
  rowSelection,
  rowStatus,
  savedFilters,
  savedViews,
  sideSheet,
  sorting,
  totals,
} from "@repo/ui/components/data-table";
import type { ImportingOptions } from "@repo/ui/internal/data-grid/features/importing/importing-options";
import { UI_KIT_LANGUAGE_PACKS } from "@repo/ui/lib/labels/all-language-packs";
import { describe, expect, it } from "vite-plus/test";
import { z } from "zod";

import type { GridFeature } from "../grid-feature";

const PACK = UI_KIT_LANGUAGE_PACKS.ms.dataGrid;

/** A command port that accepts everything. */
const port = {
  execute: (): Promise<GridCommandResult> => Promise.resolve(gridApplied("command")),
};

const NAMED = z.object({ name: z.string() });
const NAME_FIELDS: readonly ImportField[] = [{ id: "name", label: "Name", type: "text", required: true }];

/** An import of one text field, whose committer saves every batch. */
const IMPORT: ImportingOptions<z.output<typeof NAMED>> = {
  schema: NAMED,
  fields: NAME_FIELDS,
  onImport: {
    supportsAtomic: true,
    commit: (): Promise<CommitOutcome> => Promise.resolve({ kind: "committed", rejected: [] }),
  },
};

/** Each feature with words, built with its required options only. */
const FEATURES: readonly (readonly [string, GridFeature])[] = [
  ["sorting", sorting()],
  ["filtering", filtering()],
  ["globalSearch", globalSearch()],
  ["pagination", pagination()],
  ["infiniteScroll", infiniteScroll()],
  ["mobileCards", mobileCards()],
  ["columnVisibility", columnVisibility()],
  ["columnSizing", columnSizing()],
  ["columnPinning", columnPinning()],
  ["columnGroups", columnGroups()],
  ["columnOrdering", columnOrdering()],
  ["columnLayout", columnLayout()],
  ["density", density()],
  ["rowSelection", rowSelection()],
  ["bulkActions", bulkActions({ port, actions: [] })],
  ["rowActions", rowActions({ actions: [] })],
  ["expanding", expanding()],
  ["detailPanel", detailPanel({ render: () => null })],
  ["sideSheet", sideSheet({ render: () => null })],
  ["rowPinning", rowPinning()],
  ["rowReorder", rowReorder()],
  ["draftRows", draftRows({ port, createDraft: () => ({}), renderEditor: () => null })],
  ["rowCommands", rowCommands({ port })],
  ["rowStatus", rowStatus({ statusOf: () => null })],
  ["aggregation", aggregation({ measures: [] })],
  ["grouping", grouping()],
  ["totals", totals()],
  ["pivoting", pivoting()],
  ["analytics", analytics()],
  ["filterBuilder", filterBuilder({ columns: {} })],
  ["filterChips", filterChips()],
  ["quickFilters", quickFilters({})],
  ["savedViews", savedViews({ gridId: "orders" })],
  ["savedFilters", savedFilters({ gridId: "orders" })],
  ["exporting", exporting()],
  ["importing", importing(IMPORT)],
];

describe("every feature with words", () => {
  it.each(FEATURES)("%s can be built again for a language pack, under the same id", (id, feature) => {
    const localised = feature.localise?.(PACK);
    expect(localised?.id).toBe(feature.id);
    expect(localised?.id).toBe(id);
  });

  it("carries the pack's words in its configuration", () => {
    expect(sorting().localise?.(PACK).config?.sorting?.labels).toStrictEqual(PACK.sorting);
    expect(rowSelection().localise?.(PACK).config?.rowSelection?.labels).toStrictEqual(PACK.rowSelection);
    expect(bulkActions({ port, actions: [] }).localise?.(PACK).config?.bulkActions?.labels).toStrictEqual(PACK.bulkActions);
    expect(rowActions({ actions: [] }).localise?.(PACK).config?.rowActions?.labels).toStrictEqual(PACK.rowActions);
    expect(density().localise?.(PACK).config?.density?.labels).toStrictEqual(PACK.density);
    expect(grouping().localise?.(PACK).config?.grouping?.labels).toStrictEqual(PACK.grouping);
    expect(totals().localise?.(PACK).config?.totals?.labels).toStrictEqual(PACK.totals);
    expect(pivoting().localise?.(PACK).config?.pivoting?.labels).toStrictEqual(PACK.pivot);
    expect(analytics().localise?.(PACK).config?.analytics?.labels).toStrictEqual(PACK.analytics);
    expect(filterBuilder({ columns: {} }).localise?.(PACK).config?.filterBuilder?.labels).toStrictEqual(PACK.filterBuilder);
    expect(filterChips().localise?.(PACK).config?.filterChips?.labels).toStrictEqual(PACK.filterChips);
    expect(quickFilters({}).localise?.(PACK).config?.quickFilters?.labels).toStrictEqual(PACK.quickFilters);
    expect(savedViews({ gridId: "orders" }).localise?.(PACK).config?.savedViews?.labels).toStrictEqual(PACK.savedViews);
    const exported = exporting({ formats: ["csv"] }).localise?.(PACK).config?.exporting;
    expect(exported?.labels).toStrictEqual(PACK.exporting);
    expect(exported?.formats).toStrictEqual(["csv"]);
    expect(importing(IMPORT).localise?.(PACK).config?.importing).toStrictEqual({
      labels: PACK.importing,
      errorReportLabels: PACK.importReport,
    });
    expect(savedFilters({ gridId: "orders" }).localise?.(PACK).config?.savedFilters?.labels).toStrictEqual(PACK.savedFilters);
    const sum = aggregation({
      measures: [{ column: "amount", aggregations: ["sum"] }],
      labels: { aggregators: { sum: "Jumlah!" } },
    });
    const labels = sum.localise?.(PACK).config?.aggregation?.labels;
    expect(labels?.aggregators.sum).toBe("Jumlah!");
    expect(labels?.aggregators.average).toBe(PACK.aggregation.aggregators.average);
    expect(sum.localise?.(PACK).config?.aggregation?.measures.at(0)?.aggregations.at(0)?.label).toBe("Jumlah!");
  });

  it("keeps the consumer's own words; a row status column takes the pack's name", () => {
    expect(sorting({ labels: { sortHint: "Urut" } }).localise?.(PACK).config?.sorting?.labels.sortHint).toBe("Urut");
    const builder = filterBuilder({ columns: {}, labels: { apply: "Terap!" } }).localise?.(PACK).config?.filterBuilder?.labels;
    expect(builder?.apply).toBe("Terap!");
    expect(builder?.title).toBe(PACK.filterBuilder.title);
    const views = savedViews({ gridId: "orders", labels: { errors: { "name-empty": "Namakan!" } } }).localise?.(PACK).config
      ?.savedViews?.labels;
    expect(views?.errors["name-empty"]).toBe("Namakan!");
    expect(views?.errors["name-taken"]).toBe(PACK.savedViews.errors["name-taken"]);
    expect(views?.heading).toBe(PACK.savedViews.heading);
    const filters = savedFilters({ gridId: "orders", labels: { heading: "Tapisan saya" } }).localise?.(PACK).config?.savedFilters
      ?.labels;
    expect(filters?.heading).toBe("Tapisan saya");
    expect(filters?.errors).toStrictEqual(PACK.savedFilters.errors);
    expect(exporting({ labels: { menu: "Muat turun" } }).localise?.(PACK).config?.exporting?.labels.menu).toBe("Muat turun");
    const status = rowStatus({ statusOf: () => "saved", labels: { status: { saved: "Disimpan!" } } }).localise?.(PACK);
    const column = status?.slots?.leadingColumns?.().at(0);
    expect(column?.meta?.label).toBe(PACK.rowStatus.column);
  });
});
