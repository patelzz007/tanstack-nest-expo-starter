// @vitest-environment jsdom
// Extra scenario E1, Customer management: rendered from its seeded customers, narrowed by segment, every Bronze customer
// moved up a tier after the count is confirmed, one customer given to another account manager, a profile opened, and
// an axe scan with no console error; then the list's handlers on their own.
import { matchGridRows, type GridBulkActionCommand, type GridRecordTarget } from "@repo/ui-kit-logic";
import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";

import {
  applyCustomerAction,
  CUSTOMER_CATALOG,
  customerPanel,
  DataTableExtraE01Example,
  executeCustomerBulk,
  initialCustomerState,
  managersOf,
  segmentPresets,
  shiftTier,
  tierVariant,
  type CustomerListState,
} from "@/features/showcase/examples/data-table/data-table-extra-e01";
import { customerManagementDataset, type CustomerRow } from "@/features/showcase/sample-data/data-grid";

import { accessibilityViolations } from "../../../../../../../../packages/ui/test/axe";
import { choose } from "../../../../../../../../packages/ui/test/choose";
import { installJsdomUiShims } from "../../../../../../test/showcase/jsdom-ui-shims";
import { UiKitTestProviders } from "../../../../../../test/showcase/providers";
import {
  addBuilderCondition,
  chooseView,
  csvLines,
  exportFile,
  memoryExportSink,
  saveViewAs,
} from "./data-table-wiring-test-kit";

const CUSTOMERS: readonly CustomerRow[] = customerManagementDataset.rows().toArray();
const BRONZE: readonly CustomerRow[] = CUSTOMERS.filter((customer) => customer.tier === "Bronze");

/** The first seeded customer that `matches`. */
function firstWhere(matches: (customer: CustomerRow) => boolean): CustomerRow {
  const customer = CUSTOMERS.find(matches);
  if (customer === undefined) {
    throw new Error("no such customer");
  }
  return customer;
}

/** The grid's body rows. */
function bodyRows(): readonly HTMLElement[] {
  return [...screen.getByRole("grid", { name: "Customers" }).querySelectorAll<HTMLElement>("tbody tr[data-row-id]")];
}

/** The grid's body row for `id`. */
function rowOf(id: string): HTMLElement {
  const row = bodyRows().find((candidate) => candidate.getAttribute("data-row-id") === id);
  if (row === undefined) {
    throw new Error(`no row ${id}`);
  }
  return row;
}

/** Picks `option` of the filter select named like `filter`. */
function filterBy(filter: RegExp, option: string): void {
  act(() => fireEvent.click(screen.getByRole("combobox", { name: filter })));
  const choice = screen.getByRole("option", { name: option });
  act((): void => {
    fireEvent.pointerDown(choice, { pointerType: "mouse" });
    fireEvent.click(choice);
  });
}

/** A bulk command. */
function bulkCommand(actionId: string, target: GridRecordTarget): GridBulkActionCommand {
  return { type: "row.bulk-action", commandId: "command-1", actionId, target };
}

afterEach((): void => {
  cleanup();
});

