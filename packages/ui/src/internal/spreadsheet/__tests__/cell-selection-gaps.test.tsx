import { TableEngineCellSelection } from "@repo/ui/internal/spreadsheet/cell-selection";
import {
  TableEngineContainer,
  type TableEngineFeatures,
  type TableEngineTableLayout,
} from "@repo/ui/internal/table-engine/table-engine";
import { TableEngineTable } from "@repo/ui/internal/table-engine/table-engine-table";
import type { ColumnDef } from "@tanstack/react-table";
import { act, fireEvent, render, screen } from "@testing-library/react";

import { TableEngineTestHarness, type TableEngineTestPerson } from "../../../../test/table-engine-test-harness";

// The quiet exits of the cell grid: keys and presses that must change nothing.

const press = vi.fn<() => void>();

function OpenButton(): React.JSX.Element {
  return (
    <button type="button" onClick={press}>
      Open
    </button>
  );
}

const COLUMNS: ColumnDef<TableEngineFeatures, TableEngineTestPerson>[] = [
  { accessorKey: "name", header: "Name", meta: { cellEdit: { control: "text" } } },
  { accessorKey: "role", header: "Role" },
  { id: "actions", header: "Actions", cell: OpenButton },
];

function renderGrid(layout: TableEngineTableLayout): void {
  render(
    <TableEngineTestHarness columns={COLUMNS} tableLayout={layout}>
      <TableEngineContainer>
        <TableEngineTable />
        <TableEngineCellSelection />
      </TableEngineContainer>
    </TableEngineTestHarness>,
  );
}

function cellAt(row: number, column: string): Element {
  const cell = document.querySelectorAll(`tbody td[data-col-id="${column}"]`).item(row);
  expect(cell).not.toBeNull();
  return cell;
}

function focusCell(cell: Element): void {
  fireEvent.mouseDown(cell, { button: 0 });
  fireEvent.mouseUp(document);
}

beforeEach((): void => {
  press.mockReset();
});

describe("TableEngineCellSelection quiet exits", () => {
  it("swallows Space on a focused read-only cell, so the page does not scroll", () => {
    renderGrid({ cellSelection: true });
    focusCell(cellAt(0, "role"));

    expect(fireEvent.keyDown(screen.getByRole("grid"), { key: " " })).toBe(false);
  });

  it("leaves a modified press on an unfocused control to the control", () => {
    renderGrid({ cellSelection: true });
    const button = screen.getAllByRole("button", { name: "Open" }).at(0);
    expect(button).toBeDefined();

    act((): void => {
      button?.dispatchEvent(new MouseEvent("pointerdown", { bubbles: true, cancelable: true, shiftKey: true }));
      button?.click();
    });

    expect(press).toHaveBeenCalledTimes(1);
  });

  it("does not open an editor on the first click of an unfocused cell in single-click editing", () => {
    renderGrid({ cellSelection: true, cellEditMode: "click" });

    fireEvent.click(cellAt(0, "name"));

    expect(screen.queryByRole("textbox")).toBeNull();
  });

  it("changes nothing on F2 while no cell is focused", () => {
    renderGrid({ cellSelection: true });

    fireEvent.keyDown(screen.getByRole("grid"), { key: "F2" });

    expect(screen.queryByRole("textbox")).toBeNull();
    expect(press).not.toHaveBeenCalled();
  });

  it("changes nothing on F2 while the focused cell is not on screen", () => {
    renderGrid({ cellSelection: true });
    const cell = cellAt(0, "role");
    focusCell(cell);
    // As a windowed grid leaves it: the focus is still in the table's state, its element is gone.
    cell.removeAttribute("data-cell-focused");

    fireEvent.keyDown(screen.getByRole("grid"), { key: "F2" });

    expect(screen.queryByRole("textbox")).toBeNull();
  });
});
