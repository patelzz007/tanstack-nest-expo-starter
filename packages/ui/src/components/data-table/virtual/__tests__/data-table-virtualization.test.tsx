import { keyboardNavigation, sorting, type DataTableColumnDef, type DataTableFeature } from "@repo/ui/components/data-table";
import { virtualization } from "@repo/ui/internal/data-grid";
import { columnPinningFeature, columnSizingFeature, columnVisibilityFeature, rowPinningFeature } from "@tanstack/react-table";
import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";

import { accessibilityViolations } from "../../../../../test/axe";
import { ServedDataTable } from "../../../../../test/served-data-table";
import { hydrateFromServer } from "../../../../../test/server-render";

interface Line {
  readonly id: string;
  readonly n: number;
  readonly name: string;
}

const lines: readonly Line[] = Array.from({ length: 1000 }, (_, index): Line => ({
  id: `r${String(index)}`,
  n: index,
  name: `Line ${String(index)}`,
}));
const columns: readonly DataTableColumnDef<Line>[] = [
  { accessorKey: "n", header: "N" },
  {
    accessorKey: "name",
    header: "Name",
    cell: (context) => <button type="button">{`Open ${context.row.original.name}`}</button>,
  },
];
/** A line's id. */
const idOf = (line: Line): string => line.id;

/** The ids of the mounted body rows. */
function mountedIds(container: HTMLElement): readonly string[] {
  return [...container.querySelectorAll("tbody tr[data-row-id]")].map((row) => row.getAttribute("data-row-id") ?? "");
}

/** The scroll viewport. */
function viewportOf(container: HTMLElement): HTMLElement {
  const viewport = container.querySelector<HTMLElement>('[data-slot="data-table-viewport"]');
  if (viewport === null) throw new Error("no viewport");
  return viewport;
}

/** Scrolls the viewport to `top` and lets the virtualizer react. */
function scrollTo(viewport: HTMLElement, top: number): void {
  act(() => {
    viewport.scrollTop = top;
    fireEvent.scroll(viewport);
  });
}

