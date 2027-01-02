// The table's less-travelled paths: a failing bulk action or exporter, the facet counts and their failures, edits
// saved through the command port and refused, a row action without an icon, a columns menu without pinning, a table
// without columns, and an own selection reset by a new filter.
import type { GridFacetRequest, GridFacets } from "@repo/contracts";
import {
  gridConflict,
  gridRejected,
  type GridCommandResult,
  type GridFacetPort,
  type GridTransactionCommand,
} from "@repo/ui-kit-logic";
import { act, fireEvent, render, screen } from "@testing-library/react-native";

import {
  createFakeCommandPort,
  createFakeFacetPort,
  createFakeGridPort,
  fakePage,
  type FakeGridPort,
} from "../../../test/fake-grid-port";
import type { DataTableExportFile } from "../../lib/data-table";
import { SHEET_MOTION } from "../../lib/motion";
import { DataTable, type DataTableColumn, type DataTableFilter, type DataTableProps } from "../data-table";

interface Invoice {
  readonly id: string;
  readonly merchant: string;
  readonly status: string;
}

const INVOICES: readonly Invoice[] = [
  { id: "INV-001", merchant: "Acme Coffee", status: "paid" },
  { id: "INV-002", merchant: "Bayview Books", status: "unpaid" },
];

const COLUMNS: readonly DataTableColumn<Invoice>[] = [
  { id: "id", header: "Invoice", value: (row: Invoice): string => row.id },
  { id: "merchant", header: "Merchant", field: "merchantName", value: (row: Invoice): string => row.merchant },
];

const STATUS_FILTER: readonly DataTableFilter[] = [
  {
    key: "status",
    label: "Status",
    options: [
      { value: "paid", label: "Paid" },
      { value: "unpaid", label: "Unpaid" },
    ],
  },
];

function invoiceId(row: Invoice): string {
  return row.id;
}

/** Every invoice, whatever the query asks. */
function everyInvoice(): FakeGridPort<Invoice> {
  return createFakeGridPort<Invoice>(() => fakePage(INVOICES));
}

async function show(overrides: Partial<DataTableProps<Invoice>> = {}, port: FakeGridPort<Invoice> = everyInvoice()) {
  const view = await render(<DataTable<Invoice> source={port} getRowId={invoiceId} columns={COLUMNS} {...overrides} />);
  await settle();
  return { ...view, port };
}

async function settle(): Promise<void> {
  await act(async (): Promise<void> => {
    jest.advanceTimersByTime(SHEET_MOTION.exit.duration);
    await Promise.resolve();
  });
  await act(async (): Promise<void> => {
    await Promise.resolve();
  });
}

/** Edits the merchant of the first row to `text`. */
async function editMerchant(text: string): Promise<void> {
  await fireEvent.press(screen.getByRole("button", { name: "Acme Coffee" }));
  const input = screen.getByDisplayValue("Acme Coffee");
  await fireEvent.changeText(input, text);
  await fireEvent(input, "submitEditing");
  await settle();
}

beforeEach((): void => {
  jest.useFakeTimers();
});

afterEach((): void => {
  jest.useRealTimers();
});

describe("DataTable edges", () => {
  it("keeps the selection when a bulk action fails, so it can be retried", async () => {
    const onClick = jest.fn((): Promise<void> => Promise.reject(new Error("offline")));
    await show({ checkbox: { bulkActions: [{ key: "remind", label: "Send reminder", onClick }] } });

    await fireEvent.press(screen.getByRole("checkbox", { name: "Select INV-001" }));
    await fireEvent.press(screen.getByRole("button", { name: "Send reminder" }));
    await settle();

    expect(onClick).toHaveBeenCalledTimes(1);
    expect(screen.getByText("1 row selected")).toBeOnTheScreen();
  });

  it("leaves a failed exporter (a dismissed share sheet) to the exporter", async () => {
    const exporter = jest.fn((_file: DataTableExportFile): Promise<void> => Promise.reject(new Error("dismissed")));
    await show({ exporter, checkbox: { export: ["csv"] } });

    await fireEvent.press(screen.getByRole("button", { name: /^Export/u }));
    await fireEvent.press(screen.getByRole("menuitem", { name: /^CSV/u }));
    await settle();

    expect(exporter).toHaveBeenCalledTimes(1);
    expect(screen.queryByText("The export could not be made. Try again.")).toBeNull();
  });

  it("runs a row action that has no icon", async () => {
    const onPress = jest.fn<undefined, [Invoice]>();
    await show({ actions: [{ key: "view", label: "View", description: "Open the invoice", onPress }] });

    await fireEvent.press(screen.getByRole("button", { name: /^Open row menu, INV-002/u }));
    await fireEvent.press(screen.getByRole("menuitem", { name: "View, Open the invoice" }));
    await settle();

    expect(onPress).toHaveBeenCalledWith(INVOICES.at(1));
  });

  it("offers only hiding in the columns menu when pinning is off", async () => {
    await show({ enableColumnVisibility: true });

    await fireEvent.press(screen.getByRole("button", { name: /^Columns/u }));

    expect(screen.getByRole("checkbox", { name: "Merchant" })).toBeOnTheScreen();
    expect(screen.queryByRole("checkbox", { name: "Pin Merchant" })).toBeNull();
  });

  it("names each row by its id when the table has no columns", async () => {
    await show({ columns: [], checkbox: {} });

    expect(screen.getByRole("checkbox", { name: "Select INV-001" })).toBeOnTheScreen();
  });

  it("starts its own selection again when a filter changes the rows matched", async () => {
    await show({ checkbox: true, filters: STATUS_FILTER });
    await fireEvent.press(screen.getByRole("checkbox", { name: "Select INV-001" }));
    expect(screen.getByText("1 row selected")).toBeOnTheScreen();

    await fireEvent.press(screen.getByRole("button", { name: /^Status: All/u }));
    await fireEvent.press(screen.getByRole("radio", { name: "Paid" }));
    await settle();

    expect(screen.queryByText(/selected$/u)).toBeNull();
  });
});

