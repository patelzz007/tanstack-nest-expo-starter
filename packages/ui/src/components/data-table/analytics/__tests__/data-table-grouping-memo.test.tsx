import * as logic from "@repo/ui-kit-logic";
import { createMemoryGridWarnings } from "@repo/ui-kit-logic";
import { aggregation, DataTable, grouping, type DataTableFeature } from "@repo/ui/components/data-table";
import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vite-plus/test";

import { SALE_COLUMNS, SALES, saleId, type Sale } from "./analytics-fixtures";

vi.mock("@repo/ui-kit-logic", { spy: true });

const FEATURES: readonly DataTableFeature[] = [
  grouping(),
  aggregation({ measures: [{ column: "amount", kind: "money", currency: "MYR", aggregations: ["sum"] }] }),
];

describe("the grouped model's memoisation", () => {
  it("groups once per rows, levels and filters, never again for a collapse, a re-render or equal levels", () => {
    const warnings = createMemoryGridWarnings();
    /** The table over `data`, grouped by `levels`. */
    const table = (data: readonly Sale[], levels: readonly string[]): React.JSX.Element => (
      <DataTable
        data={data}
        columns={SALE_COLUMNS}
        getRowId={saleId}
        aria-label="Sales"
        features={FEATURES}
        warnings={warnings}
        analyticsState={{ grouping: levels.map((column) => ({ column })) }}
      />
    );
    const groupRows = vi.mocked(logic.groupRows);
    groupRows.mockClear();
    const { rerender } = render(table(SALES, ["region"]));
    expect(groupRows).toHaveBeenCalledTimes(1);
    fireEvent.click(screen.getByRole("button", { name: "Collapse Region: North" }));
    expect(groupRows).toHaveBeenCalledTimes(1);
    rerender(table(SALES, ["region"]));
    expect(groupRows).toHaveBeenCalledTimes(1);
    rerender(table(SALES, ["region", "product"]));
    expect(groupRows).toHaveBeenCalledTimes(2);
    rerender(table([...SALES], ["region", "product"]));
    expect(groupRows).toHaveBeenCalledTimes(3);
  });
});
