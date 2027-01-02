import type { GridFilterGroup, GridQuery } from "@repo/contracts";
import {
  createSelectionScope,
  setSelectionScopeRows,
  type DataTablePersistedPrefs,
  type DataTablePersistedPrefsPatch,
  type DataTableStorageAdapter,
  type SelectionScope,
} from "@repo/ui-kit-logic";
import { act, fireEvent, render, screen } from "@testing-library/react-native";
import EyeIcon from "lucide-react-native/icons/eye";
import * as React from "react";
import { AccessibilityInfo, Share, Text, type ViewInstance } from "react-native";

import { createFakeGridPort, deferred, fakeFailure, fakePage, type FakeResult } from "../../../test/fake-grid-port";
import type { DataTableExportFile } from "../../lib/data-table";
import { dataTableMatchKeyOf } from "../../lib/data-table-query";
import { SHEET_MOTION } from "../../lib/motion";
import {
  DataTable,
  dataTableCellVariants,
  dataTableUtilityCellVariants,
  type DataTableColumn,
  type DataTableFilter,
  type DataTableProps,
} from "../data-table";

interface Invoice {
  readonly id: string;
  readonly merchant: string;
  readonly status: string;
  readonly amount: number;
}

const INVOICES: readonly Invoice[] = [
  { id: "INV-001", merchant: "Acme Coffee", status: "paid", amount: 250 },
  { id: "INV-002", merchant: "Bayview Books", status: "unpaid", amount: 150 },
  { id: "INV-003", merchant: "Corner Bakery", status: "overdue", amount: 350 },
];

const COLUMNS: readonly DataTableColumn<Invoice>[] = [
  { id: "id", header: "Invoice", value: (row: Invoice): string => row.id },
  { id: "merchant", header: "Merchant", value: (row: Invoice): string => row.merchant },
  { id: "status", header: "Status", value: (row: Invoice): string => row.status },
  { id: "amount", header: "Amount", field: "amountSen", value: (row: Invoice): number => row.amount, align: "end" },
];

const STATUS_FILTER: readonly DataTableFilter[] = [
  {
    key: "status",
    label: "Status",
    options: [
      { value: "paid", label: "Paid" },
      { value: "unpaid", label: "Unpaid" },
      { value: "overdue", label: "Overdue" },
    ],
  },
];

function invoiceId(row: Invoice): string {
  return row.id;
}

/** Whether a row passes every status test of an `and` tree (the only filters these tests send). */
function matchesAll(group: GridFilterGroup, row: Invoice): boolean {
  return group.children.every((child): boolean =>
    child.kind === "group" ? matchesAll(child, row) : child.operator !== "eq" || row.status === child.value,
  );
}

/** The test's own stand-in for the server: an `eq` filter, a merchant search, one sort, and offset pages. */
function answer(query: GridQuery, rows: readonly Invoice[] = INVOICES): FakeResult<Invoice> {
  const needle = query.search.toLowerCase();
  const matching = rows.filter(
    (row): boolean => row.merchant.toLowerCase().includes(needle) && (query.filter === null || matchesAll(query.filter, row)),
  );
  const sort = query.sorting.at(0);
  if (sort?.field === "amountSen") {
    matching.sort((left, right): number => (sort.direction === "asc" ? left.amount - right.amount : right.amount - left.amount));
  }
  const { pagination } = query;
  const start = pagination.kind === "offset" ? pagination.pageIndex * pagination.pageSize : 0;
  return fakePage(matching.slice(start, start + pagination.pageSize), matching.length);
}

function table(
  port = createFakeGridPort<Invoice>((query) => answer(query)),
  overrides: Partial<DataTableProps<Invoice>> = {},
): React.JSX.Element {
  return <DataTable<Invoice> source={port} getRowId={invoiceId} columns={COLUMNS} testID="table" {...overrides} />;
}

/** Renders the table and lets its first load settle. */
async function show(
  overrides: Partial<DataTableProps<Invoice>> = {},
  port = createFakeGridPort<Invoice>((query) => answer(query)),
) {
  const view = await render(table(port, overrides));
  await settle();
  return { ...view, port };
}

/** The invoices shown, in order: each row's first cell. */
function shownInvoices(): string[] {
  return screen.queryAllByText(/^INV-\d+$/u).map((node): string => String(node.props.children));
}

/** Lets loads and menu animations finish. */
async function settle(ms: number = SHEET_MOTION.exit.duration): Promise<void> {
  await act(async (): Promise<void> => {
    jest.advanceTimersByTime(ms);
    await Promise.resolve();
  });
  await act(async (): Promise<void> => {
    await Promise.resolve();
  });
}

/** Opens a toolbar menu and picks one of its rows. */
async function choose(menu: RegExp, item: string | RegExp, role: "radio" | "checkbox" | "menuitem" = "radio"): Promise<void> {
  await fireEvent.press(screen.getByRole("button", { name: menu }));
  await fireEvent.press(screen.getByRole(role, { name: item }));
  await settle();
}

beforeEach((): void => {
  jest.useFakeTimers();
});

afterEach((): void => {
  jest.useRealTimers();
});

describe("DataTable layout", () => {
  it("lets data cells grow into the room the screen has left, while utility cells keep their width", () => {
    expect(dataTableCellVariants().split(" ")).toContain("grow");
    expect(dataTableUtilityCellVariants().split(" ")).not.toContain("grow");
  });
});

