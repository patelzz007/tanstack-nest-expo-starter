// @vitest-environment jsdom
import { createSelectionScope, toggleSelectionScopeRow } from "@repo/ui-kit-logic";
import { fireEvent, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vite-plus/test";

import { actionMessage, balanceFooterText, DataTableFree24Example, formatBalanceTotal, rowBalances } from "../data-table-free-24";
import { STORED_MEMBERS } from "./data-table-free-fixtures";
import { expectAccessible, renderServed, rowIds, watchFreeExamples } from "./data-table-free-harness";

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

  it("writes an exact total, and the ticked rows' total", async () => {
    expect(formatBalanceTotal([1, 2])).toBe("RM 0.03");
    expect(formatBalanceTotal([])).toBe("RM 0.00");
    expect(rowBalances([{ original: { id: "a", balance: 5 } }, { original: { id: "b", balance: 0.5 } }])).toEqual([
      { id: "a", balance: 5 },
    ]);
    const selection = toggleSelectionScopeRow(createSelectionScope(""), "a");
    expect(
      balanceFooterText(
        [
          { id: "a", balance: 100 },
          { id: "b", balance: 250 },
        ],
        selection,
      ),
    ).toEqual({
      total: "RM 3.50",
      selected: "RM 1.00",
    });
    expect(balanceFooterText([{ id: "a", balance: 100 }], createSelectionScope("")).selected).toBeNull();
  });

  it("says what each action did", async () => {
    const member = STORED_MEMBERS.at(0);
    if (member === undefined) throw new Error("no member");
    expect(actionMessage(STORED_MEMBERS, "view", member.id)).toBe(`Opened ${member.name}'s profile.`);
    expect(actionMessage(STORED_MEMBERS, "remind", member.id)).toBe(`Reminder sent to ${member.name}.`);
    expect(actionMessage(STORED_MEMBERS, "remove", member.id)).toBe(`${member.name} was removed from the directory.`);
    expect(actionMessage(STORED_MEMBERS, "view", "MEM-9999")).toBe("");
  });

  it("totals every member under the table, and the ticked ones beside it", async () => {
    if (FIRST === undefined || SECOND === undefined) throw new Error("too few members");
    await renderServed(DataTableFree24Example, TABLE);
    expect(rowIds(TABLE)).toEqual(BY_NAME.slice(0, 5).map((member): string => member.id));
    expect(footerValue("Total balance")).toBe(formatBalanceTotal(STORED_MEMBERS.map((member): number => member.balance)));
    expect(screen.queryByText("Selected", { selector: "dt" })).toBeNull();
    fireEvent.click(screen.getByRole("checkbox", { name: `Select row ${FIRST.name}` }));
    fireEvent.click(screen.getByRole("checkbox", { name: `Select row ${SECOND.name}` }));
    expect(footerValue("Selected")).toBe(formatBalanceTotal([FIRST.balance, SECOND.balance]));
    await expectAccessible();
  });

  it("removes a member from the row menu, and the total follows", async () => {
    if (FIRST === undefined) throw new Error("no member");
    await renderServed(DataTableFree24Example, TABLE);
    fireEvent.click(screen.getByRole("button", { name: `Actions for ${FIRST.name}` }));
    fireEvent.click(await screen.findByRole("menuitem", { name: "Remove" }));
    expect(await screen.findByText(`${FIRST.name} was removed from the directory.`)).toBeDefined();
    expect(rowIds(TABLE)).not.toContain(FIRST.id);
    const rest = STORED_MEMBERS.filter((member): boolean => member.id !== FIRST.id);
    expect(footerValue("Total balance")).toBe(formatBalanceTotal(rest.map((member): number => member.balance)));
  });

  it("sends a reminder from the row menu", async () => {
    if (FIRST === undefined) throw new Error("no member");
    await renderServed(DataTableFree24Example, TABLE);
    fireEvent.click(screen.getByRole("button", { name: `Actions for ${FIRST.name}` }));
    fireEvent.click(await screen.findByRole("menuitem", { name: "Send reminder" }));
    expect(await screen.findByText(`Reminder sent to ${FIRST.name}.`)).toBeDefined();
    expect(rowIds(TABLE)).toContain(FIRST.id);
  });
});
