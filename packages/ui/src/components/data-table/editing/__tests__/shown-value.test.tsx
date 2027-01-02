// A cell's context with a write over its value: the context and the row answer the written value for that column, and
// everything else reads through, even from a context React has frozen.
import { type DataTableColumnDef } from "@repo/ui/components/data-table";
import { contextShowing } from "@repo/ui/components/data-table/editing/shown-value";
import type { GridTableFeatures } from "@repo/ui/internal/data-grid/grid-types";
import type { CellContext, CellData, RowData } from "@tanstack/react-table";
import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vite-plus/test";

import { ServedDataTable } from "../../../../../test/served-data-table";

interface Person {
  readonly id: string;
  readonly name: string;
  readonly age: number;
}

/** What a renderer may read of a cell: its value both ways, and its row's values. */
function read<TData extends RowData>(context: CellContext<GridTableFeatures, TData, CellData>): string {
  return [context.getValue(), context.renderValue(), context.row.getValue("name"), context.row.getValue("age"), context.column.id]
    .map(String)
    .join("|");
}

const columns: readonly DataTableColumnDef<Person>[] = [
  {
    accessorKey: "name",
    header: "Name",
    cell: (context) => {
      const frozen = Object.freeze({ ...context });
      return (
        <>
          <span data-testid="shown">{read(contextShowing(frozen, "Ada"))}</span>
          <span data-testid="own">{read(frozen)}</span>
          <span data-testid="original">{contextShowing(frozen, "Ada").row.original.name}</span>
        </>
      );
    },
  },
  { accessorKey: "age", header: "Age" },
];

describe("a cell context showing a write", () => {
  it("answers the written value for its column, in the context and the row, and the rest as they are", () => {
    render(
      <ServedDataTable
        rows={[{ id: "1", name: "Chen", age: 30 }]}
        columns={columns}
        getRowId={(person) => person.id}
        aria-label="People"
      />,
    );
    expect(screen.getByTestId("shown")).toHaveTextContent("Ada|Ada|Ada|30|name");
    expect(screen.getByTestId("own")).toHaveTextContent("Chen|Chen|Chen|30|name");
    expect(screen.getByTestId("original")).toHaveTextContent("Chen");
  });
});