describe("DataTable", () => {
  it("shows a title, a header per column and a row per record the server answered", async () => {
    const { port } = await show({ title: "Invoices", description: "This month" });

    expect(screen.getByRole("header", { name: "Invoices" })).toBeOnTheScreen();
    expect(screen.getByText("This month")).toBeOnTheScreen();
    expect(screen.getByRole("button", { name: "Merchant" })).toBeOnTheScreen();
    expect(shownInvoices()).toEqual(["INV-001", "INV-002", "INV-003"]);
    expect(screen.getByText("Showing 1 to 3 of 3 results")).toBeOnTheScreen();
    expect(port.lastQuery()).toEqual({
      sorting: [],
      filter: null,
      search: "",
      pagination: { kind: "offset", pageIndex: 0, pageSize: 10 },
      grouping: [],
    });
  });

  it("draws a column's cell, and its value as text otherwise", async () => {
    const columns: readonly DataTableColumn<Invoice>[] = [
      ...COLUMNS.slice(0, 1),
      {
        id: "merchant",
        header: "Merchant",
        value: (row: Invoice): string => row.merchant,
        cell: (row: Invoice): React.JSX.Element => <Text>{`★ ${row.merchant}`}</Text>,
      },
    ];
    await show({ columns });

    expect(screen.getByText("★ Acme Coffee")).toBeOnTheScreen();
    expect(screen.getByText("INV-001")).toBeOnTheScreen();
  });

  it("sends the search once typing settles, from the first page, and clears it", async () => {
    const { port } = await show({ searchable: true, pageSize: 2 });
    await fireEvent.press(screen.getByRole("button", { name: "Go to next page" }));
    await settle();

    await fireEvent.changeText(screen.getByLabelText("Search rows"), " bak ");
    await settle(100);
    expect(port.lastQuery()?.search).toBe("");

    await settle(300);
    expect(port.lastQuery()).toEqual(
      expect.objectContaining({ search: "bak", pagination: { kind: "offset", pageIndex: 0, pageSize: 2 } }),
    );
    expect(shownInvoices()).toEqual(["INV-003"]);

    await fireEvent.press(screen.getByRole("button", { name: "Clear search" }));
    await settle(300);
    expect(shownInvoices()).toEqual(["INV-001", "INV-002"]);
  });

  it("searches at once without a debounce", async () => {
    await show({ searchable: true, searchDebounceMs: 0 });

    await fireEvent.changeText(screen.getByLabelText("Search rows"), "acme");
    await settle(0);

    expect(shownInvoices()).toEqual(["INV-001"]);
  });

  it("sends a filter's choice as an equality test, from the first page", async () => {
    const { port } = await show({ filters: STATUS_FILTER });

    await choose(/^Status: All/u, "Paid");

    expect(port.lastQuery()?.filter).toEqual({
      kind: "group",
      combinator: "and",
      children: [{ kind: "condition", field: "status", operator: "eq", value: "paid" }],
    });
    expect(shownInvoices()).toEqual(["INV-001"]);
    expect(screen.getByRole("button", { name: /^Status: Paid/u })).toBeOnTheScreen();
    await choose(/^Status: Paid/u, "All");
    expect(port.lastQuery()?.filter).toBeNull();
    expect(shownInvoices()).toHaveLength(INVOICES.length);
  });

  it("offers to clear the search and the filters when nothing matches", async () => {
    await show({ searchable: true, filters: STATUS_FILTER });

    await fireEvent.changeText(screen.getByLabelText("Search rows"), "zzz");
    await settle(300);

    expect(screen.getByText("No results found")).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole("button", { name: "Clear filters" }));
    await settle();
    expect(shownInvoices()).toHaveLength(INVOICES.length);
  });

  it("asks the server to sort by a header's field, says how, and alternates", async () => {
    const { port } = await show();

    await fireEvent.press(screen.getByRole("button", { name: "Amount" }));
    await settle();
    expect(port.lastQuery()?.sorting).toEqual([{ field: "amountSen", direction: "asc", nulls: "last" }]);
    expect(shownInvoices()).toEqual(["INV-002", "INV-001", "INV-003"]);
    expect(screen.getByRole("button", { name: "Amount, sorted ascending" })).toBeOnTheScreen();

    await fireEvent.press(screen.getByRole("button", { name: "Amount, sorted ascending" }));
    await settle();
    expect(shownInvoices()).toEqual(["INV-003", "INV-001", "INV-002"]);

    await fireEvent.press(screen.getByRole("button", { name: "Amount, sorted descending" }));
    await settle();
    expect(screen.getByRole("button", { name: "Amount, sorted ascending" })).toBeOnTheScreen();
  });

  it("returns to the server's own order on the third press with asc-desc-none", async () => {
    const { port } = await show({ sortCycle: "asc-desc-none" });

    await fireEvent.press(screen.getByRole("button", { name: "Amount" }));
    await fireEvent.press(screen.getByRole("button", { name: "Amount, sorted ascending" }));
    await fireEvent.press(screen.getByRole("button", { name: "Amount, sorted descending" }));
    await settle();

    expect(port.lastQuery()?.sorting).toEqual([]);
    expect(shownInvoices()).toEqual(["INV-001", "INV-002", "INV-003"]);
  });

  it("does not sort a column that turns sorting off", async () => {
    const columns = COLUMNS.map((column): DataTableColumn<Invoice> => ({ ...column, enableSorting: false }));
    await show({ columns });

    expect(screen.queryByRole("button", { name: "Amount" })).toBeNull();
    expect(screen.getByRole("header", { name: "Amount" })).toBeOnTheScreen();
  });

  it("asks for each page and a new page size", async () => {
    const { port } = await show({ pageSize: 2, pageSizeOptions: [2, 5] });

    expect(shownInvoices()).toEqual(["INV-001", "INV-002"]);
    await fireEvent.press(screen.getByRole("button", { name: "Go to next page" }));
    await settle();
    expect(port.lastQuery()?.pagination).toEqual({ kind: "offset", pageIndex: 1, pageSize: 2 });
    expect(shownInvoices()).toEqual(["INV-003"]);
    expect(screen.getByText("Showing 3 to 3 of 3 results")).toBeOnTheScreen();

    await choose(/^2 per page/u, "5 per page");
    expect(port.lastQuery()?.pagination).toEqual({ kind: "offset", pageIndex: 0, pageSize: 5 });
    expect(shownInvoices()).toHaveLength(INVOICES.length);
  });

  it("reads an infinite list page after page, by cursor, appended", async () => {
    const port = createFakeGridPort<Invoice>((query) => {
      const { pagination } = query;
      const cursor = pagination.kind === "cursor" ? pagination.cursor : null;
      return cursor === null ? fakePage(INVOICES.slice(0, 2), 3, "c1") : fakePage(INVOICES.slice(2), 3, null);
    });
    await show({ paging: "infinite", pageSize: 2 }, port);

    expect(port.lastQuery()?.pagination).toEqual({ kind: "cursor", cursor: null, pageSize: 2 });
    expect(screen.getByText("2 of 3 results")).toBeOnTheScreen();
    expect(screen.queryByRole("button", { name: "Go to next page" })).toBeNull();

    await fireEvent.press(screen.getByRole("button", { name: "Load more" }));
    await settle();

    expect(port.lastQuery()?.pagination).toEqual({ kind: "cursor", cursor: "c1", pageSize: 2 });
    expect(shownInvoices()).toEqual(["INV-001", "INV-002", "INV-003"]);
    expect(screen.queryByRole("button", { name: "Load more" })).toBeNull();
  });

  it("reads the next page when a virtualised infinite list reaches its end, and says it is on its way", async () => {
    const next = deferred<FakeResult<Invoice>>();
    const port = createFakeGridPort<Invoice>((query) => {
      const { pagination } = query;
      return pagination.kind === "cursor" && pagination.cursor === "c1" ? next.promise : fakePage(INVOICES.slice(0, 2), 3, "c1");
    });
    await show({ paging: "infinite", pageSize: 2, virtualizeRows: true }, port);

    await fireEvent(screen.getByTestId("data-table-rows"), "endReached");
    await settle();
    expect(screen.getByText("Loading more rows…")).toBeOnTheScreen();
    // A second end while the page is on its way asks nothing more.
    await fireEvent(screen.getByTestId("data-table-rows"), "endReached");
    expect(port.queries).toHaveLength(2);

    next.resolve(fakePage(INVOICES.slice(2), 3, null));
    await settle();
    expect(shownInvoices()).toEqual(["INV-001", "INV-002", "INV-003"]);
  });

  it("runs a row action on its row", async () => {
    const onPress = jest.fn<undefined, [Invoice]>();
    await show({ actions: [{ key: "view", label: "View", description: "Open the whole invoice", icon: EyeIcon, onPress }] });

    await choose(/^Open row menu, INV-002/u, "View, Open the whole invoice", "menuitem");

    expect(onPress).toHaveBeenCalledWith(INVOICES.at(1));
  });

  it("draws each menu entry on a coloured tile: its own tone, else the palette in menu order", async () => {
    await show({
      actions: [
        { key: "view", label: "View", description: "Open the whole invoice", icon: EyeIcon, onPress: jest.fn() },
        { key: "copy", label: "Duplicate", description: "Copy it as a draft", icon: EyeIcon, onPress: jest.fn() },
        { key: "void", label: "Void", description: "Cancel the invoice", icon: EyeIcon, tone: "destructive", onPress: jest.fn() },
      ],
    });

    await fireEvent.press(screen.getByRole("button", { name: /^Open row menu, INV-001/u }));

    const hidden = { includeHiddenElements: true };
    expect(screen.getByTestId("row-action-tile-blue", hidden)).toBeOnTheScreen();
    expect(screen.getByTestId("row-action-tile-violet", hidden)).toBeOnTheScreen();
    expect(screen.getByTestId("row-action-tile-destructive", hidden)).toBeOnTheScreen();
  });

  it("makes each row a button when rows press", async () => {
    const onRowPress = jest.fn<undefined, [Invoice]>();
    await show({ onRowPress });

    await fireEvent.press(screen.getByRole("button", { name: "INV-003" }));

    expect(onRowPress).toHaveBeenCalledWith(INVOICES.at(2));
  });

  it("edits a cell in place and tells the caller the typed value with its row", async () => {
    const onCellEdit = jest.fn<undefined, [number, string, string | number | boolean | null, Invoice]>();
    await show({ editable: true, editableColumns: ["amount"], onCellEdit });

    expect(screen.queryByRole("button", { name: "Acme Coffee" })).toBeNull();
    await fireEvent.press(screen.getByRole("button", { name: "150" }));
    const input = screen.getByDisplayValue("150");
    await fireEvent.changeText(input, "175");
    await fireEvent(input, "submitEditing");

    expect(onCellEdit).toHaveBeenCalledWith(1, "amount", 175, INVOICES.at(1));
  });

  it("tells nothing when an edit leaves the value as it was", async () => {
    const onCellEdit = jest.fn();
    await show({ editable: true, onCellEdit });

    await fireEvent.press(screen.getByRole("button", { name: "Acme Coffee" }));
    await fireEvent(screen.getByDisplayValue("Acme Coffee"), "blur");

    expect(onCellEdit).not.toHaveBeenCalled();
  });

  it("reorders rows with a handle's move actions", async () => {
    const onRowReorder = jest.fn<undefined, [number, number, Invoice[]]>();
    await show({ draggable: true, onRowReorder });

    await fireEvent(screen.getByLabelText("Reorder INV-001"), "accessibilityAction", { nativeEvent: { actionName: "down" } });

    expect(onRowReorder).toHaveBeenCalledWith(0, 1, [...INVOICES]);
  });

  it("keeps reordering with a column pinned: the handle leads the part of the row that moves", async () => {
    const onRowReorder = jest.fn<undefined, [number, number, Invoice[]]>();
    await show({ draggable: true, onRowReorder, enableColumnPinning: true });
    await choose(/^Columns/u, "Pin Invoice", "checkbox");

    await fireEvent(screen.getByLabelText("Reorder INV-001"), "accessibilityAction", { nativeEvent: { actionName: "down" } });

    expect(onRowReorder).toHaveBeenCalledWith(0, 1, [...INVOICES]);
  });

  it("draws no reorder handle in a virtualised body", async () => {
    await show({ draggable: true, virtualizeRows: true, maxHeight: 400 });

    expect(screen.queryByLabelText("Reorder INV-001")).toBeNull();
  });

  it("hides and pins columns, and remembers them with the sort and the page size", async () => {
    const saved: { current: DataTablePersistedPrefs } = { current: {} };
    const storage: DataTableStorageAdapter = {
      read: (): DataTablePersistedPrefs | null => saved.current,
      write: (_key: string, patch: DataTablePersistedPrefsPatch): void => {
        saved.current = { ...saved.current, ...patch };
      },
    };
    const options = {
      enableColumnVisibility: true,
      enableColumnPinning: true,
      persistKey: "invoices",
      storage,
      pageSizeOptions: [2, 10],
    };
    const { unmount } = await show(options);

    await choose(/^Columns/u, "Status", "checkbox");
    await choose(/^Columns/u, "Pin Invoice", "checkbox");
    await fireEvent.press(screen.getByRole("button", { name: "Amount" }));
    await choose(/^10 per page/u, "2 per page");
    expect(saved.current).toEqual(
      expect.objectContaining({
        columnVisibility: { status: false },
        columnPinning: { start: ["id"], end: [] },
        sorting: [{ id: "amount", desc: false }],
        pageSize: 2,
      }),
    );
    await unmount();

    const { port } = await show({ ...options, initialSorting: [{ id: "merchant", desc: true }] });
    expect(screen.queryByRole("button", { name: "Status" })).toBeNull();
    expect(port.lastQuery()).toEqual(
      expect.objectContaining({
        sorting: [{ field: "amountSen", direction: "asc", nulls: "last" }],
        pagination: { kind: "offset", pageIndex: 0, pageSize: 2 },
      }),
    );
  });

  it("starts from the initial sort when none is saved", async () => {
    const { port } = await show({ initialSorting: [{ id: "amount", desc: true }] });

    expect(port.lastQuery()?.sorting).toEqual([{ field: "amountSen", direction: "desc", nulls: "last" }]);
    expect(screen.getByRole("button", { name: "Amount, sorted descending" })).toBeOnTheScreen();
  });

  it("draws each row as a card, with its actions bound to it", async () => {
    const onPress = jest.fn<undefined, [Invoice]>();
    await show({
      actions: [{ key: "open", label: "Open", description: "See the whole invoice", onPress }],
      renderCard: (row: Invoice, actions): React.JSX.Element => (
        <Text onPress={actions.at(0)?.onPress}>{`Card ${row.merchant}`}</Text>
      ),
    });

    await fireEvent.press(screen.getByText("Card Corner Bakery"));

    expect(onPress).toHaveBeenCalledWith(INVOICES.at(2));
    expect(screen.queryByRole("button", { name: "Merchant" })).toBeNull();
  });

  it("puts a selection box before each card when rows select", async () => {
    await show({ checkbox: true, renderCard: (row: Invoice): React.JSX.Element => <Text>{row.merchant}</Text> });

    await fireEvent.press(screen.getByRole("checkbox", { name: "Select INV-001" }));

    expect(screen.getByText("1 row selected")).toBeOnTheScreen();
  });

  it("shows the caller's empty state with its action when there are no rows", async () => {
    const onPress = jest.fn();
    await show(
      {
        emptyState: { title: "No invoices yet", description: "Create one to start.", action: { label: "New invoice", onPress } },
      },
      createFakeGridPort<Invoice>(() => fakePage([])),
    );

    expect(screen.getByText("No invoices yet")).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole("button", { name: "New invoice" }));
    expect(onPress).toHaveBeenCalled();
  });

  it("shows its own empty state and a description without a title, and draws a missing value as nothing", async () => {
    const columns: readonly DataTableColumn<Invoice>[] = [...COLUMNS, { id: "note", header: "Note", value: (): null => null }];
    const { unmount } = await show(
      { description: "This month" },
      createFakeGridPort<Invoice>(() => fakePage([])),
    );
    expect(screen.getByText("No data available")).toBeOnTheScreen();
    expect(screen.getByText("This month")).toBeOnTheScreen();
    await unmount();

    await show({ columns });
    expect(screen.getByRole("button", { name: "Note" })).toBeOnTheScreen();
  });

  it("draws long lists through a virtualised body, without a pager", async () => {
    const many = Array.from({ length: 200 }, (_, index): Invoice => ({
      id: `INV-${String(index + 1)}`,
      merchant: "M",
      status: "paid",
      amount: index,
    }));
    await show(
      { pageSize: 200, virtualizeRows: true, maxHeight: 300 },
      createFakeGridPort<Invoice>((query) => answer(query, many)),
    );

    expect(shownInvoices().length).toBeLessThan(many.length);
    expect(screen.queryByText(/^Showing/u)).toBeNull();
  });

  it("lets a virtualised body without a maxHeight take its natural height", async () => {
    await show({ virtualizeRows: true });

    expect(shownInvoices()).toEqual(INVOICES.map((invoice): string => invoice.id));
    expect(screen.queryByText(/^Showing/u)).toBeNull();
  });

  it("forwards its ref and merges the caller's className", async () => {
    const ref = React.createRef<ViewInstance>();
    await render(
      <DataTable<Invoice>
        ref={ref}
        source={createFakeGridPort<Invoice>((query) => answer(query))}
        getRowId={invoiceId}
        columns={COLUMNS}
        className="mt-4"
        testID="table"
      />,
    );

    expect(ref.current).not.toBeNull();
    expect(screen.getByTestId("table")).toHaveProp("className", expect.stringContaining("mt-4"));
  });

  it("unpins a pinned column", async () => {
    await show({ enableColumnPinning: true });
    await choose(/^Columns/u, "Pin Invoice", "checkbox");
    await choose(/^Columns/u, "Pin Invoice", "checkbox");

    expect(screen.getAllByRole("button", { name: "Invoice" })).toHaveLength(1);
  });
});

