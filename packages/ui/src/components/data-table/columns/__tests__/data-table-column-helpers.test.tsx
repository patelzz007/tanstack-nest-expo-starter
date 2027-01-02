import { sorting } from "@repo/ui/components/data-table";
import { DataTableDateText } from "@repo/ui/components/data-table/columns/data-table-date-text";
import {
  createDataTableColumnHelper,
  readDynamicField,
  withAccess,
  type GridDynamicField,
  type GridDynamicValue,
} from "@repo/ui/internal/data-grid/features/column-helpers/column-helpers";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type * as React from "react";
import { describe, expect, it } from "vite-plus/test";

import { accessibilityViolations } from "../../../../../test/axe";
import { ServedDataTable } from "../../../../../test/served-data-table";
import { hydrateFromServer } from "../../../../../test/server-render";

interface Order {
  readonly id: string;
  readonly price: number;
  readonly quantity: number;
  readonly placed: Date | null;
}

const orders: readonly Order[] = [
  { id: "a", price: 3, quantity: 4, placed: new Date(Date.UTC(2027, 0, 1)) },
  { id: "b", price: 10, quantity: 1, placed: null },
  { id: "c", price: 1, quantity: 1, placed: new Date(Number.NaN) },
];
/** The orders as the server holds them: with the total it sorts by, which the browser computes for the column. */
const servedOrders = orders.map((order: Order): Order & { readonly total: number } => ({
  ...order,
  total: order.price * order.quantity,
}));

const helper = createDataTableColumnHelper<Order>();
// `columns` keeps each column's own value type and gives the grid's column type, as in TanStack.
const orderColumns = helper.columns([
  helper.accessor("id", { header: "Id" }),
  helper.computed("total", { header: "Total", compute: (order: Order) => order.price * order.quantity }),
  helper.computed("placed", { header: "Placed", compute: (order: Order) => order.placed }),
  helper.computed("label", {
    header: "Label",
    compute: (order: Order) => order.id.toUpperCase(),
    render: (value: string, order: Order) => <strong>{`${value}-${order.id}`}</strong>,
  }),
  helper.template("actions", {
    header: "Actions",
    render: (order: Order) => <button type="button">{`Open ${order.id}`}</button>,
  }),
]);

type Record_ = Readonly<Record<string, GridDynamicValue>>;

const fields: readonly GridDynamicField[] = [
  { id: "name", label: "Name", kind: "text" },
  { id: "amount", label: "Amount", kind: "number" },
  { id: "due", label: "Due", kind: "date" },
  { id: "paid", label: "Paid", kind: "boolean" },
];

const records: readonly Record_[] = [
  { id: "1", name: "Ada", amount: 1234.5, due: Date.UTC(2027, 0, 2, 15, 30), paid: true },
  { id: "2", name: 42, amount: "n/a", due: Number.NaN, paid: false },
  { id: "3", name: null, amount: Number.POSITIVE_INFINITY, due: 9e15, paid: "yes" },
];

/** The texts of a body row's cells. */
function rowTexts(index: number): readonly string[] {
  const row = screen.getAllByRole("row").at(index + 1);
  return row === undefined
    ? []
    : within(row)
        .getAllByRole("cell")
        .map((cell) => cell.textContent);
}

/** Renders the dynamic records. */
function dynamicTable(timeZone?: string): React.JSX.Element {
  const columns = createDataTableColumnHelper<Record_>().dynamic(fields, readDynamicField, {
    labels: { yes: "Paid", no: "Owed" },
    ...(timeZone === undefined ? {} : { timeZone }),
  });
  return (
    <ServedDataTable rows={records} columns={columns} getRowId={(row: Record_) => String(row["id"])} aria-label="Invoices" />
  );
}

