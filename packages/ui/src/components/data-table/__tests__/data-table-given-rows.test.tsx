import { createMemoryGridWarnings } from "@repo/ui-kit-logic";
// Rows given as `data` (#51, round 2): the person's own input, shown exactly as given, never queried in the browser.
import { DataTable, pagination, sorting, type DataTableColumnDef } from "@repo/ui/components/data-table";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vite-plus/test";

interface Line {
  readonly id: string;
  readonly name: string;
}

const LINES: readonly Line[] = [
  { id: "b", name: "Bolt" },
  { id: "a", name: "Anchor" },
];
const COLUMNS: readonly DataTableColumnDef<Line>[] = [{ accessorKey: "name", header: "Name" }];

/** The names of the body rows, top to bottom. */
function names(): readonly string[] {
  const [, body] = screen.getAllByRole("rowgroup");
  return within(body ?? document.body)
    .queryAllByRole("row")
    .map((row: HTMLElement): string => row.textContent ?? "");
}

describe("DataTable rows given as data", () => {
  it("shows them as given, counts them, and says when there are none", () => {
    const { rerender } = render(<DataTable data={LINES} columns={COLUMNS} getRowId={(line) => line.id} aria-label="Lines" />);
    expect(names()).toEqual(["Bolt", "Anchor"]);
    expect(screen.getByRole("table", { name: "Lines" })).toHaveAttribute("aria-rowcount", "3");
    rerender(<DataTable data={[]} columns={COLUMNS} getRowId={(line) => line.id} aria-label="Lines" />);
    expect(screen.getByRole("cell", { name: "No rows" })).toBeInTheDocument();
  });

  it("sorts and pages nothing in the browser, and warns once that the query features need a source", async () => {
    const user = userEvent.setup();
    const warnings = createMemoryGridWarnings();
    render(
      <DataTable
        data={LINES}
        columns={COLUMNS}
        getRowId={(line) => line.id}
        aria-label="Lines"
        warnings={warnings}
        features={[sorting(), pagination()]}
      />,
    );
    await user.click(screen.getByRole("button", { name: "Name, Sort" }));
    expect(names()).toEqual(["Bolt", "Anchor"]);
    expect(warnings.list().map((warning) => [warning.subject, warning.message])).toEqual([
      ["data", "Rows given as `data` show as they are; sorting, pagination need a source to do anything."],
    ]);
  });
});