describe("DataTable loading", () => {
  it("shows skeleton rows until the first page, then says how many rows match", async () => {
    const announce = jest.spyOn(AccessibilityInfo, "announceForAccessibility").mockImplementation((): void => undefined);
    const first = deferred<FakeResult<Invoice>>();
    await render(
      table(
        createFakeGridPort<Invoice>(() => first.promise),
        { skeletonRows: 2 },
      ),
    );

    expect(screen.getByLabelText("Loading table data")).toBeOnTheScreen();
    expect(shownInvoices()).toEqual([]);

    first.resolve(fakePage(INVOICES, 3));
    await settle();
    expect(shownInvoices()).toHaveLength(3);
    expect(announce).toHaveBeenLastCalledWith("Showing 3 results");
  });

  it("keeps the rows dimmed and busy while a newer page is on its way", async () => {
    const next = deferred<FakeResult<Invoice>>();
    const port = createFakeGridPort<Invoice>((query) => (query.sorting.length === 0 ? answer(query) : next.promise));
    await show({}, port);

    await fireEvent.press(screen.getByRole("button", { name: "Amount" }));
    await settle();

    expect(screen.getByTestId("table")).toHaveProp("accessibilityState", { busy: true });
    expect(shownInvoices()).toHaveLength(3);
    const sorted = port.lastQuery();
    next.resolve(sorted === undefined ? fakePage([]) : answer(sorted));
    await settle();
    expect(screen.getByTestId("table")).not.toHaveProp("accessibilityState");
  });

  it("shows an error with a retry when the first page fails, and announces it", async () => {
    const announce = jest.spyOn(AccessibilityInfo, "announceForAccessibility").mockImplementation((): void => undefined);
    let calls = 0;
    const port = createFakeGridPort<Invoice>((query) => {
      calls += 1;
      return calls === 1 ? fakeFailure("Could not load invoices.") : answer(query);
    });
    await render(table(port));
    await settle();

    expect(screen.getByText("Could not load invoices.")).toBeOnTheScreen();
    expect(announce).toHaveBeenLastCalledWith("Could not load invoices.");
    await fireEvent.press(screen.getByRole("button", { name: "Try again" }));
    await settle();
    expect(shownInvoices()).toHaveLength(3);
  });

  it("says the rows could not be loaded when the port gives no words", async () => {
    const announce = jest.spyOn(AccessibilityInfo, "announceForAccessibility").mockImplementation((): void => undefined);
    await show(
      {},
      createFakeGridPort<Invoice>(() => Promise.reject(new Error("boom"))),
    );

    expect(screen.getByText("The rows could not be loaded.")).toBeOnTheScreen();
    expect(announce).toHaveBeenLastCalledWith("The rows could not be loaded.");
  });

  it("keeps the rows when a later load fails, with a notice strip to try again", async () => {
    let fail = false;
    const port = createFakeGridPort<Invoice>((query) => (fail ? fakeFailure("Offline") : answer(query)));
    await show({}, port);

    fail = true;
    await fireEvent.press(screen.getByRole("button", { name: "Amount" }));
    await settle();
    expect(shownInvoices()).toHaveLength(3);
    expect(screen.getByText("Offline")).toBeOnTheScreen();

    fail = false;
    await fireEvent.press(screen.getByRole("button", { name: "Try again" }));
    await settle();
    expect(screen.queryByText("Offline")).toBeNull();
  });

  it("says a later failure without words in its own", async () => {
    let fail = false;
    const port = createFakeGridPort<Invoice>((query) => (fail ? Promise.reject(new Error("x")) : answer(query)));
    await show({}, port);

    fail = true;
    await fireEvent.press(screen.getByRole("button", { name: "Amount" }));
    await settle();

    expect(screen.getByText("The rows could not be loaded.")).toBeOnTheScreen();
  });
});

