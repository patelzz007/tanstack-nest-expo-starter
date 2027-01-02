import { createMemoryGridWarnings, CurrencyFormatSpecSchema, formatCurrencyValue } from "@repo/ui-kit-logic";
// Integration (spec §11.5): grouping, aggregation and totals together over a large grouped dataset. The expected
// totals are computed here independently, with BigInt over the minor units, and compared with what the table shows.
import {
  aggregation,
  DataTable,
  formatRowCount,
  grouping,
  totals,
  type DataTableColumnDef,
} from "@repo/ui/components/data-table";
import { fireEvent, render, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vite-plus/test";

import { fakeGrid } from "../../../../../test/grid-fake";

/** One synthetic order. */
interface Order {
  readonly id: string;
  readonly region: string;
  readonly product: string;
  readonly minor: number;
}

const REGIONS = ["Central", "East", "North", "South", "West"];
const PRODUCTS = ["P00", "P01", "P02", "P03", "P04", "P05", "P06", "P07", "P08", "P09", "P10"];
const COUNT = 10_000;
/** How many records of a group one answer holds before "show more". */
const SERVER_PAGE = 50;

/** The orders: deterministic, with negative amounts, in every region and product. */
const ORDERS: readonly Order[] = Array.from({ length: COUNT }, (_, index) => ({
  id: String(index),
  region: REGIONS.at(index % REGIONS.length) ?? "",
  product: PRODUCTS.at((index * 7) % PRODUCTS.length) ?? "",
  minor: ((index * 7919) % 200_000) - 50_000,
}));

const COLUMNS: readonly DataTableColumnDef<Order>[] = [
  { accessorKey: "region", header: "Region" },
  { accessorKey: "product", header: "Product" },
  { accessorKey: "minor", header: "Amount", meta: { align: "end" } },
];

/** An amount in sen as the table writes it. */
function ringgit(minor: bigint): string {
  const result = formatCurrencyValue(minor, "MYR", CurrencyFormatSpecSchema.parse({}), "en-MY");
  return result.kind === "formatted" ? result.text : "?";
}

/** The exact sum of the orders that `keep` keeps. */
function sumOf(keep: (order: Order) => boolean): bigint {
  return ORDERS.filter(keep).reduce((sum, order) => sum + BigInt(order.minor), 0n);
}

describe("grouping, aggregation and totals over a large dataset", () => {
  it("shows exact subtotals and the grand total, and draws only the open groups' rows", () => {
    render(
      <DataTable
        analyticsSource={fakeGrid(ORDERS, { fields: { minor: { kind: "money", currency: "MYR" } } }).analytics}
        columns={COLUMNS}
        getRowId={(order: Order): string => order.id}
        aria-label="Orders"
        features={[
          grouping({ defaultExpanded: false }),
          aggregation({ measures: [{ column: "minor", kind: "money", currency: "MYR", aggregations: ["sum", "count"] }] }),
          totals(),
        ]}
        warnings={createMemoryGridWarnings()}
        initialAnalyticsState={{ grouping: [{ column: "region" }, { column: "product" }] }}
      />,
    );
    const table = screen.queryByRole("treegrid", { name: "Orders" }) ?? screen.getByRole("table", { name: "Orders" });
    const body = table.querySelector("tbody");
    expect(body?.querySelectorAll("tr")).toHaveLength(REGIONS.length);

    for (const region of REGIONS) {
      const row = within(table)
        .getByRole("rowheader", { name: new RegExp(`^Region: ${region}`, "u") })
        .closest("tr");
      expect(row).toHaveTextContent(ringgit(sumOf((order) => order.region === region)));
      expect(row).toHaveTextContent(`${formatRowCount(COUNT / REGIONS.length)} rows`);
    }
    const footer = table.querySelector("tfoot");
    expect(footer).toHaveTextContent(ringgit(sumOf(() => true)));
    expect(footer).toHaveTextContent(`${formatRowCount(COUNT)} rows`);

    fireEvent.click(screen.getByRole("button", { name: "Expand Region: East" }));
    const products = new Set(ORDERS.filter((order) => order.region === "East").map((order) => order.product));
    expect(body?.querySelectorAll("tr")).toHaveLength(REGIONS.length + products.size);
    for (const product of products) {
      const header = within(table).getByRole("rowheader", { name: new RegExp(`^Product: ${product}`, "u") });
      expect(header.closest("tr")).toHaveTextContent(
        ringgit(sumOf((order) => order.region === "East" && order.product === product)),
      );
    }
    const first = [...products].toSorted().at(0) ?? "";
    fireEvent.click(screen.getByRole("button", { name: `Expand Product: ${first}` }));
    const records = ORDERS.filter((order) => order.region === "East" && order.product === first).length;
    // The server sends one page of a group's records, with "show more" for the rest.
    expect(records).toBeGreaterThan(SERVER_PAGE);
    expect(body?.querySelectorAll("tr[data-row-id]")).toHaveLength(SERVER_PAGE);
    expect(body?.querySelector('[data-slot="data-table-more-row"]')).not.toBeNull();
  });
});
