// @vitest-environment jsdom
import { aggregateRows, ColumnFormatSchema, formatAggregateValue, type GridMeasure } from "@repo/ui-kit-logic";
import { describe, expect, it } from "vite-plus/test";

import { DataTableFree25Example } from "../data-table-free-25";
import { FREE_MEMBERS } from "../data-table-free-members";
import { expectAccessible, renderFree, rowIds, watchFreeExamples } from "./data-table-free-harness";

const TABLE = "Member balances with footer aggregates";
const BALANCE: GridMeasure<number> = { id: "balance", kind: "money", unit: { code: "MYR", exponent: 2 }, read: (sen) => sen };
const MYR = ColumnFormatSchema.parse({ type: "currency", currency: "MYR" });

/** The balances' `aggregator`, written as the footer writes it. */
function expected(aggregator: string): string {
  return aggregateRows(
    FREE_MEMBERS.map((member): number => member.balance),
    BALANCE,
    [{ aggregator }],
  )
    .map((entry): string => {
      const display = formatAggregateValue(entry.value, { aggregator, format: MYR, locale: "en-MY" });
      return display.kind === "formatted" ? display.text : "";
    })
    .join("");
}

/** The text of the footer's aggregate `aggregator` in the column `columnId`. */
function footerAggregate(columnId: string, aggregator: string): string {
  const value = document.querySelector(
    `tfoot [data-column-id="${columnId}"] [data-slot="aggregate-value"][data-aggregator="${aggregator}"]`,
  );
  return value?.lastElementChild?.textContent ?? "";
}

describe("free example 25, footer aggregates", () => {
  watchFreeExamples();

  it("lists every member by name, with a grand-total row of the count and the balance's average, lowest and highest", async () => {
    renderFree(DataTableFree25Example);
    const byName = FREE_MEMBERS.toSorted((left, right): number => left.name.localeCompare(right.name, "en"));
    expect(rowIds(TABLE)).toEqual(byName.map((member): string => member.id));
    expect(footerAggregate("status", "count")).toBe("60");
    expect(footerAggregate("balance", "average")).toBe(expected("average"));
    expect(footerAggregate("balance", "min")).toBe(expected("min"));
    expect(footerAggregate("balance", "max")).toBe(expected("max"));
    expect(document.querySelector("tfoot")?.textContent).toContain("Grand total");
    // The kit bounds the rows to 420 px, and the sticky total row hides the rows that scroll under it.
    expect(document.querySelector<HTMLElement>('[data-slot="data-table-viewport"]')?.style.maxHeight).toBe("420px");
    expect([...(document.querySelector("tfoot")?.classList ?? [])]).toEqual(expect.arrayContaining(["sticky", "bg-muted"]));
    await expectAccessible();
  });
});