describe("DataTable selection", () => {
  it("ticks rows and a page, selects every matching row, and takes one back out", async () => {
    await show({ pageSize: 2, checkbox: true });

    await fireEvent.press(screen.getByRole("checkbox", { name: "Select INV-001" }));
    expect(screen.getByText("1 row selected")).toBeOnTheScreen();

    await fireEvent.press(screen.getByRole("checkbox", { name: "Select all" }));
    expect(screen.getByText("2 rows selected")).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole("button", { name: "Select all 3 rows" }));
    expect(screen.getByText("All 3 rows selected")).toBeOnTheScreen();

    await fireEvent.press(screen.getByRole("checkbox", { name: "Select INV-001" }));
    expect(screen.getByText("2 rows selected")).toBeOnTheScreen();

    await fireEvent.press(screen.getByRole("checkbox", { name: "Select all" }));
    await fireEvent.press(screen.getByRole("checkbox", { name: "Select all" }));
    expect(screen.getByText("1 row selected")).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole("button", { name: "Clear" }));
    expect(screen.queryByText(/selected$/u)).toBeNull();
  });

  it("says every matching row is selected when the server does not count", async () => {
    await show(
      { pageSize: 2, checkbox: true },
      createFakeGridPort<Invoice>(() => fakePage(INVOICES.slice(0, 2), null)),
    );

    await fireEvent.press(screen.getByRole("checkbox", { name: "Select all" }));

    expect(screen.getByText("2 rows selected")).toBeOnTheScreen();
  });

  it("keeps a selection the caller controls, and starts a new one when the rows matched change", async () => {
    const onSelectionChange = jest.fn<undefined, [SelectionScope]>();
    function Controlled(): React.JSX.Element {
      const [selection, setSelection] = React.useState<SelectionScope | undefined>(undefined);
      const handle = React.useCallback((next: SelectionScope): void => {
        onSelectionChange(next);
        setSelection(next);
      }, []);
      return table(PORT, { checkbox: true, searchable: true, selection, onSelectionChange: handle });
    }
    const PORT = createFakeGridPort<Invoice>((query) => answer(query));
    await render(<Controlled />);
    await settle();

    await fireEvent.press(screen.getByRole("checkbox", { name: "Select INV-002" }));
    expect(onSelectionChange).toHaveBeenLastCalledWith(expect.objectContaining({ kind: "explicit", ids: new Set(["INV-002"]) }));
    expect(screen.getByText("1 row selected")).toBeOnTheScreen();

    await fireEvent.changeText(screen.getByLabelText("Search rows"), "b");
    await settle(300);
    expect(onSelectionChange).toHaveBeenLastCalledWith(expect.objectContaining({ kind: "explicit", ids: new Set() }));
    expect(screen.queryByText(/selected$/u)).toBeNull();
  });

  it("runs a bulk action on ticked rows at once, across pages, and clears them", async () => {
    const onClick = jest.fn<undefined, [Invoice[], { readonly selectAllPages: boolean; readonly totalMatchingRows: number }]>();
    await show({ pageSize: 2, checkbox: { bulkActions: [{ key: "remind", label: "Send reminder", onClick }] } });

    await fireEvent.press(screen.getByRole("checkbox", { name: "Select INV-001" }));
    await fireEvent.press(screen.getByRole("button", { name: "Go to next page" }));
    await settle();
    await fireEvent.press(screen.getByRole("checkbox", { name: "Select INV-003" }));
    await fireEvent.press(screen.getByRole("button", { name: "Send reminder" }));
    await settle();

    expect(onClick).toHaveBeenCalledWith([INVOICES.at(0), INVOICES.at(2)], { selectAllPages: false, totalMatchingRows: 2 });
    expect(screen.queryByText(/selected$/u)).toBeNull();
  });

  it("asks before a bulk action reaches every matching row, with the count", async () => {
    const onClick = jest.fn<undefined, [Invoice[], { readonly selectAllPages: boolean; readonly totalMatchingRows: number }]>();
    await show({ pageSize: 2, checkbox: { bulkActions: [{ key: "remind", label: "Send reminder", onClick }] } });
    await fireEvent.press(screen.getByRole("checkbox", { name: "Select all" }));
    await fireEvent.press(screen.getByRole("button", { name: "Select all 3 rows" }));

    await fireEvent.press(screen.getByRole("button", { name: "Send reminder" }));
    await settle();
    expect(screen.getByText("Send reminder 3 rows?")).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole("button", { name: "Cancel" }));
    await settle();
    expect(onClick).not.toHaveBeenCalled();

    await fireEvent.press(screen.getByRole("button", { name: "Send reminder" }));
    await settle();
    await fireEvent.press(screen.getByRole("button", { name: "Send reminder 3 rows" }));
    await settle();
    expect(onClick).toHaveBeenCalledWith([INVOICES.at(0), INVOICES.at(1)], { selectAllPages: true, totalMatchingRows: 3 });
  });

  it("asks before a destructive delete of every matching row, and deletes ticked rows at once", async () => {
    const onDeleteAll = jest.fn<undefined, [Invoice[]]>();
    await show({ checkbox: { onDeleteAll }, pageSize: 2 });

    await fireEvent.press(screen.getByRole("checkbox", { name: "Select INV-002" }));
    await fireEvent.press(screen.getByRole("button", { name: "Delete selected" }));
    await settle();
    expect(onDeleteAll).toHaveBeenCalledWith([INVOICES.at(1)], expect.objectContaining({ selectAllPages: false }));

    await fireEvent.press(screen.getByRole("checkbox", { name: "Select all" }));
    await fireEvent.press(screen.getByRole("button", { name: "Select all 3 rows" }));
    await fireEvent.press(screen.getByRole("button", { name: "Delete selected" }));
    await settle();
    expect(screen.getByText("Delete selected 3 rows?")).toBeOnTheScreen();
  });
});

