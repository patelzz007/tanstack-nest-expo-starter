// A table given no port (#51, round 2): rows reach a table only through a `source` (or `analyticsSource`), as every
// query runs on the server, so a table without one shows no rows and says so, and never sorts or pages in the browser.
import { DataTable, pagination, sorting, type DataTableColumnDef } from "@repo/ui/components/data-table";
import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vite-plus/test";

interface Line {
  readonly id: string;
  readonly name: string;
}

const COLUMNS: readonly DataTableColumnDef<Line>[] = [{ accessorKey: "name", header: "Name" }];

describe("DataTable without a source", () => {
  it("shows no rows and says so, whatever features it lists", () => {
    render(
      <DataTable<Line> columns={COLUMNS} getRowId={(line) => line.id} aria-label="Lines" features={[sorting(), pagination()]} />,
    );
    expect(screen.getByRole("cell", { name: "No rows" })).toBeInTheDocument();
    expect(screen.getByRole("table", { name: "Lines" })).toHaveAttribute("aria-rowcount", "1");
  });
});
