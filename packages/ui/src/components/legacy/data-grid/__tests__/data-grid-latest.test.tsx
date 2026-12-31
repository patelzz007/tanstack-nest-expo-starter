import { useDataGrid } from "@repo/ui/components/legacy/data-grid/data-grid";
import { DataGridTable } from "@repo/ui/components/legacy/data-grid/data-grid-table";
import { act, fireEvent, screen } from "@testing-library/react";

import { bodyRows, renderGrid, renderStableGrid, type GridProps } from "./data-grid-core.fixtures";

interface Updatable {
  update: (next: GridProps) => void;
}

/*
 * A part that renders in the same pass as the provider reads the previous
 * commit, so whatever it shows has to be rendered again. Each test updates the
 * grid and asserts what ends up on screen.
 */

/** Passed as one element, so only the grid itself can render it again. */
const Reader = (): React.ReactNode =>
  useDataGrid().render(({ props, i18n, table }) => {
    const row = table.getRowModel().rows.at(0)?.original;
    return (
      <output>
        {[
          (row && props.getRowStatus?.(row)) ?? "none",
          (row && props.getCellStatus?.(row, "name")) ?? "none",
          props.emptyMessage,
          i18n.labels.goToPage(1),
          String(table.options.enableRowSelection ?? "unset"),
          props.recordCount,
        ].join("|")}
      </output>
    );
  });

const reader = <Reader />;
const shown = (): string => screen.getByRole("status").textContent;

describe("values changed by the grid's owner", () => {
  it.each([
    ["inline callbacks", (): Updatable => renderGrid({ children: reader })],
    ["memoized table options", (): Updatable => renderStableGrid({}, { children: reader })],
  ])("reach a part with %s", (_name, setUp) => {
    const grid = setUp();
    expect(shown()).toBe("none|none||Go to page 1|unset|3");

    grid.update({
      children: reader,
      getRowStatus: () => "new",
      getCellStatus: () => "dirty",
      emptyMessage: "void",
      i18n: { labels: { goToPage: (page) => `Seite ${page}` } },
    });

    expect(shown()).toBe("new|dirty|void|Seite 1|unset|3");
  });

  it("include a table option that no state or data change comes with", () => {
    const grid = renderGrid({ children: reader });

    grid.update({ children: reader, options: { enableRowSelection: false } });

    expect(shown()).toContain("|false|");
  });

  it("reach the rows on the render that changes them", () => {
    const grid = renderGrid({ getRowStatus: () => "new" });
    expect(bodyRows().map((row) => row.dataset.rowStatus)).toEqual(["new", "new", "new"]);

    grid.update({ getRowStatus: () => "deleted" });

    expect(bodyRows().map((row) => row.dataset.rowStatus)).toEqual(["deleted", "deleted", "deleted"]);
  });

  it("reach the parts while a column resizes, without publishing", () => {
    const grid = renderGrid({ children: reader, tableLayout: { columnsResizable: true } });
    act(() => grid.table().setColumnResizing((old) => ({ ...old, isResizingColumn: "name" })));
    const held = grid.context();

    grid.update({ children: reader, tableLayout: { columnsResizable: true }, recordCount: 9, emptyMessage: "held" });

    expect(grid.context()).toBe(held);
    expect(shown()).toBe("none|none|held|Go to page 1|unset|9");
  });

  it("serve an event the latest callback", () => {
    const first = vi.fn();
    const second = vi.fn();
    const table = <DataGridTable />;
    const grid = renderGrid({ onRowClick: first, children: table });

    grid.update({ onRowClick: second, children: table });
    fireEvent.click(screen.getByText("Cara"));

    expect(second).toHaveBeenCalledOnce();
    expect(first).not.toHaveBeenCalled();
  });
});