beforeEach(() => {
  // jsdom lays nothing out: the viewport is 400 by 800, the header and every measured row 40 tall.
  vi.spyOn(Element.prototype, "clientHeight", "get").mockReturnValue(400);
  vi.spyOn(Element.prototype, "clientWidth", "get").mockReturnValue(800);
  vi.spyOn(HTMLElement.prototype, "offsetHeight", "get").mockReturnValue(40);
  vi.spyOn(Element.prototype, "scrollHeight", "get").mockReturnValue(40 * 1001);
  vi.spyOn(Element.prototype, "scrollWidth", "get").mockReturnValue(4000);
  vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockReturnValue(new DOMRect(0, 0, 150, 40));
  vi.spyOn(Element.prototype, "scrollTo").mockImplementation(function fakeScrollTo(
    this: Element,
    options?: ScrollToOptions | number,
  ): void {
    const top = new Map(Object.entries(Number.isFinite(options) ? {} : (options ?? {}))).get("top");
    if (Number.isFinite(top)) this.scrollTop = Number(top);
    this.dispatchEvent(new Event("scroll"));
  });
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe("DataTable virtualisation", () => {
  it("mounts only the rows in the viewport, between spacers, with their true row indices", () => {
    const { container } = render(
      <ServedDataTable rows={lines} columns={columns} getRowId={idOf} aria-label="Lines" features={[virtualization()]} />,
    );
    const ids = mountedIds(container);
    expect(ids.length).toBeGreaterThan(5);
    expect(ids.length).toBeLessThan(40);
    expect(ids.at(0)).toBe("r0");
    expect(screen.getByRole("table")).toHaveAttribute("aria-rowcount", "1001");
    expect(container.querySelector('[data-row-id="r0"]')).toHaveAttribute("aria-rowindex", "2");
    expect(viewportOf(container)).toHaveStyle({ maxHeight: "480px" });
    expect(container.querySelector("thead")).toHaveClass("sticky");
    expect(container.querySelectorAll('[data-slot="data-table-row-group"]')).toHaveLength(ids.length);
  });

  it("moves the window as the viewport scrolls, and keeps row indices right after sorting (audit D2)", async () => {
    const user = userEvent.setup();
    const { container } = render(
      <ServedDataTable
        rows={lines}
        columns={columns}
        getRowId={idOf}
        aria-label="Lines"
        features={[sorting(), virtualization()]}
      />,
    );
    scrollTo(viewportOf(container), 40 * 500);
    const ids = mountedIds(container);
    expect(ids).toContain("r500");
    expect(container.querySelector('[data-row-id="r500"]')).toHaveAttribute("aria-rowindex", "502");
    const spacers = container.querySelectorAll('tr[data-slot="data-table-spacer"]');
    expect(spacers).toHaveLength(2);
    scrollTo(viewportOf(container), 0);
    // A number column sorts descending first.
    await user.click(screen.getByRole("button", { name: "N, Sort" }));
    expect(mountedIds(container).at(0)).toBe("r999");
    expect(container.querySelector('[data-row-id="r999"]')).toHaveAttribute("aria-rowindex", "2");
  });

  it("keeps pinned rows outside the window, stuck to the top and the bottom", () => {
    const pinning: DataTableFeature = { id: "rowPinning", requires: [], tableFeatures: { rowPinningFeature } };
    const { container } = render(
      <ServedDataTable
        rows={lines}
        columns={columns}
        getRowId={idOf}
        aria-label="Lines"
        features={[pinning, virtualization({ rows: { estimateSize: 40, overscan: 1 }, height: 300 })]}
        initialState={{ rowPinning: { top: ["r900"], bottom: ["r901"] } }}
      />,
    );
    const top = container.querySelector('[data-slot="data-table-pinned-top"]');
    expect(top).toHaveClass("sticky");
    expect(within(top instanceof HTMLElement ? top : document.body).getByText("900")).toBeInTheDocument();
    expect(container.querySelector('[data-slot="data-table-pinned-bottom"] [data-row-id="r901"]')).toHaveAttribute(
      "aria-rowindex",
      "1001",
    );
    expect(container.querySelector('[data-row-id="r0"]')).toHaveAttribute("aria-rowindex", "3");
    expect(viewportOf(container).style.getPropertyValue("--data-table-head-height")).toBe("40px");
  });

  it("windows the scrolling columns too, keeping pinned columns and true column indices", () => {
    const wide: readonly DataTableColumnDef<Line>[] = Array.from({ length: 40 }, (_, index): DataTableColumnDef<Line> => ({
      id: `c${String(index)}`,
      header: `C${String(index)}`,
      accessorFn: (line: Line) => line.n * index,
      size: 100,
    }));
    const pinning: DataTableFeature = {
      id: "columnPinning",
      requires: [],
      tableFeatures: { columnPinningFeature, columnSizingFeature, columnVisibilityFeature },
    };
    const { container } = render(
      <ServedDataTable
        rows={lines.slice(0, 50)}
        columns={wide}
        getRowId={idOf}
        aria-label="Wide"
        features={[pinning, virtualization({ columns: { overscan: 1 } })]}
        initialState={{ columnPinning: { start: ["c0"], end: ["c39"] } }}
      />,
    );
    const headers = screen.getAllByRole("columnheader").map((header) => header.getAttribute("data-column-id"));
    expect(headers.at(0)).toBe("c0");
    expect(headers.at(-1)).toBe("c39");
    expect(headers.length).toBeLessThan(20);
    expect(screen.getByRole("columnheader", { name: "C39" })).toHaveAttribute("aria-colindex", "40");
    expect(container.querySelectorAll("colgroup col").length).toBe(headers.length + 1);
    const row = container.querySelector('[data-row-id="r1"]');
    expect(row?.querySelectorAll('td[data-slot="data-table-spacer"]')).toHaveLength(1);
    act(() => {
      viewportOf(container).scrollLeft = 2000;
      fireEvent.scroll(viewportOf(container));
    });
    expect(screen.getByRole("columnheader", { name: "C25" })).toHaveAttribute("aria-colindex", "26");
    expect(row?.querySelectorAll('td[data-slot="data-table-spacer"]')).toHaveLength(2);
  });

  it("windows grouped columns without pinning, cutting a group header's span, to the far end and back", () => {
    const grouped: readonly DataTableColumnDef<Line>[] = [
      {
        id: "all",
        header: "All",
        columns: Array.from({ length: 30 }, (_, index): DataTableColumnDef<Line> => ({
          id: `g${String(index)}`,
          header: `G${String(index)}`,
          accessorFn: (line: Line) => line.n + index,
          size: 100,
        })),
      },
    ];
    const details: DataTableFeature = {
      id: "details",
      requires: [],
      tableFeatures: {},
      slots: { afterRow: (row) => (row.id === "r0" ? <p>Details of r0</p> : null) },
    };
    const { container } = render(
      <ServedDataTable
        rows={lines.slice(0, 20)}
        columns={grouped}
        getRowId={idOf}
        aria-label="Grouped"
        features={[details, virtualization({ columns: true })]}
      />,
    );
    const group = screen.getByRole("columnheader", { name: "All" });
    const span = Number(group.getAttribute("colspan"));
    expect(span).toBeLessThan(30);
    expect(group.style.width).toBe("");
    const detailCell = screen.getByText("Details of r0").closest("td");
    expect(Number(detailCell?.getAttribute("colspan"))).toBe(span + 1);
    act(() => {
      viewportOf(container).scrollLeft = 4000;
      fireEvent.scroll(viewportOf(container));
    });
    expect(screen.getByRole("columnheader", { name: "G29" })).toHaveAttribute("aria-colindex", "30");
    expect(container.querySelectorAll('colgroup col[data-slot="data-table-spacer"]')).toHaveLength(1);
  });

  it("windows columns from the right in a right-to-left page", () => {
    const wide: readonly DataTableColumnDef<Line>[] = Array.from({ length: 30 }, (_, index): DataTableColumnDef<Line> => ({
      id: `c${String(index)}`,
      header: `C${String(index)}`,
      accessorFn: (line: Line) => line.n,
      size: 100,
    }));
    const { container } = render(
      <div dir="rtl">
        <ServedDataTable
          rows={lines.slice(0, 5)}
          columns={wide}
          getRowId={idOf}
          aria-label="Wide"
          features={[virtualization({ columns: true })]}
        />
      </div>,
    );
    act(() => {
      viewportOf(container).scrollLeft = -2000;
      fireEvent.scroll(viewportOf(container));
    });
    expect(screen.getByRole("columnheader", { name: "C20" })).toHaveAttribute("aria-colindex", "21");
  });

  it("reads a right-to-left page before the first move, so the first reveal scrolls towards the end", async () => {
    const wide: readonly DataTableColumnDef<Line>[] = Array.from({ length: 30 }, (_, index): DataTableColumnDef<Line> => ({
      id: `c${String(index)}`,
      header: `C${String(index)}`,
      accessorFn: (line: Line) => line.n,
      size: 100,
    }));
    const lefts: number[] = [];
    vi.spyOn(Element.prototype, "scrollTo").mockImplementation(function recordScroll(options?: ScrollToOptions | number): void {
      const left = new Map(Object.entries(Number.isFinite(options) ? {} : (options ?? {}))).get("left");
      if (Number.isFinite(left)) lefts.push(Number(left));
    });
    const user = userEvent.setup();
    render(
      <div dir="rtl">
        <ServedDataTable
          rows={lines.slice(0, 5)}
          columns={wide}
          getRowId={idOf}
          aria-label="Wide"
          features={[keyboardNavigation(), virtualization({ columns: true, width: 150, height: 40 })]}
        />
      </div>,
    );
    await user.tab();
    await user.keyboard("{End}");
    expect(lefts.length).toBeGreaterThan(0);
    expect(lefts.every((left) => left <= 0)).toBe(true);
  });

  it("says why there are no rows in a windowed body, and reaches the last row with no space after it", () => {
    const { container, rerender } = render(
      <ServedDataTable rows={[]} columns={columns} getRowId={idOf} aria-label="Lines" features={[virtualization()]} />,
    );
    expect(screen.getByRole("cell", { name: "No rows" })).toBeInTheDocument();
    rerender(<ServedDataTable rows={lines} columns={columns} getRowId={idOf} aria-label="Lines" features={[virtualization()]} />);
    scrollTo(viewportOf(container), 60_000);
    expect(mountedIds(container)).toContain("r999");
    expect(container.querySelectorAll('tr[data-slot="data-table-spacer"]')).toHaveLength(1);
  });

  it("leaves focus where the person moved it while the row was away", async () => {
    const user = userEvent.setup();
    const elsewhere: DataTableFeature = {
      id: "elsewhere",
      requires: [],
      tableFeatures: {},
      slots: { toolbarStart: () => <button type="button">Elsewhere</button> },
    };
    const { container } = render(
      <ServedDataTable
        rows={lines}
        columns={columns}
        getRowId={idOf}
        aria-label="Lines"
        features={[elsewhere, virtualization()]}
      />,
    );
    await user.click(screen.getByRole("button", { name: "Open Line 2" }));
    scrollTo(viewportOf(container), 40 * 600);
    screen.getByRole("button", { name: "Elsewhere" }).focus();
    scrollTo(viewportOf(container), 0);
    expect(screen.getByRole("button", { name: "Elsewhere" })).toHaveFocus();
  });

  it("scrolls an unwindowed row into view, and ignores an unknown row", () => {
    const jump: DataTableFeature = {
      id: "jump",
      requires: [],
      tableFeatures: {},
      slots: {
        toolbarStart: (view) => (
          <>
            <button type="button" onClick={() => view.runtime.reveal("r3")}>
              near
            </button>
            <button type="button" onClick={() => view.runtime.reveal("nope")}>
              unknown
            </button>
          </>
        ),
      },
    };
    const into = vi.spyOn(Element.prototype, "scrollIntoView");
    render(<ServedDataTable rows={lines.slice(0, 5)} columns={columns} getRowId={idOf} aria-label="Lines" features={[jump]} />);
    act(() => screen.getByRole("button", { name: "near" }).click());
    expect(into).toHaveBeenCalledWith({ block: "nearest" });
    act(() => screen.getByRole("button", { name: "unknown" }).click());
    expect(into).toHaveBeenCalledTimes(1);
  });

  it("gives focus back to the cell that had it once its row is mounted again", async () => {
    const user = userEvent.setup();
    const { container } = render(
      <ServedDataTable rows={lines} columns={columns} getRowId={idOf} aria-label="Lines" features={[virtualization()]} />,
    );
    await user.click(screen.getByRole("button", { name: "Open Line 2" }));
    expect(screen.getByRole("button", { name: "Open Line 2" })).toHaveFocus();
    scrollTo(viewportOf(container), 40 * 600);
    expect(screen.queryByRole("button", { name: "Open Line 2" })).toBeNull();
    scrollTo(viewportOf(container), 0);
    expect(screen.getByRole("button", { name: "Open Line 2" })).toHaveFocus();
  });

  it("scrolls a row into view by id and mounts it", async () => {
    const jump: DataTableFeature = {
      id: "jump",
      requires: [],
      tableFeatures: {},
      slots: {
        toolbarStart: (view) => (
          <button type="button" onClick={() => view.runtime.reveal("r700")}>
            jump
          </button>
        ),
      },
    };
    const { container } = render(
      <ServedDataTable rows={lines} columns={columns} getRowId={idOf} aria-label="Lines" features={[jump, virtualization()]} />,
    );
    act(() => screen.getByRole("button", { name: "jump" }).click());
    await waitFor(() => expect(mountedIds(container)).toContain("r700"));
  });

  it("measures a row with its detail panel as one group", () => {
    const details: DataTableFeature = {
      id: "details",
      requires: [],
      tableFeatures: {},
      slots: { afterRow: (row) => (row.id === "r1" ? <p>Details of r1</p> : null) },
    };
    render(
      <ServedDataTable
        rows={lines}
        columns={columns}
        getRowId={idOf}
        aria-label="Lines"
        features={[details, virtualization()]}
      />,
    );
    const group = screen.getByText("Details of r1").closest("tbody");
    expect(group).toHaveAttribute("data-slot", "data-table-row-group");
    expect(group?.querySelector('[data-row-id="r1"]')).not.toBeNull();
  });

  it("scrolls back to the top when the matching rows change", () => {
    const search: DataTableFeature = {
      id: "search",
      requires: [],
      tableFeatures: {},
      slots: {
        toolbarStart: (view) => (
          <button type="button" onClick={() => view.runtime.update("globalFilter", "Line", "user")}>
            narrow
          </button>
        ),
      },
    };
    const { container } = render(
      <ServedDataTable rows={lines} columns={columns} getRowId={idOf} aria-label="Lines" features={[search, virtualization()]} />,
    );
    scrollTo(viewportOf(container), 4000);
    act(() => screen.getByRole("button", { name: "narrow" }).click());
    expect(viewportOf(container).scrollTop).toBe(0);
  });

  it("passes axe and renders the same window on the server and in the browser", async () => {
    const element = (
      <ServedDataTable
        rows={lines.slice(0, 100)}
        columns={columns}
        getRowId={idOf}
        aria-label="Lines"
        features={[virtualization()]}
      />
    );
    const { container, unmount } = render(element);
    expect(await accessibilityViolations(container)).toEqual([]);
    unmount();
    const hydrated = await hydrateFromServer(element);
    expect(hydrated.html).toContain('data-slot="data-table-row-group"');
    expect(hydrated.recoverable).toEqual([]);
    expect(hydrated.consoleErrors).toBe(0);
    hydrated.unmount();
  });
});