describe("DataTable export", () => {
  const CHECKBOX = { exportFilename: "invoices", exportableColumns: ["id", "amount"] };

  it("exports the ticked rows, or the page without a server export", async () => {
    const exporter = jest.fn<Promise<void>, [DataTableExportFile]>().mockResolvedValue(undefined);
    await show({ exporter, checkbox: { ...CHECKBOX, export: ["csv", "json", "pdf"] } });

    expect(screen.queryByRole("menuitem", { name: /PDF/u })).toBeNull();
    await choose(/^Export/u, /^CSV/u, "menuitem");
    expect(exporter).toHaveBeenLastCalledWith(
      expect.objectContaining({ filename: "invoices.csv", text: "﻿id,amount\r\nINV-001,250\r\nINV-002,150\r\nINV-003,350" }),
    );

    await fireEvent.press(screen.getByRole("checkbox", { name: "Select INV-003" }));
    await choose(/^Export/u, /^JSON/u, "menuitem");
    const [lastFile] = exporter.mock.lastCall ?? [];
    expect(JSON.parse(lastFile?.text ?? "")).toEqual([{ id: "INV-003", amount: 350 }]);
  });

  it("asks the server export for every matching row, less the ones taken out", async () => {
    const exporter = jest.fn<Promise<void>, [DataTableExportFile]>().mockResolvedValue(undefined);
    const serverExport = jest.fn().mockResolvedValue({ kind: "rows", rows: INVOICES });
    await show({
      exporter,
      serverExport,
      filters: STATUS_FILTER,
      checkbox: { ...CHECKBOX, export: ["csv", "json"] },
      pageSize: 2,
    });
    await fireEvent.press(screen.getByRole("button", { name: "Amount" }));
    await settle();

    await choose(/^Export/u, /^CSV/u, "menuitem");
    expect(serverExport).toHaveBeenLastCalledWith(
      expect.objectContaining({
        format: "csv",
        query: { sorting: [{ field: "amountSen", direction: "asc", nulls: "last" }], filter: null, search: "" },
        excludedIds: [],
        fields: ["id", "amountSen"],
        fileName: "invoices",
      }),
    );
    expect(exporter).toHaveBeenLastCalledWith(expect.objectContaining({ text: expect.stringContaining("INV-003,350") }));

    await fireEvent.press(screen.getByRole("checkbox", { name: "Select all" }));
    await fireEvent.press(screen.getByRole("button", { name: "Select all 3 rows" }));
    await fireEvent.press(screen.getByRole("checkbox", { name: "Select INV-001" }));
    await choose(/^Export/u, /^JSON/u, "menuitem");
    expect(serverExport).toHaveBeenLastCalledWith(expect.objectContaining({ format: "json", excludedIds: ["INV-001"] }));
  });

  it("hands on a file the server export made, and names it by the title", async () => {
    const exporter = jest.fn<Promise<void>, [DataTableExportFile]>().mockResolvedValue(undefined);
    const file: DataTableExportFile = { format: "csv", filename: "all.csv", mimeType: "text/csv", text: "id\r\nINV-001" };
    await show({
      title: "Invoices",
      exporter,
      serverExport: jest.fn().mockResolvedValue({ kind: "file", file }),
      checkbox: { export: ["csv"] },
    });

    await choose(/^Export/u, /^CSV/u, "menuitem");

    expect(exporter).toHaveBeenLastCalledWith(file);
  });

  it("says when an export could not be made, until dismissed", async () => {
    const serverExport = jest.fn().mockRejectedValue(new Error("offline"));
    await show({ serverExport, checkbox: { export: ["csv"] } });

    await choose(/^Export/u, /^CSV/u, "menuitem");
    expect(screen.getByText("The export could not be made. Try again.")).toBeOnTheScreen();

    await fireEvent.press(screen.getByRole("button", { name: "Dismiss" }));
    expect(screen.queryByText("The export could not be made. Try again.")).toBeNull();
  });

  it("shares an export through the system share sheet by default", async () => {
    const share = jest.spyOn(Share, "share").mockResolvedValue({ action: Share.sharedAction, activityType: undefined });
    await show({ title: "Invoices", checkbox: { export: true } });

    await choose(/^Export/u, /^Spreadsheet/u, "menuitem");

    const shared = JSON.stringify(share.mock.lastCall);
    expect(shared).toContain('"title":"Invoices.xls"');
    expect(shared).toContain("<Workbook");
  });
});

