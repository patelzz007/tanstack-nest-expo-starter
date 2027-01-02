// @vitest-environment jsdom
// Extra scenario E4, Revenue analytics: rendered from the API's stored facts as a pivot of segments and regions by quarter,
// with exact totals, a segment collapsed to its subtotal, the facts shown in the table view, the key figures against
// last year (the API's), and an axe scan with no console error.
import { type RevenueFact, RevenueFactSchema } from "@repo/contracts/showcase";
import { CurrencyFormatSpecSchema, formatCurrencyValue } from "@repo/ui-kit-logic";
import { act, cleanup, fireEvent, screen, waitFor, within } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vite-plus/test";

import {
  DataTableExtraE04Example,
  REVENUE_DATASET,
  REVENUE_MEASURES,
} from "@/features/showcase/examples/data-table/data-table-extra-e04";

import { servedDataset, storedRows } from "./data-table-extra-fixtures";
import { expectAccessible, renderServed, watchFreeExamples } from "./data-table-free-harness";

const FACTS: readonly RevenueFact[] = storedRows(REVENUE_DATASET, RevenueFactSchema);

/** Renders E4 over the stored facts, once the pivot is drawn. */
async function renderE4(): Promise<void> {
  const api = servedDataset(REVENUE_DATASET);
  await renderServed(DataTableExtraE04Example, null, api.answer, api.answers);
  await waitFor((): void => {
    expect(document.querySelector("[data-slot=data-table-pivot]")).not.toBeNull();
  });
}

/** An amount in sen as the pivot writes it. */
function ringgit(minor: bigint): string {
  const result = formatCurrencyValue(minor, "MYR", CurrencyFormatSpecSchema.parse({}), "en-MY");
  return result.kind === "formatted" ? result.text : "?";
}

/** The exact revenue of the facts `keep` keeps. */
function revenueOf(keep: (fact: RevenueFact) => boolean): bigint {
  return FACTS.filter(keep).reduce((sum, fact) => sum + BigInt(fact.revenue), 0n);
}

/** The pivot table. */
function pivotTable(): HTMLElement {
  const table = document.querySelector<HTMLElement>("[data-slot=data-table-pivot]");
  if (table === null) {
    throw new Error("no pivot");
  }
  return table;
}

/** The first cell of each body and footer row of the pivot. */
function rowHeads(): string[] {
  return [...pivotTable().querySelectorAll("tbody tr, tfoot tr")].map((row) => row.querySelector("th, td")?.textContent ?? "");
}

afterEach((): void => {
  cleanup();
});

describe("E4 revenue analytics", () => {
  watchFreeExamples();

  it("pivots segments and regions by quarter, with the year's exact revenue as the grand total", async () => {
    await renderE4();
    // Regions have spaces in their names ("East Coast"); each is a row header the cells name.
    expect(rowHeads()).toContain("East Coast");
    expect(pivotTable().querySelector("tfoot")?.textContent).toContain(ringgit(revenueOf(() => true)));
    const q1Enterprise = revenueOf((fact) => fact.segment === "Enterprise" && fact.quarter === "Q1");
    expect(pivotTable().textContent).toContain(ringgit(q1Enterprise));

    const figures = screen.getByRole("region", { name: "Key figures of the year" });
    expect(within(figures).getAllByRole("listitem")).toHaveLength(4);
    expect(figures.textContent).toContain("on last year");

    await expectAccessible();
  });

  it("collapses a segment to its subtotal, and shows the facts in the table view", async () => {
    await renderE4();
    const before = rowHeads().length;
    act(() => fireEvent.click(screen.getByRole("button", { name: "Collapse Segment: Enterprise" })));
    const regions = new Set(FACTS.filter((fact) => fact.segment === "Enterprise").map((fact) => fact.region));
    // The API pivots again without the segment's regions.
    await waitFor((): void => expect(rowHeads()).toHaveLength(before - regions.size));

    act(() => fireEvent.click(screen.getByRole("button", { name: "Table" })));
    const table = await screen.findByRole("table", { name: "Revenue" });
    // The API sends the facts 50 at a time.
    await waitFor((): void => expect(table.querySelectorAll("tbody tr[data-row-id]")).toHaveLength(Math.min(FACTS.length, 50)));
  });

  it("sums every money column in sen", () => {
    expect(REVENUE_MEASURES.map((measure) => measure.column)).toEqual(["revenue", "priorYearRevenue", "forecast"]);
  });
});