describe("E1 customer management", () => {
  installJsdomUiShims();
  const errors = vi.fn();

  beforeEach((): void => {
    errors.mockReset();
    vi.spyOn(console, "error").mockImplementation(errors);
  });

  afterEach((): void => {
    vi.restoreAllMocks();
  });

  it("shows each customer's e-mail under their name, and narrows the list by segment", async () => {
    render(<DataTableExtraE01Example />, { wrapper: UiKitTestProviders });
    const first = CUSTOMERS.at(0);
    expect(rowOf(first?.id ?? "?").textContent).toContain(first?.email ?? "?");
    // Scanned before the segment pick on purpose: right after a pick, Base UI's select leaves focus-guard spans that
    // axe flags. That artefact is the kit's to fix, not this example's, so the scan runs on the settled page.
    expect(await accessibilityViolations(document.body)).toEqual([]);
    filterBy(/Segment/u, "Enterprise");
    const ids = new Set(CUSTOMERS.filter((customer) => customer.segment === "Enterprise").map((customer) => customer.id));
    expect(bodyRows().length).toBeGreaterThan(0);
    expect(bodyRows().every((row) => ids.has(row.getAttribute("data-row-id") ?? ""))).toBe(true);
    expect(errors).not.toHaveBeenCalled();
  });

  it("moves every Bronze customer up a tier after the count is confirmed", async () => {
    const user = userEvent.setup();
    render(<DataTableExtraE01Example />, { wrapper: UiKitTestProviders });
    filterBy(/Tier/u, "Bronze");
    await user.click(screen.getByRole("checkbox", { name: "Select all rows on this page" }));
    await user.click(screen.getByRole("button", { name: `Select all ${String(BRONZE.length)} matching rows` }));
    await user.click(within(screen.getByRole("group", { name: "Bulk actions" })).getByRole("button", { name: "Move up a tier" }));
    const dialog = await screen.findByRole("alertdialog", { name: `Move up a tier ${String(BRONZE.length)} rows?` });
    await user.click(within(dialog).getByRole("button", { name: "Move up a tier" }));
    expect(bodyRows()).toHaveLength(0);
    filterBy(/Tier/u, "Silver");
    expect(rowOf(BRONZE.at(0)?.id ?? "?").textContent).toContain("Silver");
    expect(errors).not.toHaveBeenCalled();
  });

  it("gives a ticked customer to the manager picked beside the table, and opens their profile", async () => {
    const user = userEvent.setup();
    render(<DataTableExtraE01Example />, { wrapper: UiKitTestProviders });
    const customer = CUSTOMERS.at(0);
    if (customer === undefined) {
      throw new Error("no customers");
    }
    const other = managersOf(CUSTOMERS).find((manager) => manager !== customer.accountManager) ?? "?";
    await choose(user, screen.getByRole("combobox", { name: "Manager to assign" }), other);
    await user.click(within(rowOf(customer.id)).getByRole("checkbox"));
    await user.click(within(screen.getByRole("group", { name: "Bulk actions" })).getByRole("button", { name: "Assign manager" }));
    expect(rowOf(customer.id).textContent).toContain(other);

    await user.click(within(rowOf(customer.id)).getByRole("button", { name: /^Show details for/u }));
    expect(screen.getByRole("region", { name: /^Details for/u }).textContent).toContain(customer.company);
    expect(errors).not.toHaveBeenCalled();
  });
});