describe("DataTable with the caller's filter", () => {
  const PAID: GridFilterGroup = {
    kind: "group",
    combinator: "and",
    children: [{ kind: "condition", field: "status", operator: "eq", value: "paid" }],
  };

  it("joins it to the choices, goes back to page one when it changes, and keeps it through Clear filters", async () => {
    const port = createFakeGridPort<Invoice>((query) => answer(query));
    const props = { pageSize: 2, filters: STATUS_FILTER, searchable: true, checkbox: true };
    const { rerender } = await show(props, port);
    await fireEvent.press(screen.getByRole("button", { name: "Go to next page" }));
    await settle();
    await fireEvent.press(screen.getByRole("checkbox", { name: "Select INV-003" }));

    await rerender(table(port, { ...props, filter: PAID }));
    await settle();
    expect(port.lastQuery()).toEqual(
      expect.objectContaining({ filter: PAID, pagination: { kind: "offset", pageIndex: 0, pageSize: 2 } }),
    );
    expect(shownInvoices()).toEqual(["INV-001"]);
    expect(screen.queryByText(/selected$/u)).toBeNull();

    await choose(/^Status: All/u, "Unpaid");
    expect(port.lastQuery()?.filter).toEqual({
      kind: "group",
      combinator: "and",
      children: [{ kind: "condition", field: "status", operator: "eq", value: "unpaid" }, PAID],
    });
    expect(screen.getByText("No results found")).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole("button", { name: "Clear filters" }));
    await settle();
    expect(port.lastQuery()?.filter).toEqual(PAID);
  });
});

