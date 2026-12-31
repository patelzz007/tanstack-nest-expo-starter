import type { GridFilterCondition, GridFilterGroup, GridQuery } from "@repo/contracts";

import { defineGridCatalog, type GridCatalog } from "../../src/platform/grid/grid-catalog.js";

/** A row with a field of every kind, nullable and not. */
export interface Row {
  readonly id: string;
  readonly name: string;
  readonly nick: string | null;
  readonly amount: number;
  readonly score: number | null;
  readonly active: boolean;
  readonly flag: boolean | null;
  readonly at: number;
}

/** The allow-list of `Row`: `secret` is a field of the row that no query may name. */
export const ROWS: GridCatalog<Row> = defineGridCatalog<Row>(
  [
    { name: "id", kind: "text", nullable: false, sortable: true, read: (row: Row): string => row.id },
    { name: "name", kind: "text", nullable: false, sortable: true, read: (row: Row): string => row.name },
    { name: "nick", kind: "text", nullable: true, sortable: true, read: (row: Row): string | null => row.nick },
    { name: "amount", kind: "number", nullable: false, sortable: true, read: (row: Row): number => row.amount },
    { name: "score", kind: "number", nullable: true, sortable: true, read: (row: Row): number | null => row.score },
    { name: "active", kind: "boolean", nullable: false, sortable: true, read: (row: Row): boolean => row.active },
    { name: "flag", kind: "boolean", nullable: true, sortable: false, read: (row: Row): boolean | null => row.flag },
    { name: "at", kind: "instant", nullable: false, sortable: true, read: (row: Row): number => row.at },
  ],
  { search: ["name", "nick"], id: "id" },
);

/** The first sample row. */
export const ALPHA: Row = { id: "a", name: "Alpha", nick: "Al", amount: 10, score: 5, active: true, flag: true, at: 1000 };

/** Six rows, with empty values and ties. */
export const SAMPLE: readonly Row[] = [
  ALPHA,
  { id: "b", name: "beta", nick: null, amount: 20, score: null, active: false, flag: null, at: 2000 },
  { id: "c", name: "Gamma 10", nick: "", amount: 20, score: 7, active: true, flag: false, at: 3000 },
  { id: "d", name: "Gamma 9", nick: "Gee", amount: -5, score: null, active: false, flag: true, at: 4000 },
  { id: "e", name: "delta", nick: "Dee", amount: 0, score: 1, active: true, flag: null, at: 5000 },
  { id: "f", name: "Epsilon", nick: "eps", amount: 30, score: 9, active: false, flag: false, at: 6000 },
];

/** A filter of one condition. */
export function only(condition: GridFilterCondition): GridFilterGroup {
  return { kind: "group", combinator: "and", children: [condition] };
}

/** A query of the first page of 50 rows, in the catalog's order, with these parts replaced. */
export function gridQuery(parts: Partial<GridQuery> = {}): GridQuery {
  return {
    sorting: [],
    filter: null,
    search: "",
    pagination: { kind: "cursor", cursor: null, pageSize: 50 },
    grouping: [],
    ...parts,
  };
}
