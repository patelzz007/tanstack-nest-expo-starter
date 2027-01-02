import type { GridWarning } from "@repo/ui-kit-logic";
import { sorting, type DataTableColumnDef, type DataTableFeature } from "@repo/ui/components/data-table";
import { keyboardNavigation, virtualization } from "@repo/ui/internal/data-grid";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vite-plus/test";

import { accessibilityViolations } from "../../../../../test/axe";
import { ServedDataTable } from "../../../../../test/served-data-table";
import { hydrateFromServer } from "../../../../../test/server-render";

interface Line {
  readonly id: string;
  readonly n: number;
  readonly name: string;
}

const lines: readonly Line[] = Array.from({ length: 6 }, (_, index): Line => ({
  id: `r${String(index)}`,
  n: index,
  name: `Line ${String(index)}`,
}));
const columns: readonly DataTableColumnDef<Line>[] = [
  { accessorKey: "n", header: "N" },
  { accessorKey: "name", header: "Name" },
  {
    id: "actions",
    header: "Actions",
    cell: (context) => (
      <>
        <button type="button">{`Edit ${context.row.original.name}`}</button>
        <button type="button">{`Copy ${context.row.original.name}`}</button>
      </>
    ),
  },
];
/** A line's id. */
const idOf = (line: Line): string => line.id;

/** The cell of a row and column. */
function cellOf(rowId: string, columnId: string): HTMLElement {
  const cell = document.querySelector<HTMLElement>(`[data-row-id="${rowId}"] [data-column-id="${columnId}"]`);
  if (cell === null) throw new Error(`no cell ${rowId} ${columnId}`);
  return cell;
}

/** The header cell of a column. */
function headerOf(columnId: string): HTMLElement {
  const cell = document.querySelector<HTMLElement>(`thead [data-column-id="${columnId}"]`);
  if (cell === null) throw new Error(`no header ${columnId}`);
  return cell;
}

/** Every element that is a tab stop inside the grid. */
function tabStops(): readonly Element[] {
  return [...screen.getByRole("grid").querySelectorAll('[tabindex="0"]')];
}

/** Renders the lines as a grid with the given features. */
function renderGrid(
  features: readonly DataTableFeature[] = [keyboardNavigation()],
  data: readonly Line[] = lines,
): ReturnType<typeof render> {
  return render(<ServedDataTable rows={data} columns={columns} getRowId={idOf} aria-label="Lines" features={features} />);
}

afterEach(() => {
  vi.restoreAllMocks();
});