describe("DataTable selection the caller holds", () => {
  const KEY = dataTableMatchKeyOf({
    sorting: [],
    filter: null,
    search: "",
    pagination: { kind: "offset", pageIndex: 0, pageSize: 10 },
    grouping: [],
  });

  it("gives a bulk action only the picked rows the table has seen", async () => {
    const onClick = jest.fn();
    const selection = setSelectionScopeRows(createSelectionScope(KEY), ["INV-001", "INV-404"], true);
    await show({ selection, checkbox: { bulkActions: [{ key: "remind", label: "Send reminder", onClick }] } });

    await fireEvent.press(screen.getByRole("button", { name: "Send reminder" }));
    await settle();

    expect(onClick).toHaveBeenCalledWith([INVOICES.at(0)], { selectAllPages: false, totalMatchingRows: 2 });
  });

  it("counts every matching row of an uncounted query by the rows it holds, and runs a confirmed action once", async () => {
    const onClick = jest.fn();
    const selection: SelectionScope = { kind: "all-matching", queryKey: KEY, excluded: new Set(), total: null };
    await show(
      { selection, checkbox: { bulkActions: [{ key: "remind", label: "Send reminder", onClick }] } },
      createFakeGridPort<Invoice>(() => fakePage(INVOICES, null)),
    );
    expect(screen.getByText("All 3 rows selected")).toBeOnTheScreen();

    await fireEvent.press(screen.getByRole("button", { name: "Send reminder" }));
    await settle();
    const confirm = screen.getByRole("button", { name: "Send reminder 3 rows" });
    await fireEvent.press(confirm);
    await fireEvent.press(confirm);
    await settle();

    expect(onClick).toHaveBeenCalledTimes(1);
  });

  it("exports an empty value for a column it does not have", async () => {
    const exporter = jest.fn<Promise<void>, [DataTableExportFile]>().mockResolvedValue(undefined);
    await show({ exporter, checkbox: { export: ["csv"], exportableColumns: ["id", "ghost"] } });

    await choose(/^Export/u, /^CSV/u, "menuitem");

    expect(exporter).toHaveBeenLastCalledWith(expect.objectContaining({ text: expect.stringContaining("INV-001,") }));
  });
});

describe("DataTable telling its query", () => {
  it("tells each new query once, and not again when only the callback is new", async () => {
    const told = jest.fn<undefined, [GridQuery]>();
    const port = createFakeGridPort<Invoice>((query) => answer(query));
    const props = { pageSize: 2, filters: STATUS_FILTER };
    const { rerender } = await show({ ...props, onQueryChange: (query: GridQuery): void => told(query) }, port);
    expect(told).toHaveBeenCalledTimes(1);
    expect(told).toHaveBeenLastCalledWith(port.lastQuery());

    await rerender(table(port, { ...props, onQueryChange: (query: GridQuery): void => told(query) }));
    await settle();
    expect(told).toHaveBeenCalledTimes(1);

    await fireEvent.press(screen.getByRole("button", { name: "Go to next page" }));
    await settle();
    await choose(/^Status: All/u, "Paid");
    expect(told).toHaveBeenCalledTimes(3);
    expect(told).toHaveBeenLastCalledWith(
      expect.objectContaining({
        filter: {
          kind: "group",
          combinator: "and",
          children: [{ kind: "condition", field: "status", operator: "eq", value: "paid" }],
        },
        pagination: { kind: "offset", pageIndex: 0, pageSize: 2 },
      }),
    );
  });
});