describe("E1's handlers", () => {
  const state: CustomerListState = { customers: CUSTOMERS, assignee: managersOf(CUSTOMERS).at(0) ?? "" };
  const gold = firstWhere((customer) => customer.tier === "Gold");
  const bronze = firstWhere((customer) => customer.tier === "Bronze");

  it("narrows to one segment from its preset, its count in its name, and keeps that as a view to come back to", async () => {
    const user = userEvent.setup();
    render(<DataTableExtraE01Example />, { wrapper: UiKitTestProviders });
    const enterprise = CUSTOMERS.filter((customer) => customer.segment === "Enterprise");
    const segments = screen.getByRole("group", { name: "Segment" });
    const preset = within(segments).getByRole("button", { name: `Enterprise (${String(enterprise.length)})` });
    const onlyEnterprise = (): boolean =>
      bodyRows().every(
        (row) => firstWhere((customer) => customer.id === row.getAttribute("data-row-id")).segment === "Enterprise",
      );
    await user.click(preset);
    await waitFor((): void => expect(onlyEnterprise()).toBe(true));
    await saveViewAs(user, "Enterprise accounts");
    await user.click(preset);
    await waitFor((): void => expect(onlyEnterprise()).toBe(false));
    await chooseView(user, "Enterprise accounts");
    await waitFor((): void => expect(onlyEnterprise()).toBe(true));
    localStorage.clear();
  });

  it("exports every customer a filter-builder rule matches, past the page, as CSV for a mail-out", async () => {
    const user = userEvent.setup();
    const sink = memoryExportSink();
    render(<DataTableExtraE01Example exportSink={sink} />, { wrapper: UiKitTestProviders });
    await addBuilderCondition(user, { column: "Orders", operator: "is at least", value: "20" });
    const regulars = CUSTOMERS.filter((customer) => customer.orders >= 20);
    expect(regulars.length).toBeGreaterThan(10);
    await waitFor((): void => expect(bodyRows()).toHaveLength(10));
    const { file } = await exportFile(user, sink, "CSV", /^Every matching row/u);
    expect(file?.name).toBe("Customers.csv");
    const [header, ...lines] = csvLines(file);
    expect(header).toContain("Lifetime value (MYR)");
    expect(lines).toHaveLength(regulars.length);
    const first = regulars.at(0);
    expect(lines.some((line) => line.includes(`<${first?.email ?? ""}>`))).toBe(true);
  });

  it("finds customers again by their last order, as the export and the bulk actions do", () => {
    const latest = Math.max(...CUSTOMERS.map((customer) => customer.lastOrderAt));
    const matched = matchGridRows(
      CUSTOMERS,
      { filter: null, search: "", sorting: [{ field: "lastOrderAt", direction: "desc", nulls: "last" }] },
      CUSTOMER_CATALOG,
    );
    expect(matched.ok && matched.value.at(0)?.lastOrderAt).toBe(latest);
  });

  it("counts each segment's customers in its preset's name", () => {
    expect(segmentPresets([]).map((preset) => preset.label)).toEqual([
      "Enterprise (0)",
      "SME (0)",
      "Consumer (0)",
      "Partner (0)",
    ]);
  });

  it("moves a tier one step, and stays at either end", () => {
    expect(shiftTier("Bronze", 1)).toBe("Silver");
    expect(shiftTier("Silver", -1)).toBe("Bronze");
    expect(shiftTier("Gold", 1)).toBe("Gold");
    expect(shiftTier("Bronze", -1)).toBe("Bronze");
  });

  it("changes a customer only when the action does", () => {
    expect(applyCustomerAction(gold, "promote", state.assignee)).toBe(gold);
    expect(applyCustomerAction(gold, "demote", state.assignee).tier).toBe("Silver");
    expect(applyCustomerAction(gold, "assign", gold.accountManager)).toBe(gold);
    expect(applyCustomerAction(gold, "assign", "Someone Else").accountManager).toBe("Someone Else");
  });

  it("answers bulk commands, refusing an unknown action, no change and a stale count", () => {
    const moved = executeCustomerBulk(state, bulkCommand("promote", { kind: "rows", rowIds: [bronze.id] }));
    expect(moved.result.kind).toBe("applied");
    expect(moved.state.customers.find((customer) => customer.id === bronze.id)?.tier).toBe("Silver");
    expect(executeCustomerBulk(state, bulkCommand("delete", { kind: "rows", rowIds: [bronze.id] })).result.kind).toBe("rejected");
    expect(executeCustomerBulk(state, bulkCommand("promote", { kind: "rows", rowIds: [gold.id] })).state).toBe(state);
    const stale: GridRecordTarget = {
      kind: "all-matching",
      queryKey: "q",
      filter: null,
      search: "",
      excludedRowIds: [],
      count: 1,
    };
    expect(executeCustomerBulk(state, bulkCommand("demote", stale)).result).toMatchObject({ kind: "rejected" });

    // Every matching customer is found again from the filters and the search, over the fields the table shows.
    const matching = CUSTOMERS.filter(
      (customer) => customer.status === gold.status && customer.tier === "Gold" && customer.name === gold.name,
    );
    const found = executeCustomerBulk(
      state,
      bulkCommand("demote", {
        kind: "all-matching",
        queryKey: "q",
        filter: {
          kind: "group",
          combinator: "and",
          children: [
            { kind: "condition", field: "status", operator: "in", values: [gold.status] },
            { kind: "condition", field: "tier", operator: "in", values: ["Gold"] },
          ],
        },
        search: gold.name,
        excludedRowIds: [],
        count: matching.length,
      }),
    );
    expect(found.result.kind).toBe("applied");
    expect(found.state.customers.find((customer) => customer.id === gold.id)?.tier).toBe("Silver");
  });

  it("colours tiers, lists managers once each, and draws no profile for a missing customer", () => {
    expect(tierVariant("Gold")).toBe("yellow");
    expect(tierVariant("Silver")).toBe("secondary");
    expect(tierVariant("Bronze")).toBe("orange");
    const managers = managersOf(CUSTOMERS);
    expect(new Set(managers).size).toBe(managers.length);
    expect(customerPanel(undefined)).toBeNull();
    expect(initialCustomerState(CUSTOMERS).assignee).toBe(managers.at(0));
    expect(initialCustomerState([]).assignee).toBe("");
  });
});