describe("DataTable keyboard navigation", () => {
  it("stays a plain table with its own tab order when the feature is off", () => {
    render(<ServedDataTable rows={lines} columns={columns} getRowId={idOf} aria-label="Lines" />);
    expect(screen.getByRole("table")).not.toHaveAttribute("role");
    expect(headerOf("n")).not.toHaveAttribute("tabindex");
    expect(screen.getByRole("button", { name: "Edit Line 0" })).not.toHaveAttribute("tabindex");
  });

  it("makes the table a grid with one tab stop, the first header cell", async () => {
    const user = userEvent.setup();
    renderGrid();
    expect(screen.getByRole("grid", { name: "Lines" })).toBeInTheDocument();
    expect(tabStops()).toEqual([headerOf("n")]);
    expect(screen.getByRole("button", { name: "Edit Line 0" })).toHaveAttribute("tabindex", "-1");
    await user.tab();
    expect(headerOf("n")).toHaveFocus();
  });

  it("moves a cell at a time with the arrows, a page with PageUp and PageDown, and to the ends with Home and End", async () => {
    const user = userEvent.setup();
    renderGrid([keyboardNavigation({ pageRows: 2 })]);
    await user.tab();
    await user.keyboard("{ArrowDown}");
    expect(cellOf("r0", "n")).toHaveFocus();
    await user.keyboard("{ArrowRight}");
    expect(cellOf("r0", "name")).toHaveFocus();
    expect(tabStops()).toEqual([cellOf("r0", "name")]);
    await user.keyboard("{ArrowLeft}{ArrowLeft}");
    expect(cellOf("r0", "n")).toHaveFocus();
    await user.keyboard("{PageDown}");
    expect(cellOf("r2", "n")).toHaveFocus();
    await user.keyboard("{PageUp}");
    expect(cellOf("r0", "n")).toHaveFocus();
    await user.keyboard("{End}");
    expect(cellOf("r0", "actions")).toHaveFocus();
    await user.keyboard("{Home}");
    expect(cellOf("r0", "n")).toHaveFocus();
    await user.keyboard("{Control>}{End}{/Control}");
    expect(cellOf("r5", "actions")).toHaveFocus();
    // The shortcut modifier is the platform's (answer 51): Ctrl here, since jsdom names no Apple platform.
    await user.keyboard("{Control>}{Home}{/Control}");
    expect(headerOf("n")).toHaveFocus();
    await user.keyboard("{ArrowUp}");
    expect(headerOf("n")).toHaveFocus();
  });

  it("goes into a cell's controls with Enter or F2, cycles them with Tab, and comes back with Escape", async () => {
    const user = userEvent.setup();
    renderGrid();
    act(() => cellOf("r1", "actions").focus());
    await user.keyboard("{Enter}");
    expect(screen.getByRole("button", { name: "Edit Line 1" })).toHaveFocus();
    await user.keyboard("{ArrowDown}");
    expect(screen.getByRole("button", { name: "Edit Line 1" })).toHaveFocus();
    await user.keyboard("{Tab}");
    expect(screen.getByRole("button", { name: "Copy Line 1" })).toHaveFocus();
    await user.keyboard("{Tab}");
    expect(screen.getByRole("button", { name: "Edit Line 1" })).toHaveFocus();
    await user.keyboard("{Shift>}{Tab}{/Shift}");
    expect(screen.getByRole("button", { name: "Copy Line 1" })).toHaveFocus();
    await user.keyboard("{Escape}");
    expect(cellOf("r1", "actions")).toHaveFocus();
    await user.keyboard("{F2}");
    expect(screen.getByRole("button", { name: "Edit Line 1" })).toHaveFocus();
    act(() => cellOf("r1", "name").focus());
    await user.keyboard("{Enter}");
    expect(cellOf("r1", "name")).toHaveFocus();
  });

  it("focuses a cell's only control instead of the cell, and leaves that control its own keys", async () => {
    const user = userEvent.setup();
    const onSort = vi.fn();
    render(
      <ServedDataTable
        rows={lines}
        columns={[...columns, { id: "note", header: "Note", cell: () => <input aria-label="Note" /> }]}
        getRowId={idOf}
        aria-label="Lines"
        features={[sorting(), keyboardNavigation()]}
        onSortingChange={onSort}
      />,
    );
    const sortN = screen.getByRole("button", { name: "N, Sort" });
    expect(tabStops()).toEqual([sortN]);
    await user.tab();
    expect(sortN).toHaveFocus();
    await user.keyboard("{Enter}");
    expect(onSort).toHaveBeenCalledTimes(1);
    await user.keyboard("{ArrowRight}");
    expect(screen.getByRole("button", { name: "Name, Sort" })).toHaveFocus();
    const note = screen.getAllByRole("textbox", { name: "Note" }).at(0);
    act(() => note?.focus());
    await user.keyboard("{ArrowLeft}{Home}");
    expect(note).toHaveFocus();
  });

  it("follows a click, and ignores keys a control has already handled", async () => {
    const user = userEvent.setup();
    const handled: readonly DataTableColumnDef<Line>[] = [
      ...columns,
      {
        id: "own",
        header: "Own",
        cell: () => (
          <span role="button" tabIndex={0} onKeyDown={(event) => event.preventDefault()}>
            Own
          </span>
        ),
      },
    ];
    render(
      <ServedDataTable rows={lines} columns={handled} getRowId={idOf} aria-label="Lines" features={[keyboardNavigation()]} />,
    );
    await user.click(screen.getByRole("button", { name: "Copy Line 3" }));
    expect(tabStops()).toEqual([cellOf("r3", "actions")]);
    const own = screen.getAllByRole("button", { name: "Own" }).at(0);
    act(() => own?.focus());
    await user.keyboard("{ArrowUp}");
    expect(own).toHaveFocus();
  });

  it("leaves the tab stop alone when focus lands on something that is not an HTML element", () => {
    const drawn: readonly DataTableColumnDef<Line>[] = [
      ...columns,
      { id: "mark", header: "Mark", cell: () => <svg tabIndex={0} role="img" aria-label="Mark" /> },
    ];
    render(<ServedDataTable rows={lines} columns={drawn} getRowId={idOf} aria-label="Lines" features={[keyboardNavigation()]} />);
    act(() => screen.getAllByRole("img", { name: "Mark" }).at(0)?.focus());
    expect(tabStops()).toEqual([headerOf("n")]);
  });

  it("keeps the column when moving through a header that spans several", async () => {
    const user = userEvent.setup();
    const grouped: readonly DataTableColumnDef<Line>[] = [
      {
        id: "line",
        header: "Line",
        columns: [
          { accessorKey: "n", header: "N" },
          { accessorKey: "name", header: "Name" },
        ],
      },
    ];
    render(
      <ServedDataTable rows={lines} columns={grouped} getRowId={idOf} aria-label="Lines" features={[keyboardNavigation()]} />,
    );
    act(() => cellOf("r0", "name").focus());
    await user.keyboard("{ArrowUp}{ArrowUp}");
    expect(headerOf("line")).toHaveFocus();
    await user.keyboard("{ArrowDown}{ArrowDown}");
    expect(cellOf("r0", "name")).toHaveFocus();
  });

  it("swaps left and right in a right-to-left page", async () => {
    const user = userEvent.setup();
    render(
      <div dir="rtl">
        <ServedDataTable rows={lines} columns={columns} getRowId={idOf} aria-label="Lines" features={[keyboardNavigation()]} />
      </div>,
    );
    act(() => cellOf("r0", "n").focus());
    await user.keyboard("{ArrowLeft}");
    expect(cellOf("r0", "name")).toHaveFocus();
  });

  it("leaves a nested table in a detail panel alone", async () => {
    const user = userEvent.setup();
    const details: DataTableFeature = {
      id: "details",
      requires: [],
      tableFeatures: {},
      slots: {
        afterRow: (row) =>
          row.id === "r0" ? (
            <table>
              <tbody>
                <tr>
                  <td aria-colindex={1}>
                    <button type="button">Inner</button>
                  </td>
                </tr>
              </tbody>
            </table>
          ) : null,
      },
    };
    renderGrid([details, keyboardNavigation()]);
    const inner = screen.getByRole("button", { name: "Inner" });
    expect(inner).not.toHaveAttribute("tabindex");
    act(() => inner.focus());
    await user.keyboard("{ArrowDown}");
    expect(inner).toHaveFocus();
    expect(tabStops()).toEqual([headerOf("n"), inner].slice(0, 1));
  });

  it("has no tab stop without cells, and warns about a page size that is not a positive whole number", () => {
    const warn = vi.fn<(warning: GridWarning) => void>();
    render(
      <ServedDataTable
        rows={lines}
        columns={[]}
        getRowId={idOf}
        aria-label="Lines"
        features={[keyboardNavigation({ pageRows: 0 })]}
        warnings={{ warn }}
      />,
    );
    expect(tabStops()).toEqual([]);
    expect(warn).toHaveBeenCalledWith(
      expect.objectContaining({ code: "invalid-option", subject: "keyboardNavigation.pageRows" }),
    );
  });

  it("passes axe, and renders the grid the same on the server", async () => {
    const element = (
      <ServedDataTable rows={lines} columns={columns} getRowId={idOf} aria-label="Lines" features={[keyboardNavigation()]} />
    );
    const { container, unmount } = render(element);
    expect(await accessibilityViolations(container)).toEqual([]);
    unmount();
    const hydrated = await hydrateFromServer(element);
    expect(hydrated.html).toContain('role="grid"');
    expect(hydrated.recoverable).toEqual([]);
    expect(hydrated.consoleErrors).toBe(0);
    hydrated.unmount();
  });
});