describe("DataTable facets", () => {
  it("counts each option among the matching rows, zero for one the server did not list", async () => {
    const facets = createFakeFacetPort((request: GridFacetRequest) => ({
      facets: [{ field: request.fields.at(0) ?? "", values: [{ value: "paid", count: 3 }], otherCount: 0 }],
    }));
    await show({ facets, filters: STATUS_FILTER, searchable: true });

    expect(facets.requests.at(-1)).toEqual({ match: { filter: null, search: "" }, fields: ["status"] });
    await fireEvent.press(screen.getByRole("button", { name: /^Status: All/u }));

    expect(screen.getByRole("radio", { name: "Paid (3)" })).toBeOnTheScreen();
    expect(screen.getByRole("radio", { name: "Unpaid (0)" })).toBeOnTheScreen();
  });

  it("asks no new counts for a new sort, and leaves the options bare when counting fails", async () => {
    const failed: GridFacetPort = {
      facets: async () => ({ ok: false, error: { code: "unavailable", message: "Down" } }),
    };
    const rejected = createFakeFacetPort((): Promise<GridFacets> => Promise.reject(new Error("boom")));
    const { unmount } = await show({ facets: failed, filters: STATUS_FILTER });
    await fireEvent.press(screen.getByRole("button", { name: /^Status: All/u }));
    expect(screen.getByRole("radio", { name: "Paid" })).toBeOnTheScreen();
    await unmount();

    await show({ facets: rejected, filters: STATUS_FILTER });
    await fireEvent.press(screen.getByRole("button", { name: "Merchant" }));
    await settle();
    expect(rejected.requests).toHaveLength(1);
  });

  it("drops the counts of a request that was superseded", async () => {
    let answer: (value: GridFacets) => void = (): void => undefined;
    const facets = createFakeFacetPort(
      (): Promise<GridFacets> =>
        new Promise((resolve): void => {
          answer = resolve;
        }),
    );
    const { unmount } = await show({ facets, filters: STATUS_FILTER });
    await unmount();

    answer({ facets: [] });
    await settle();
    expect(facets.requests).toHaveLength(1);
  });
});

describe("DataTable edits through the command port", () => {
  it("saves an edit as one set-cells transaction on the column's field, with the caller's ids", async () => {
    const commands = createFakeCommandPort();
    const onCellEdit = jest.fn();
    await show({ editable: true, commands, onCellEdit, ids: { next: (): string => "edit-1" } });

    await editMerchant("Acme Tea");

    expect(onCellEdit).toHaveBeenCalledWith(0, "merchant", "Acme Tea", INVOICES.at(0));
    expect(commands.commands).toEqual([
      {
        type: "grid-transaction",
        commandId: "edit-1",
        // A table edit is its set-cells command; only a sheet adds the cells its formulas worked out.
        changes: [],
        transaction: {
          id: "edit-1",
          origin: "edit",
          commands: [{ type: "set-cells", cells: [{ rowId: "INV-001", columnId: "merchantName", value: "Acme Tea" }] }],
        },
      },
    ]);
    expect(screen.queryByText(/Could not save/u)).toBeNull();
  });

  it("numbers its own command ids when the caller gives none", async () => {
    const commands = createFakeCommandPort();
    await show({ editable: true, commands });

    await editMerchant("One");
    await editMerchant("Two");

    const ids = commands.commands.map((command: GridTransactionCommand): string => command.commandId);
    expect(ids).toHaveLength(2);
    expect(ids.at(0)).toMatch(/-1$/u);
    expect(ids.at(1)).toMatch(/-2$/u);
  });

  it.each([
    [
      "refused",
      (command: GridTransactionCommand): Promise<GridCommandResult> => Promise.resolve(gridRejected(command.commandId, "No")),
    ],
    [
      "in conflict",
      (command: GridTransactionCommand): Promise<GridCommandResult> => Promise.resolve(gridConflict(command.commandId, [])),
    ],
    ["thrown", (): Promise<GridCommandResult> => Promise.reject(new Error("offline"))],
  ])("says an edit %s was not saved, and reads the row again", async (_case, respond) => {
    const commands = createFakeCommandPort(respond);
    const { port } = await show({ editable: true, commands });
    const loads = port.queries.length;

    await editMerchant("Acme Tea");

    expect(screen.getByText("Could not save Merchant. The old value is back.")).toBeOnTheScreen();
    expect(port.queries.length).toBeGreaterThan(loads);
    await fireEvent.press(screen.getByRole("button", { name: "Dismiss" }));
    expect(screen.queryByText(/Could not save/u)).toBeNull();
  });
});
