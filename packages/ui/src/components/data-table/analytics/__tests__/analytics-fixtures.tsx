// The hand-computed reference dataset of the analytics tests, and helpers to read a rendered analytics table.
//
// Sales, amounts in sen (MYR minor units):
//   1 North A 1010 ×2 · 2 South B 20 ×1 · 3 North B 2020 ×1 · 4 (none) A 500 ×5 · 5 South A 10 ×3 · 6 North A 490 ×1
// By region: North 1010 + 2020 + 490 = 3520 (RM 35.20, 3 rows, average 1173.33… → RM 11.73 half-even);
//            South 20 + 10 = 30 (RM 0.30); (No value) 500 (RM 5.00). Grand total 4050 (RM 40.50, 6 rows).
// North by product: A 1010 + 490 = 1500 (RM 15.00), B 2020 (RM 20.20). South: A 10 (RM 0.10), B 20 (RM 0.20).
// Share of the grand total: North 3520 / 4050 = 0.86913… → 86.9%.
// Weighted average of North by quantity: (1010×2 + 2020×1 + 490×1) / 4 = 4530 / 4 = 1132.5 → 1132 sen (half-even).

import type { DataTableColumnDef } from "@repo/ui/components/data-table";
import { within } from "@testing-library/react";

import { fakeGrid, type FakeGrid, type FakeGridOptions } from "../../../../../test/grid-fake";

/** One sale. */
export interface Sale {
  readonly id: string;
  readonly region: string | null;
  readonly product: string;
  readonly amount: number | null;
  readonly quantity: number;
}

export const SALES: readonly Sale[] = [
  { id: "1", region: "North", product: "A", amount: 1010, quantity: 2 },
  { id: "2", region: "South", product: "B", amount: 20, quantity: 1 },
  { id: "3", region: "North", product: "B", amount: 2020, quantity: 1 },
  { id: "4", region: null, product: "A", amount: 500, quantity: 5 },
  { id: "5", region: "South", product: "A", amount: 10, quantity: 3 },
  { id: "6", region: "North", product: "A", amount: 490, quantity: 1 },
];

export const SALE_COLUMNS: readonly DataTableColumnDef<Sale>[] = [
  { accessorKey: "region", header: "Region" },
  { accessorKey: "product", header: "Product" },
  { accessorKey: "amount", header: "Amount", meta: { align: "end" } },
  { accessorKey: "quantity", header: "Quantity", meta: { align: "end", label: "Qty" } },
];

/** A sale's id. */
export function saleId(sale: Sale): string {
  return sale.id;
}

/** The rows of the body, as short text: a group row is `▾ name`, a subtotal row `Σ name`, a record row `#id`. */
export function bodyLines(table: HTMLElement): string[] {
  const body = table.querySelector("tbody");
  if (body === null) {
    throw new Error("The table has no body.");
  }
  return within(body)
    .getAllByRole("row")
    .map((row: HTMLElement): string => {
      const slot = row.getAttribute("data-slot");
      if (slot === "data-table-group-row") {
        const header = within(row).getAllByRole("rowheader").at(0);
        const toggle = row.querySelector("[data-slot=data-table-group-toggle]");
        return `${toggle?.getAttribute("aria-expanded") === "true" ? "▾" : "▸"} ${header?.textContent ?? ""}`;
      }
      if (slot === "data-table-subtotal-row") {
        return `Σ ${within(row).getAllByRole("rowheader").at(0)?.textContent ?? ""}`;
      }
      return `#${row.getAttribute("data-row-id") ?? "?"}`;
    });
}

/** The text of the cells of the row whose header reads `name`, after the header. */
export function rowValues(table: HTMLElement, name: string): string[] {
  const header = within(table).getByRole("rowheader", { name: new RegExp(`^${name}`, "u") });
  const row = header.closest("tr");
  if (row === null) {
    throw new Error(`No row for ${name}.`);
  }
  return within(row)
    .getAllByRole("cell")
    .map((cell: HTMLElement): string => cell.textContent ?? "");
}

/** The options of the sales' fake server: amounts are money in ringgit. */
export const SALE_FIELDS: FakeGridOptions = {
  fields: {
    id: { kind: "text" },
    region: { kind: "text" },
    product: { kind: "text" },
    amount: { kind: "money", currency: "MYR" },
    quantity: { kind: "number" },
  },
};

/** A fake server over `rows` (the sales unless given), which groups, totals and pivots them as the API would. */
export function salesServer(rows: readonly Sale[] = SALES): FakeGrid<Sale> {
  return fakeGrid(rows, SALE_FIELDS);
}