describe("DataTable keyboard navigation in a window", () => {
  const many: readonly Line[] = Array.from({ length: 500 }, (_, index): Line => ({
    id: `r${String(index)}`,
    n: index,
    name: `Line ${String(index)}`,
  }));

  /** Lays out the viewport and rows for the virtualizer, which jsdom does not. */
  function layOut(): void {
    vi.spyOn(Element.prototype, "clientHeight", "get").mockReturnValue(400);
    vi.spyOn(Element.prototype, "clientWidth", "get").mockReturnValue(800);
    vi.spyOn(HTMLElement.prototype, "offsetHeight", "get").mockReturnValue(40);
    vi.spyOn(Element.prototype, "scrollHeight", "get").mockReturnValue(40 * 501);
    vi.spyOn(Element.prototype, "scrollWidth", "get").mockReturnValue(4000);
    vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockReturnValue(new DOMRect(0, 0, 100, 40));
    vi.spyOn(Element.prototype, "scrollTo").mockImplementation(function fakeScrollTo(
      this: Element,
      options?: ScrollToOptions | number,
    ): void {
      const entries = new Map(Object.entries(Number.isFinite(options) ? {} : (options ?? {})));
      const top = entries.get("top");
      const left = entries.get("left");
      if (Number.isFinite(top)) this.scrollTop = Number(top);
      if (Number.isFinite(left)) this.scrollLeft = Number(left);
      // A browser fires the scroll event after the scroll, not inside it.
      setTimeout(() => this.dispatchEvent(new Event("scroll")), 0);
    });
  }

  it("mounts the row a key moves to, and focuses it once it is there", async () => {
    layOut();
    const user = userEvent.setup();
    // Rows estimated at the height they measure, so the faked scroll height agrees with the window.
    renderGrid([virtualization({ rows: { estimateSize: 40 } }), keyboardNavigation()], many);
    act(() => cellOf("r0", "n").focus());
    await user.keyboard("{Control>}{End}{/Control}");
    await waitFor(() => expect(cellOf("r499", "actions")).toHaveFocus());
    await user.keyboard("{Control>}{Home}{/Control}");
    expect(headerOf("n")).toHaveFocus();
  });

  it("mounts the column a key moves to in a column window", async () => {
    layOut();
    const user = userEvent.setup();
    const wide: readonly DataTableColumnDef<Line>[] = Array.from({ length: 40 }, (_, index): DataTableColumnDef<Line> => ({
      id: `c${String(index)}`,
      header: `C${String(index)}`,
      accessorFn: (line: Line) => line.n * index,
      size: 100,
    }));
    render(
      <ServedDataTable
        rows={many.slice(0, 20)}
        columns={wide}
        getRowId={idOf}
        aria-label="Wide"
        features={[virtualization({ columns: true }), keyboardNavigation()]}
      />,
    );
    act(() => cellOf("r0", "c0").focus());
    await user.keyboard("{End}");
    await waitFor(() => expect(cellOf("r0", "c39")).toHaveFocus());
  });

  it("falls back to the first header cell as the tab stop when the active row scrolls out", () => {
    layOut();
    const { container } = renderGrid([virtualization(), keyboardNavigation()], many);
    act(() => cellOf("r1", "n").focus());
    act(() => cellOf("r1", "n").blur());
    const viewport = container.querySelector<HTMLElement>('[data-slot="data-table-viewport"]');
    act(() => {
      if (viewport === null) return;
      viewport.scrollTop = 40 * 300;
      fireEvent.scroll(viewport);
    });
    expect(tabStops()).toEqual([headerOf("n")]);
  });
});
