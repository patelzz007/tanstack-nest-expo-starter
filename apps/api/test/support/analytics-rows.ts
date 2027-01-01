import type { GridAnalyticsGroupsRequest, GridAnalyticsPivotRequest } from "@repo/contracts";

import { defineGridCatalog, type GridCatalog } from "../../src/platform/grid/grid-catalog.js";

/** A sale: text, boolean and instant fields to group by, money in sen and a decimal score to aggregate. */
export interface Sale {
  readonly id: string;
  readonly region: string | null;
  readonly status: string;
  readonly amount: number;
  readonly score: number | null;
  readonly active: boolean;
  readonly quarter: number;
}

/** The allow-list of `Sale`. `id` and `status` cannot be aggregated; `amount` is ringgit in sen. */
export const SALES: GridCatalog<Sale> = defineGridCatalog<Sale>(
  [
    { name: "id", kind: "text", nullable: false, sortable: true, read: (sale: Sale): string => sale.id },
    {
      name: "region",
      kind: "text",
      nullable: true,
      sortable: true,
      groupable: true,
      read: (sale: Sale): string | null => sale.region,
    },
    { name: "status", kind: "text", nullable: false, sortable: true, groupable: true, read: (sale: Sale): string => sale.status },
    {
      name: "amount",
      kind: "number",
      nullable: false,
      sortable: true,
      measure: { kind: "money", currency: "MYR" },
      read: (sale: Sale): number => sale.amount,
    },
    {
      name: "score",
      kind: "number",
      nullable: true,
      sortable: true,
      measure: { kind: "number" },
      read: (sale: Sale): number | null => sale.score,
    },
    {
      name: "active",
      kind: "boolean",
      nullable: false,
      sortable: true,
      groupable: true,
      read: (sale: Sale): boolean => sale.active,
    },
    {
      name: "quarter",
      kind: "number",
      nullable: false,
      sortable: true,
      groupable: true,
      measure: { kind: "number" },
      read: (sale: Sale): number => sale.quarter,
    },
  ],
  { search: ["id", "status"], id: "id" },
);

/** The first sale. */
export const NORTH_WON: Sale = { id: "s1", region: "North", status: "won", amount: 1000, score: 0.1, active: true, quarter: 1 };

/** Seven sales over three regions and an empty one, with a blank region, a missing score and ties. */
export const SALE_ROWS: readonly Sale[] = [
  NORTH_WON,
  { id: "s2", region: "North", status: "lost", amount: 2500, score: 0.2, active: false, quarter: 2 },
  { id: "s3", region: "South", status: "won", amount: 4000, score: null, active: true, quarter: 1 },
  { id: "s4", region: "East", status: "won", amount: 50, score: 1.5, active: true, quarter: 2 },
  { id: "s5", region: null, status: "open", amount: 7, score: 3, active: false, quarter: 1 },
  { id: "s6", region: "", status: "open", amount: 8, score: 3, active: true, quarter: 10 },
  { id: "s7", region: "South", status: "lost", amount: 1, score: 2.25, active: false, quarter: 2 },
];

/** A grouped request by region with the amount's sum, everything open, in pages of 50, with these parts replaced. */
export function groupsRequest(parts: Partial<GridAnalyticsGroupsRequest> = {}): GridAnalyticsGroupsRequest {
  return {
    kind: "groups",
    match: { filter: null, search: "" },
    levels: [{ field: "region", sort: [] }],
    measures: [{ id: "amount", field: "amount", aggregations: ["sum"], scale: 2, rounding: "half-even" }],
    rowSorting: [],
    grandTotal: true,
    expansion: { default: "expanded", except: [] },
    pageSizes: [50],
    groupPageSizes: [],
    cursors: [],
    ...parts,
  };
}

/** A pivot of regions down and quarters across, with the amount's sum, with these parts replaced. */
export function pivotRequest(parts: Partial<GridAnalyticsPivotRequest> = {}): GridAnalyticsPivotRequest {
  return {
    kind: "pivot",
    match: { filter: null, search: "" },
    groupBy: [{ field: "region", sort: { by: "key", direction: "asc", nulls: "last" } }],
    pivotBy: [{ field: "quarter" }],
    measures: [{ id: "amount", field: "amount", aggregations: [{ aggregator: "sum" }] }],
    totals: { subtotals: true, grand: true },
    maxGroups: 1000,
    ...parts,
  };
}
