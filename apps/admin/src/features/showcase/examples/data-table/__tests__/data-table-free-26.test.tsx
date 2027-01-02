// @vitest-environment jsdom
import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vite-plus/test";

import { DataTableFree26Example } from "../data-table-free-26";
import { STORED_MEMBERS } from "./data-table-free-fixtures";
import { expectAccessible, renderServed, rowIds, watchFreeExamples } from "./data-table-free-harness";

const TABLE = "Column aggregates";

/** The text of the footer's aggregate `aggregator` in the column `columnId`. */
function footerAggregate(columnId: string, aggregator: string): string {
  const value = document.querySelector(
    `tfoot [data-column-id="${columnId}"] [data-slot="aggregate-value"][data-aggregator="${aggregator}"]`,
  );
  return value?.lastElementChild?.textContent ?? "";
}

describe("free example 26, column aggregates", () => {
  watchFreeExamples();

  it("offers an Export menu of CSV and Excel, which opens the chosen format's dialog", async () => {
    const user = userEvent.setup();
    const { analyses } = await renderServed(DataTableFree26Example, TABLE);
    expect(analyses.at(0)?.datasetId).toBe("team-members");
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

  it("opens largest balance first, with each numeric column's average and range in the footer", async () => {
    await renderServed(DataTableFree26Example, TABLE);
    const byBalance = STORED_MEMBERS.toSorted((left, right): number => right.balance - left.balance);
    // The API sends the first 50 members; the footer aggregates every member.
    expect(rowIds(TABLE)).toEqual(byBalance.slice(0, 50).map((member): string => member.id));
    const transactions = STORED_MEMBERS.map((member): number => member.transactions);
    expect(footerAggregate("transactions", "min")).toBe(Math.min(...transactions).toLocaleString("en-MY"));
    expect(footerAggregate("transactions", "max")).toBe(Math.max(...transactions).toLocaleString("en-MY"));
    const average = transactions.reduce((sum, count): number => sum + count, 0) / transactions.length;
    expect(footerAggregate("transactions", "average")).toBe(Math.round(average).toLocaleString("en-MY"));
    const lowest = byBalance.at(-1);
    expect(footerAggregate("balance", "min")).toBe(
      lowest === undefined ? "" : `RM ${(lowest.balance / 100).toLocaleString("en-MY", { minimumFractionDigits: 2 })}`,
    );
    expect(document.querySelector("tfoot")?.textContent).toContain("All members");
    // The kit bounds the rows to 400 px, and the sticky total row hides the rows that scroll under it.
    expect(document.querySelector<HTMLElement>('[data-slot="data-table-viewport"]')?.style.maxHeight).toBe("400px");
    expect([...(document.querySelector("tfoot")?.classList ?? [])]).toEqual(expect.arrayContaining(["sticky", "bg-muted"]));
    await expectAccessible();
  });
});