describe("DataTable helper columns", () => {
  it("shows computed and template columns, and sorts a computed column by the server's field of its id", async () => {
    const user = userEvent.setup();
    const { container } = render(
      <ServedDataTable
        rows={servedOrders}
        columns={orderColumns}
        getRowId={(order: Order) => order.id}
        aria-label="Orders"
        features={[sorting()]}
      />,
    );
    expect(rowTexts(0)).toEqual(["a", "12", "2027-01-01T00:00:00.000Z", "A-a", "Open a"]);
    expect(rowTexts(1)).toEqual(["b", "10", "", "B-b", "Open b"]);
    expect(rowTexts(2).at(2)).toBe("");
    expect(screen.getByRole("columnheader", { name: "Actions" })).not.toHaveAttribute("aria-sort");
    // TanStack sorts numbers descending first.
    await user.click(screen.getByRole("button", { name: "Total, Sort" }));
    expect(screen.getByRole("columnheader", { name: /^Total/u })).toHaveAttribute("aria-sort", "descending");
    await user.click(screen.getByRole("button", { name: "Total, Sort" }));
    expect(rowTexts(0).at(0)).toBe("c");
    expect(await accessibilityViolations(container)).toEqual([]);
  });

  it("writes dynamic values by kind, numbers at the end, a value of another kind as empty", () => {
    render(dynamicTable("UTC"));
    expect(rowTexts(0)).toEqual(["Ada", "1,234.5", "Jan 2, 2027, 3:30 PM", "Paid"]);
    expect(rowTexts(1)).toEqual(["42", "", "", "Owed"]);
    expect(rowTexts(2)).toEqual(["", "", "", ""]);
    expect(screen.getByRole("columnheader", { name: "Amount" })).toHaveClass("text-end");
    expect(screen.getAllByRole("cell").at(1)).toHaveClass("text-end");
    expect(screen.getAllByRole("cell").at(2)?.querySelector("time")).toHaveAttribute("datetime", "2027-01-02T15:30:00.000Z");
  });

  it("writes a date as ISO on the server and while hydrating, then in the viewer's time zone", async () => {
    const hydrated = await hydrateFromServer(dynamicTable("UTC"));
    expect(hydrated.html).toContain(">2027-01-02T15:30:00.000Z</time>");
    expect(hydrated.recoverable).toEqual([]);
    expect(hydrated.consoleErrors).toBe(0);
    expect(hydrated.host.querySelector("time")?.textContent).toBe("Jan 2, 2027, 3:30 PM");
    expect(await accessibilityViolations(hydrated.host)).toEqual([]);
    hydrated.unmount();
  });

  it("writes a date in the viewer's own language and zone, booleans in English, numbers in a chosen language", () => {
    render(<DataTableDateText value={0} />);
    expect(screen.getByText(/1970|1969/u).tagName).toBe("TIME");
    const columns = createDataTableColumnHelper<Record_>().dynamic(fields, readDynamicField, { locale: "de" });
    render(
      <ServedDataTable rows={records} columns={columns} getRowId={(row: Record_) => String(row["id"])} aria-label="Plain" />,
    );
    const table = screen.getByRole("table", { name: "Plain" });
    const first = within(table).getAllByRole("row").at(1);
    const cells =
      first === undefined
        ? []
        : within(first)
            .getAllByRole("cell")
            .map((cell) => cell.textContent);
    expect(cells.at(1)).toBe("1.234,5");
    expect(cells.at(2)).toMatch(/2027/u);
    expect(cells.at(3)).toBe("Yes");
    expect(within(table).getAllByRole("row").at(2)?.textContent).toContain("No");
  });

  it("leaves out the columns withAccess hides, top level and inside a group", () => {
    const columns = withAccess(
      helper.columns([
        helper.accessor("id", { header: "Id" }),
        helper.group({
          id: "money",
          header: "Money",
          columns: helper.columns([
            helper.accessor("price", { header: "Price" }),
            helper.accessor("quantity", { header: "Qty" }),
          ]),
        }),
        helper.computed("total", { header: "Total", compute: (order: Order) => order.price * order.quantity }),
      ]),
      (id: string) => id !== "total" && id !== "quantity",
    );
    render(<ServedDataTable rows={orders} columns={columns} getRowId={(order: Order) => order.id} aria-label="Orders" />);
    expect(screen.getAllByRole("columnheader").map((header) => header.textContent)).toEqual(["", "Money", "Id", "Price"]);
  });
});
