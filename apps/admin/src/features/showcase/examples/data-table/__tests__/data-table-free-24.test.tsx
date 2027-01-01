// @vitest-environment jsdom
import { createSelectionScope, gridRejected, selectAllMatchingInScope, toggleSelectionScopeRow } from "@repo/ui-kit-logic";
import { fireEvent, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vite-plus/test";

import {
  actionMessage,
  actOnMember,
  balanceFooterText,
  DataTableFree24Example,
  formatBalanceTotal,
  memberWrites,
  tickedMatch,
  writeMember,
} from "../data-table-free-24";
import { STORED_MEMBERS } from "./data-table-free-fixtures";
import { expectAccessible, renderServed, rowIds, watchFreeExamples } from "./data-table-free-harness";
import { renderOver, settle, storedApi } from "./data-table-scenario-api";

const TABLE = "Member balances";
const BY_NAME = STORED_MEMBERS.toSorted((left, right): number => left.name.localeCompare(right.name, "en"));
const FIRST = BY_NAME.at(0);
const SECOND = BY_NAME.at(1);

/** The footer's definition of `term`, such as "Total balance". */
function footerValue(term: string): string {
  const found = screen.getByText(term, { selector: "dt" }).nextElementSibling;
  return found?.textContent ?? "";
}

describe("free example 24, footer totals with row actions and selection", () => {
  watchFreeExamples();

  it("offers an Export menu of CSV and Excel, which opens the chosen format's dialog", async () => {
    const user = userEvent.setup();
    const { asked } = await renderServed(DataTableFree24Example, TABLE);
    expect(asked.at(0)?.datasetId).toBe("team-members");
    await user.click(screen.getByRole("button", { name: "Export" }));
    const menu = await screen.findByRole("menu");
    expect(
      within(menu)
        .getAllByRole("menuitem")
        .map((item): string => item.textContent),
    ).toEqual(["CSV", "Excel (XLSX)"]);
    await user.click(within(menu).getByRole("menuitem", { name: "CSV" }));
    expect(await screen.findByRole("dialog", { name: "Export as CSV" })).toBeDefined();
  });

  it("writes an exact total, and the ticked rows' total, from the API's sums", () => {
    expect(formatBalanceTotal([1, 2])).toBe("RM 0.03");
    expect(formatBalanceTotal([])).toBe("RM 0.00");
    expect(balanceFooterText(new Map([["balance:sum", 350]]), new Map([["balance:sum", 100]]))).toEqual({
      total: "RM 3.50",
      selected: "RM 1.00",
    });
    expect(balanceFooterText(new Map(), null)).toEqual({ total: "RM 0.00", selected: null });
    expect(balanceFooterText(new Map(), new Map()).selected).toBe("RM 0.00");
  });

  it("asks the API for the ticked members: by id, or every match but the unticked", () => {
    const match = { filter: null, search: "ann" };
    expect(tickedMatch(match, createSelectionScope(""))).toBeNull();
    expect(tickedMatch(match, toggleSelectionScopeRow(createSelectionScope(""), "a"))).toEqual({
      search: "ann",
      filter: { kind: "group", combinator: "and", children: [{ kind: "condition", field: "id", operator: "in", values: ["a"] }] },
    });
    const all = selectAllMatchingInScope(createSelectionScope(""), { total: 3, loadedRowCount: 3 });
    expect(tickedMatch(match, all)).toEqual(match);
    expect(tickedMatch(match, toggleSelectionScopeRow(all, "b"))?.filter?.children).toEqual([
      { kind: "condition", field: "id", operator: "notIn", values: ["b"] },
    ]);
  });

  it("says what each action did, removes and restores on the API, and leaves a row of something else", async () => {
    const member = STORED_MEMBERS.at(0);
    if (member === undefined) throw new Error("no member");
    expect(actionMessage(member, "view")).toBe(`Opened ${member.name}'s profile.`);
    expect(actionMessage(member, "remind")).toBe(`Reminder sent to ${member.name}.`);
    expect(actionMessage(member, "remove")).toBe(`${member.name} was removed from the directory.`);
    expect(actionMessage(member, "restore")).toBe(`${member.name} is back in the directory.`);
    expect(memberWrites({ type: "remove-member", commandId: "c", rowId: "a" })).toEqual([
      { kind: "remove", datasetId: "team-members", rowId: "a", version: null },
    ]);
    expect(memberWrites({ type: "restore-member", commandId: "c", rowId: "a" })).toEqual([
      { kind: "restore", datasetId: "team-members", rowId: "a" },
    ]);
    const onDone = vi.fn();
    const refused = { execute: async () => Promise.resolve(gridRejected("c", "gone")) };
    await writeMember(refused, "remove-member", member, onDone);
    expect(onDone).not.toHaveBeenCalled();
    actOnMember(refused, onDone, { original: { id: "not a member" } }, "view");
    expect(onDone).not.toHaveBeenCalled();
  });

  it("totals every member under the table, and the ticked ones beside it", async () => {
    if (FIRST === undefined || SECOND === undefined) throw new Error("too few members");
    await renderServed(DataTableFree24Example, TABLE);
    expect(rowIds(TABLE)).toEqual(BY_NAME.slice(0, 5).map((member): string => member.id));
    expect(footerValue("Total balance")).toBe(formatBalanceTotal(STORED_MEMBERS.map((member): number => member.balance)));
    expect(screen.queryByText("Selected", { selector: "dt" })).toBeNull();
    fireEvent.click(screen.getByRole("checkbox", { name: `Select row ${FIRST.name}` }));
    fireEvent.click(screen.getByRole("checkbox", { name: `Select row ${SECOND.name}` }));
    await settle((): void => {
      expect(footerValue("Selected")).toBe(formatBalanceTotal([FIRST.balance, SECOND.balance]));
    });
    await expectAccessible();
  });

  it("removes a member on the API from the row menu, the total follows, and Undo puts them back", async () => {
    if (FIRST === undefined) throw new Error("no member");
    const api = storedApi("team-members");
    await renderOver(api, <DataTableFree24Example />);
    fireEvent.click(screen.getByRole("button", { name: `Actions for ${FIRST.name}` }));
    fireEvent.click(await screen.findByRole("menuitem", { name: "Remove" }));
    expect(await screen.findByText(`${FIRST.name} was removed from the directory.`)).toBeDefined();
    const rest = STORED_MEMBERS.filter((member): boolean => member.id !== FIRST.id);
    await settle((): void => {
      expect(rowIds(TABLE)).not.toContain(FIRST.id);
      expect(footerValue("Total balance")).toBe(formatBalanceTotal(rest.map((member): number => member.balance)));
    });
    fireEvent.click(screen.getByRole("button", { name: "Undo" }));
    expect(await screen.findByText(`${FIRST.name} is back in the directory.`)).toBeDefined();
    await settle((): void => {
      expect(rowIds(TABLE)).toContain(FIRST.id);
    });
    expect(screen.queryByRole("button", { name: "Undo" })).toBeNull();
  });

  it("sends a reminder and opens a profile from the row menu", async () => {
    if (FIRST === undefined) throw new Error("no member");
    await renderServed(DataTableFree24Example, TABLE);
    fireEvent.click(screen.getByRole("button", { name: `Actions for ${FIRST.name}` }));
    fireEvent.click(await screen.findByRole("menuitem", { name: "Send reminder" }));
    expect(await screen.findByText(`Reminder sent to ${FIRST.name}.`)).toBeDefined();
    expect(rowIds(TABLE)).toContain(FIRST.id);
    fireEvent.click(screen.getByRole("button", { name: `Actions for ${FIRST.name}` }));
    fireEvent.click(await screen.findByRole("menuitem", { name: "View profile" }));
    expect(await screen.findByText(`Opened ${FIRST.name}'s profile.`)).toBeDefined();
  });
});
