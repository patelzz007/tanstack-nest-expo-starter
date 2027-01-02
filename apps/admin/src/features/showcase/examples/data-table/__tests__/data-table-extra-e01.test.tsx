// @vitest-environment jsdom
// Extra scenario E1, Customer management, over the API's stored customers: narrowed by segment on the server, every
// Bronze customer moved up a tier after the count is confirmed (the API finds them and is sent each change), one
// customer given to another account manager, a profile opened, presets counted by the API, and every match exported;
// then the list's pure parts on their own.
import { type CustomerRow, CustomerRowSchema } from "@repo/contracts/showcase";
import type { GridBulkActionCommand } from "@repo/ui-kit-logic";
import { act, cleanup, fireEvent, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type * as React from "react";
import { afterEach, describe, expect, it } from "vite-plus/test";

import {
  CUSTOMERS_DATASET,
  customerChangeOf,
  uniformCustomerChange,
  customerPanel,
  DataTableExtraE01Example,
  managersOf,
  planCustomerBulk,
  segmentPresets,
  shiftTier,
  tierVariant,
} from "@/features/showcase/examples/data-table/data-table-extra-e01";

import { choose } from "../../../../../../../../packages/ui/test/choose";
import { type ServedDataset, servedDataset, storedRows } from "./data-table-extra-fixtures";
import {
  bodyRows,
  expectAccessible,
  lastQuery,
  type RenderedFree,
  renderServed,
  rowIds,
  watchFreeExamples,
} from "./data-table-free-harness";
import {
  addBuilderCondition,
  chooseView,
  csvLines,
  exportFile,
  type MemoryExportSink,
  memoryExportSink,
  saveViewAs,
} from "./data-table-wiring-test-kit";

const CUSTOMERS: readonly CustomerRow[] = storedRows(CUSTOMERS_DATASET, CustomerRowSchema);
const BRONZE: readonly CustomerRow[] = CUSTOMERS.filter((customer) => customer.tier === "Bronze");
const TABLE = "Customers";

/** The stored customer `id`. */
function customerById(id: string): CustomerRow {
  const customer = CUSTOMERS.find((each) => each.id === id);
  if (customer === undefined) throw new Error(`no customer ${id}`);
  return customer;
}

/** The body row for `id`. */
function rowOf(id: string): HTMLElement {
  const row = bodyRows(TABLE).find((candidate) => candidate.dataset["rowId"] === id);
  if (row === undefined) throw new Error(`no row ${id}`);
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

/** Renders E1 over the stored customers, changes kept. */
async function renderE1(
  exportSink: MemoryExportSink = memoryExportSink(),
): Promise<RenderedFree & { readonly api: ServedDataset }> {
  const api = servedDataset(CUSTOMERS_DATASET);
  const rendered = await renderServed(
    (): React.JSX.Element => <DataTableExtraE01Example exportSink={exportSink} />,
    TABLE,
    api.answer,
    api.answers,
  );
  // The table starts again once the API has counted the segments; a test acts after that.
  await screen.findByRole("button", { name: /^Enterprise \(\d+\)$/u });
  await waitFor((): void => {
    expect(bodyRows(TABLE).length).toBeGreaterThan(0);
  });
  return { ...rendered, api };
}

/** A bulk command. */
function bulkCommand(actionId: string): GridBulkActionCommand {
  return { type: "row.bulk-action", commandId: "command-1", actionId, target: { kind: "rows", rowIds: [] } };
}

afterEach((): void => {
  cleanup();
});

describe("E1 customer management", () => {
  watchFreeExamples();

  it("shows each customer's e-mail under their name, and asks the API for one segment", async () => {
    const { asked } = await renderE1();
    const first = customerById(rowIds(TABLE).at(0) ?? "?");
    expect(rowOf(first.id).textContent).toContain(first.email);
    // Scanned before the segment pick on purpose: right after a pick, Base UI's select leaves focus-guard spans that
    // axe flags. That artefact is the kit's to fix, not this example's, so the scan runs on the settled page.
    await expectAccessible();
    filterBy(/Segment/u, "Enterprise");
    await waitFor((): void => {
      expect(JSON.stringify(lastQuery(asked)?.filter)).toContain("Enterprise");
    });
    await waitFor((): void => {
      expect(rowIds(TABLE).every((id) => customerById(id).segment === "Enterprise")).toBe(true);
    });
  });

  it("moves every Bronze customer up a tier after the count is confirmed, through the API", async () => {
    const user = userEvent.setup();
    const { changes, api } = await renderE1();
    filterBy(/Tier/u, "Bronze");
    await waitFor((): void => {
      expect(rowIds(TABLE).every((id) => customerById(id).tier === "Bronze")).toBe(true);
    });
    await user.click(screen.getByRole("checkbox", { name: "Select all rows on this page" }));
    await user.click(await screen.findByRole("button", { name: `Select all ${String(BRONZE.length)} matching rows` }));
    await user.click(within(screen.getByRole("group", { name: "Bulk actions" })).getByRole("button", { name: "Move up a tier" }));
    const dialog = await screen.findByRole("alertdialog", { name: `Move up a tier ${String(BRONZE.length)} rows?` });
    await user.click(within(dialog).getByRole("button", { name: "Move up a tier" }));
    await waitFor((): void => {
      expect(changes).toHaveLength(BRONZE.length);
    });
    expect(changes.every(({ change }) => change.changes["tier"] === "Silver" && change.version === null)).toBe(true);
    expect(new Set(changes.map(({ rowId }) => rowId))).toEqual(new Set(BRONZE.map((customer) => customer.id)));
    expect(api.rows().some((row) => row["tier"] === "Bronze")).toBe(false);
    await waitFor((): void => {
      expect(bodyRows(TABLE)).toHaveLength(0);
    });
  });

  it("gives a ticked customer to the manager picked beside the table, and opens their profile", async () => {
    const user = userEvent.setup();
    const { api } = await renderE1();
    const customer = customerById(rowIds(TABLE).at(0) ?? "?");
    const trigger = screen.getByRole("combobox", { name: "Manager to assign" });
    await waitFor((): void => {
      expect(trigger.textContent).not.toBe("");
    });
    const other = CUSTOMERS.map((each) => each.accountManager).find((manager) => manager !== customer.accountManager) ?? "?";
    await choose(user, trigger, other);
    await user.click(within(rowOf(customer.id)).getByRole("checkbox"));
    await user.click(within(screen.getByRole("group", { name: "Bulk actions" })).getByRole("button", { name: "Assign manager" }));
    await waitFor((): void => {
      const picked = {
        filter: {
          kind: "group",
          combinator: "and",
          children: [{ kind: "condition", field: "id", operator: "in", values: [customer.id] }],
        },
        search: "",
      };
      expect(api.matching.at(0)?.change).toEqual({
        match: picked,
        confirmed: { match: picked, count: 1 },
        changes: { accountManager: other },
      });
    });
    await waitFor((): void => {
      expect(rowOf(customer.id).textContent).toContain(other);
    });
    await user.click(within(rowOf(customer.id)).getByRole("button", { name: /^Show details for/u }));
    expect(screen.getByRole("region", { name: /^Details for/u }).textContent).toContain(customer.company);
  });

  it("names each segment's preset with the API's count, and keeps a preset as a view to come back to", async () => {
    const user = userEvent.setup();
    await renderE1();
    const enterprise = CUSTOMERS.filter((customer) => customer.segment === "Enterprise");
    const segments = screen.getByRole("group", { name: "Segment" });
    const preset = await within(segments).findByRole("button", { name: `Enterprise (${String(enterprise.length)})` });
    const onlyEnterprise = (): boolean => rowIds(TABLE).every((id) => customerById(id).segment === "Enterprise");
    await user.click(preset);
    await waitFor((): void => expect(onlyEnterprise()).toBe(true));
    await saveViewAs(user, "Enterprise accounts");
    await user.click(within(segments).getByRole("button", { name: `Enterprise (${String(enterprise.length)})` }));
    await waitFor((): void => expect(onlyEnterprise()).toBe(false));
    await chooseView(user, "Enterprise accounts");
    await waitFor((): void => expect(onlyEnterprise()).toBe(true));
    localStorage.clear();
  });

  it("exports every customer a filter-builder rule matches, read from the API past the page, as CSV", async () => {
    const user = userEvent.setup();
    const sink = memoryExportSink();
    await renderE1(sink);
    await addBuilderCondition(user, { column: "Orders", operator: "is at least", value: "20" });
    const regulars = CUSTOMERS.filter((customer) => customer.orders >= 20);
    expect(regulars.length).toBeGreaterThan(10);
    await waitFor((): void => expect(bodyRows(TABLE)).toHaveLength(10));
    const { file } = await exportFile(user, sink, "CSV", /^Every matching row/u);
    expect(file?.name).toBe("Customers.csv");
    const [header, ...lines] = csvLines(file);
    expect(header).toContain("Lifetime value (MYR)");
    expect(lines).toHaveLength(regulars.length);
    expect(lines.some((line) => line.includes(`<${regulars.at(0)?.email ?? ""}>`))).toBe(true);
  });
});

describe("E1's pure parts", () => {
  const gold = CUSTOMERS.find((customer) => customer.tier === "Gold") ?? CUSTOMERS.at(0);
  const bronze = BRONZE.at(0);

  it("moves a tier one step, and stays at either end", () => {
    expect(shiftTier("Bronze", 1)).toBe("Silver");
    expect(shiftTier("Silver", -1)).toBe("Bronze");
    expect(shiftTier("Gold", 1)).toBe("Gold");
    expect(shiftTier("Bronze", -1)).toBe("Bronze");
  });

  it("changes a customer only when the action does", () => {
    if (gold === undefined) throw new Error("no customers");
    expect(customerChangeOf(gold, "promote")).toBeNull();
    expect(customerChangeOf(gold, "demote")).toEqual({ tier: "Silver" });
    expect(customerChangeOf(gold, "assign")).toBeNull();
    expect(uniformCustomerChange(bulkCommand("assign"), "Someone Else")).toEqual({
      where: null,
      changes: { accountManager: "Someone Else" },
    });
    expect(uniformCustomerChange(bulkCommand("promote"), "Someone Else")).toBeNull();
  });

  it("plans a bulk action's changes, refusing an unknown action and one that changes nobody", () => {
    if (gold === undefined || bronze === undefined) throw new Error("no customers");
    expect(planCustomerBulk([bronze], bulkCommand("promote"))).toEqual({
      ok: true,
      changes: [{ datasetId: CUSTOMERS_DATASET, rowId: bronze.id, changes: { tier: "Silver" }, version: null }],
    });
    expect(planCustomerBulk([bronze], bulkCommand("delete"))).toMatchObject({ ok: false });
    expect(planCustomerBulk([gold], bulkCommand("promote"))).toEqual({
      ok: false,
      reason: "None of these customers would change.",
    });
  });

  it("counts segments and lists managers from the API's counts, colours tiers, and draws no profile for another row", () => {
    expect(segmentPresets(new Map()).map((preset) => preset.label)).toEqual(["Enterprise", "SME", "Consumer", "Partner"]);
    expect(segmentPresets(new Map([["segment", [{ value: "SME", count: 3 }]]])).map((preset) => preset.label)).toEqual([
      "Enterprise (0)",
      "SME (3)",
      "Consumer (0)",
      "Partner (0)",
    ]);
    const counts = new Map([
      [
        "accountManager",
        [
          { value: "Zed", count: 2 },
          { value: "Amy", count: 1 },
        ],
      ],
    ]);
    expect(managersOf(counts)).toEqual(["Amy", "Zed"]);
    expect(tierVariant("Gold")).toBe("yellow");
    expect(tierVariant("Silver")).toBe("secondary");
    expect(tierVariant("Bronze")).toBe("orange");
    expect(customerPanel({ id: "not a customer" })).toBeNull();
  });
});
