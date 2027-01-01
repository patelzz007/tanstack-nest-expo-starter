// @vitest-environment jsdom
// Extra scenario E4, Revenue analytics: rendered from its seeded facts as a pivot of segments and regions by quarter,
// with exact totals, a segment collapsed to its subtotal, the facts shown in the table view, the key figures against
// last year, and an axe scan with no console error.
import { CurrencyFormatSpecSchema, formatCurrencyValue } from "@repo/ui-kit-logic";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";

import { DataTableExtraE04Example, REVENUE_MEASURES } from "@/features/showcase/examples/data-table/data-table-extra-e04";
import { revenueAnalyticsDataset, type RevenueFact } from "@/features/showcase/sample-data/data-grid";

import { accessibilityViolations } from "../../../../../../../../packages/ui/test/axe";
import { installJsdomUiShims } from "../../../../../../test/showcase/jsdom-ui-shims";
import { UiKitTestProviders } from "../../../../../../test/showcase/providers";

const FACTS: readonly RevenueFact[] = revenueAnalyticsDataset.rows().toArray();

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
  installJsdomUiShims();
  const errors = vi.fn();

  beforeEach((): void => {
    errors.mockReset();
    vi.spyOn(console, "error").mockImplementation(errors);
  });

  afterEach((): void => {
    vi.restoreAllMocks();
  });

  it("pivots segments and regions by quarter, with the year's exact revenue as the grand total", async () => {
    render(<DataTableExtraE04Example />, { wrapper: UiKitTestProviders });
    // Regions have spaces in their names ("East Coast"); each is a row header the cells name.
    expect(rowHeads()).toContain("East Coast");
    expect(pivotTable().querySelector("tfoot")?.textContent).toContain(ringgit(revenueOf(() => true)));
    const q1Enterprise = revenueOf((fact) => fact.segment === "Enterprise" && fact.quarter === "Q1");
    expect(pivotTable().textContent).toContain(ringgit(q1Enterprise));

    const figures = screen.getByRole("region", { name: "Key figures of the year" });
    expect(within(figures).getAllByRole("listitem")).toHaveLength(4);
    expect(figures.textContent).toContain("on last year");

    expect(await accessibilityViolations(document.body)).toEqual([]);
    expect(errors).not.toHaveBeenCalled();
  });

  it("collapses a segment to its subtotal, and shows the facts in the table view", () => {
    render(<DataTableExtraE04Example />, { wrapper: UiKitTestProviders });
    const before = rowHeads().length;
    fireEvent.click(screen.getByRole("button", { name: "Collapse Segment: Enterprise" }));
    const regions = new Set(FACTS.filter((fact) => fact.segment === "Enterprise").map((fact) => fact.region));
    expect(rowHeads()).toHaveLength(before - regions.size);

    fireEvent.click(screen.getByRole("button", { name: "Table" }));
    const table = screen.getByRole("table", { name: "Revenue" });
    expect(table.querySelectorAll("tbody tr[data-row-id]")).toHaveLength(FACTS.length);
    expect(errors).not.toHaveBeenCalled();
  });

  it("sums every money column in sen", () => {
    expect(REVENUE_MEASURES.map((measure) => measure.column)).toEqual(["revenue", "priorYearRevenue", "forecast"]);
  });
});
