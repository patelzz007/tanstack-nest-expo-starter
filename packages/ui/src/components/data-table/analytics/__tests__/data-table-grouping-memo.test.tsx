import { createMemoryGridWarnings } from "@repo/ui-kit-logic";
import { aggregation, DataTable, grouping, type DataTableFeature } from "@repo/ui/components/data-table";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { describe, expect, it } from "vite-plus/test";

import type { FakeGrid } from "../../../../../test/grid-fake";
import { SALE_COLUMNS, saleId, salesServer, type Sale } from "./analytics-fixtures";

const FEATURES: readonly DataTableFeature[] = [
  grouping(),
  aggregation({ measures: [{ column: "amount", kind: "money", currency: "MYR", aggregations: ["sum"] }] }),
];

/** How many grouped views the table asked its server for. */
function askedGroups(server: FakeGrid<Sale>): number {
  return server.asked.filter((ask) => ask.kind === "analytics").length;
}

describe("the grouped view's requests", () => {
  it("asks the server once per grouping and expansion, never again for a re-render or equal levels", async () => {
    const warnings = createMemoryGridWarnings();
    const server = salesServer();
    /** The table grouped by `levels`. */
    const table = (levels: readonly string[]): React.JSX.Element => (
      <DataTable
        analyticsSource={server.analytics}
        columns={SALE_COLUMNS}
        getRowId={saleId}
        aria-label="Sales"
        features={FEATURES}
        warnings={warnings}
        analyticsState={{ grouping: levels.map((column) => ({ column })) }}
      />
    );
    const { rerender } = render(table(["region"]));
    await screen.findByRole("button", { name: "Collapse Region: North" });
    const first = askedGroups(server);
    rerender(table(["region"]));
    expect(askedGroups(server)).toBe(first);
    fireEvent.click(screen.getByRole("button", { name: "Collapse Region: North" }));
    await waitFor(() => expect(askedGroups(server)).toBe(first + 1));
    rerender(table(["region", "product"]));
    await waitFor(() => expect(askedGroups(server)).toBe(first + 2));
  });
});
