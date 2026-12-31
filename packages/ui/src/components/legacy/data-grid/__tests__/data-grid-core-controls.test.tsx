import { useDataGrid } from "@repo/ui/components/legacy/data-grid/data-grid";
import { DataGridColumnFilter } from "@repo/ui/components/legacy/data-grid/data-grid-column-filter";
import { DataGridColumnHeader } from "@repo/ui/components/legacy/data-grid/data-grid-column-header";
import { DataGridColumnVisibility } from "@repo/ui/components/legacy/data-grid/data-grid-column-visibility";
import { mergeDataGridI18n } from "@repo/ui/components/legacy/data-grid/data-grid-i18n";
import { DataGridPagination } from "@repo/ui/components/legacy/data-grid/data-grid-pagination";
import { DataGridScrollArea } from "@repo/ui/components/legacy/data-grid/data-grid-scroll-area";
import { DataGridTable } from "@repo/ui/components/legacy/data-grid/data-grid-table";
import { act, fireEvent, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { ComponentProps, ReactNode } from "react";

import {
  all,
  manyPeople,
  nextFrame,
  one,
  renderGrid,
  type Columns,
  type GridProps,
  type Person,
} from "./data-grid-core.fixtures";

afterEach(() => vi.restoreAllMocks());

type HeaderProps = Partial<ComponentProps<typeof DataGridColumnHeader<Person, string>>>;

const headers = (ids: string[], props: HeaderProps = {}): Columns =>
  ids.map((id) => ({
    accessorKey: id,
    header: ({ column }) => <DataGridColumnHeader {...props} column={column} />,
  }));

const openMenu = async (name: string) => {
  await userEvent.click(screen.getByRole("button", { name }));
  return screen.findByRole("menu");
};
const item = (name: string) => screen.getByRole("menuitem", { name });
const order = () => all("thead th[data-col-id]").map((cell) => cell.dataset.colId);

describe("a column header", () => {
  it("cycles the sort from a bare button", () => {
    const grid = renderGrid({ columns: headers(["name"], { icon: <i>*</i> }) });
    const button = screen.getByRole("button", { name: "*name" });

    fireEvent.click(button);
    expect(grid.table().state.sorting).toEqual([{ id: "name", desc: false }]);
    fireEvent.click(button);
    expect(grid.table().state.sorting).toEqual([{ id: "name", desc: true }]);
    fireEvent.click(button);
    expect(grid.table().state.sorting).toEqual([]);
  });

  it("keeps a resizable but unsortable column a button that does nothing", () => {
    const grid = renderGrid({
      columns: [{ ...headers(["name"]).at(0), id: "name", enableSorting: false }],
      tableLayout: { columnsResizable: true },
    });

    fireEvent.click(screen.getByRole("button", { name: "name" }));

    expect(grid.table().state.sorting).toEqual([]);
  });

  it("is a plain label when there is nothing to do", () => {
    renderGrid({
      columns: [
        {
          accessorKey: "name",
          enableSorting: false,
          header: ({ column }) => <DataGridColumnHeader column={column} title="Who" icon={<i>*</i>} className="mine" />,
        },
      ],
    });

    expect(screen.getByText("Who")).toHaveClass("mine");
    expect(screen.queryByRole("button")).toBeNull();
  });

  it("sorts both ways from the menu and clears on a second pick", async () => {
    const grid = renderGrid({
      columns: headers(["name"], { filter: <span>narrow</span> }),
    });
    const sorting = () => grid.table().state.sorting;

    await openMenu("name");
    expect(screen.getByText("narrow")).toBeInTheDocument();
    await userEvent.click(item("Asc"));
    expect(sorting()).toEqual([{ id: "name", desc: false }]);
    await openMenu("name");
    await userEvent.click(item("Asc"));
    expect(sorting()).toEqual([]);
    await openMenu("name");
    await userEvent.click(item("Desc"));
    expect(sorting()).toEqual([{ id: "name", desc: true }]);
    await openMenu("name");
    await userEvent.click(item("Desc"));
    expect(sorting()).toEqual([]);
  });

  it("pins to either side, unpins from the menu, and marks the choice", async () => {
    const grid = renderGrid({
      columns: headers(["name", "team"]),
      tableLayout: { columnsPinnable: true, columnsResizable: true, dense: true },
    });
    const pinning = () => grid.table().state.columnPinning;

    await openMenu("name");
    await userEvent.click(item("Pin to left"));
    expect(pinning().start).toEqual(["name"]);
    await openMenu("name");
    await userEvent.click(item("Pin to left"));
    expect(pinning().start).toEqual([]);
    await openMenu("name");
    await userEvent.click(item("Pin to right"));
    expect(pinning().end).toEqual(["name"]);
    await openMenu("name");
    await userEvent.click(item("Pin to right"));
    expect(pinning().end).toEqual([]);
  });

  it("offers no sorting or pin section to a column that has neither", async () => {
    renderGrid({
      columns: headers(["name", "team"], { filter: <span>f</span> }).map((column) => ({
        ...column,
        enableSorting: false,
      })),
      tableLayout: { columnsMovable: true },
    });

    await openMenu("name");

    expect(screen.queryByRole("menuitem", { name: "Asc" })).toBeNull();
    expect(item("Move to left")).toHaveAttribute("aria-disabled", "true");
  });

  it("unpins from the header button and hands focus back to the menu", async () => {
    renderGrid({
      columns: headers(["name", "team", "age"]),
      tableLayout: { columnsPinnable: true, columnsResizable: true },
      options: { initialState: { columnPinning: { start: ["name"], end: [] } } },
    });
    const unpin = screen.getByRole("button", { name: /^Unpin name column$/i });
    expect(unpin.parentElement).toHaveClass("pe-4");

    fireEvent.click(unpin);
    await nextFrame();

    expect(screen.queryByRole("button", { name: /^Unpin name column$/i })).toBeNull();
    expect(screen.getByRole("button", { name: "name" })).toHaveFocus();
  });

  it("leaves no handle clearance when nothing renders after the pin", () => {
    renderGrid({
      columns: headers(["name"]),
      tableLayout: { columnsPinnable: true, columnsResizable: true },
      options: { initialState: { columnPinning: { start: ["name"], end: [] } } },
    });

    expect(screen.getByRole("button", { name: /^Unpin name column$/i }).parentElement).not.toHaveClass("pe-4");
  });

  it("gives focus to the scroll area when no header claims it", async () => {
    const Gone = () => {
      return useDataGrid().render(({ table }) => {
        const column = table.getColumn("name");
        return column?.getIsPinned() ? <DataGridColumnHeader column={column} /> : null;
      });
    };
    renderGrid({
      tableLayout: { columnsPinnable: true },
      options: { initialState: { columnPinning: { start: ["name"], end: [] } } },
      children: (
        <DataGridScrollArea>
          <Gone />
        </DataGridScrollArea>
      ),
    });
    const viewport = one('[data-slot="scroll-area-viewport"]');
    viewport.tabIndex = -1;

    fireEvent.click(screen.getByRole("button", { name: /^Unpin name column$/i }));
    await nextFrame();

    expect(viewport).toHaveFocus();
  });

  it("copes with no scroll area to fall back on", async () => {
    const Gone = () => {
      return useDataGrid().render(({ table }) => {
        const column = table.getColumn("name");
        return column?.getIsPinned() ? <DataGridColumnHeader column={column} /> : null;
      });
    };
    renderGrid({
      tableLayout: { columnsPinnable: true },
      options: { initialState: { columnPinning: { start: ["name"], end: [] } } },
      children: <Gone />,
    });

    fireEvent.click(screen.getByRole("button", { name: /^Unpin name column$/i }));
    await nextFrame();

    expect(document.body).toHaveFocus();
  });

  it("moves a column among the ones rendered beside it", async () => {
    renderGrid({
      columns: headers(["name", "team", "age"]),
      tableLayout: { columnsMovable: true },
    });

    await openMenu("name");
    expect(item("Move to left")).toHaveAttribute("aria-disabled", "true");
    await userEvent.click(item("Move to right"));
    expect(order()).toEqual(["team", "name", "age"]);
    await openMenu("age");
    expect(item("Move to right")).toHaveAttribute("aria-disabled", "true");
    await userEvent.click(item("Move to left"));
    expect(order()).toEqual(["team", "age", "name"]);
  });

  it.each(["start", "end"])("does not move a column pinned to the %s", async (side) => {
    renderGrid({
      columns: headers(["name", "team"]),
      tableLayout: { columnsMovable: true },
      options: {
        initialState: {
          columnPinning: {
            start: side === "start" ? ["name", "team"] : [],
            end: side === "end" ? ["name", "team"] : [],
          },
        },
      },
    });

    await openMenu("name");

    expect(item("Move to right")).toHaveAttribute("aria-disabled", "true");
  });

  it("hides and shows columns from a submenu", async () => {
    const grid = renderGrid({
      columns: [
        ...headers(["name"], { visibility: true }),
        { accessorKey: "team", header: "The Team" },
        { accessorKey: "age", enableHiding: false },
      ],
      tableLayout: { columnsVisibility: true },
    });

    await openMenu("name");
    await userEvent.click(item("Columns"));
    const team = await screen.findByRole("menuitemcheckbox", { name: "The Team" });
    expect(team).not.toHaveClass("capitalize");
    expect(screen.getByRole("menuitemcheckbox", { name: "name" })).toHaveClass("capitalize");
    expect(screen.queryByRole("menuitemcheckbox", { name: "age" })).toBeNull();
    await userEvent.click(team);

    expect(grid.table().state.columnVisibility).toEqual({ team: false });
  });

  it("shows the sort and grouping state it is given", () => {
    renderGrid({
      columns: headers(["name", "team"]),
      options: { initialState: { sorting: [{ id: "name", desc: true }] } },
    });

    expect(screen.getByRole("button", { name: "name" }).querySelector("svg")).toHaveClass("lucide-arrow-down");
  });
});

describe("menu sections and peers", () => {
  const only = (props: HeaderProps = {}): Columns =>
    headers(["name", "team"], props).map((column) => ({ ...column, enableSorting: false }));

  it.each<[string, GridProps, string]>([
    ["pinning", { columns: only({ icon: <i>*</i> }), tableLayout: { columnsPinnable: true } }, "Pin to left"],
    ["moving", { columns: only(), tableLayout: { columnsMovable: true } }, "Move to left"],
    ["visibility", { columns: only({ visibility: true }), tableLayout: { columnsVisibility: true } }, "Columns"],
  ])("opens on %s without a separator above it", async (_label, grid, first) => {
    renderGrid(grid);

    const menu = await openMenu(String(screen.getAllByRole("button").at(0)?.textContent));

    expect(menu.firstElementChild).toHaveTextContent(first);
  });

  it("keeps a span together and steps over it", async () => {
    renderGrid({
      columns: headers(["name", "team", "age"]).map((column, index) => ({
        ...column,
        ...(index === 1 && { meta: { headerColSpan: 2 } }),
      })),
      tableLayout: { columnsMovable: true },
    });

    await openMenu("name");
    await userEvent.click(item("Move to right"));

    expect(order()).toEqual(["team", "name"]);
  });

  it("moves a leaf only within its group, and never the group itself", async () => {
    const grid = renderGrid({
      columns: [
        {
          id: "who",
          header: ({ column }) => <DataGridColumnHeader column={column} title="Who" />,
          columns: headers(["name", "team"]),
        },
        ...headers(["age"]),
      ],
      tableLayout: { columnsMovable: true },
    });

    await openMenu("Who");
    expect(item("Move to right")).toHaveAttribute("aria-disabled", "true");
    await userEvent.keyboard("{Escape}");
    await openMenu("team");

    expect(item("Move to right")).toHaveAttribute("aria-disabled", "true");
    await userEvent.click(item("Move to left"));
    expect(
      grid
        .table()
        .getVisibleLeafColumns()
        .map((column) => column.id),
    ).toEqual(["team", "name", "age"]);
  });
});

const OPTIONS = [
  {
    label: "Operations",
    value: "ops",
    icon: ({ className }: { className?: string }) => <i className={className}>o</i>,
  },
  { label: "Development", value: "dev" },
  { label: "Quality", value: "qa" },
];

const Filter = ({ columnId }: { columnId: string }) =>
  useDataGrid().render(({ table }) => <DataGridColumnFilter column={table.getColumn(columnId)} title="Team" options={OPTIONS} />);

const option = (name: RegExp) => within(screen.getByRole("dialog")).getByRole("button", { name });

describe("the column filter", () => {
  const mount = async (children: ReactNode = <Filter columnId="team" />) => {
    const grid = renderGrid({ children });
    await userEvent.click(screen.getByRole("button", { name: /^Team/ }));
    return grid;
  };

  it("toggles values by click and key, and counts past two", async () => {
    const grid = await mount();
    const value = () => grid.table().getColumn("team")?.getFilterValue();

    await userEvent.click(option(/Operations/));
    expect(value()).toEqual(["ops"]);
    expect(option(/Operations/)).toHaveAttribute("aria-pressed", "true");
    fireEvent.keyDown(option(/Development/), { key: "Enter" });
    fireEvent.keyDown(option(/Quality/), { key: " " });
    fireEvent.keyDown(option(/Quality/), { key: "a" });
    expect(value()).toEqual(["ops", "dev", "qa"]);
    expect(screen.getByText("3 selected")).toBeInTheDocument();
    await userEvent.click(option(/Quality/));
    expect(screen.queryByText("3 selected")).toBeNull();
  });

  it.each(["click", "Enter", " "])("clears everything by %j", async (way) => {
    const grid = await mount();
    await userEvent.click(option(/Operations/));
    await userEvent.click(option(/Operations/));
    expect(grid.table().getColumn("team")?.getFilterValue()).toBeUndefined();
    await userEvent.click(option(/Operations/));
    const clear = option(/Clear filters/);

    fireEvent.keyDown(clear, { key: "a" });
    expect(grid.table().getColumn("team")?.getFilterValue()).toEqual(["ops"]);
    if (way === "click") await userEvent.click(clear);
    else fireEvent.keyDown(clear, { key: way });

    expect(grid.table().getColumn("team")?.getFilterValue()).toBeUndefined();
  });

  it("narrows the options by search, ignoring a scalar left on the column", async () => {
    const grid = renderGrid({ children: <Filter columnId="team" /> });
    act(() => grid.table().getColumn("team")?.setFilterValue("ops"));
    await userEvent.click(screen.getByRole("button", { name: /^Team/ }));
    expect(option(/Operations/)).toHaveAttribute("aria-pressed", "false");
    const search = screen.getByPlaceholderText("Team");

    await userEvent.type(search, "DEV");
    expect(screen.queryByText("Operations")).toBeNull();
    await userEvent.type(search, "zzz");
    expect(screen.getByText("No results found.")).toBeInTheDocument();
  });

  it("works without a column", async () => {
    await mount(<DataGridColumnFilter title="Team" options={OPTIONS} />);

    await userEvent.click(option(/Operations/));
    await userEvent.click(option(/Development/));

    expect(option(/Operations/)).toHaveAttribute("aria-pressed", "false");
  });
});

const PagedGrid = (props: ComponentProps<typeof DataGridPagination>, grid: GridProps = {}, pageIndex = 0): GridProps => ({
  data: manyPeople(100),
  options: { initialState: { pagination: { pageIndex, pageSize: 5 } } },
  ...grid,
  children: <DataGridPagination {...props} />,
});

const pageLabels = () => screen.queryAllByRole("button", { name: /^Go to page/ }).map((button) => button.textContent);

describe("pagination", () => {
  it("steps, jumps over an ellipsis, and ignores the current page", async () => {
    const grid = renderGrid(PagedGrid({}));
    const page = () => grid.table().state.pagination.pageIndex;
    expect(screen.getByText("1 - 5 of 100")).toBeInTheDocument();
    expect(pageLabels()).toEqual(["1", "2", "3", "4", "5", "...", "20"]);

    fireEvent.click(screen.getByRole("button", { name: "Go to page 1" }));
    expect(page()).toBe(0);
    fireEvent.click(screen.getByRole("button", { name: "Go to page 6" }));
    expect(page()).toBe(5);
    expect(pageLabels()).toEqual(["1", "...", "5", "6", "7", "...", "20"]);
    fireEvent.click(screen.getByRole("button", { name: "Go to next page" }));
    expect(page()).toBe(6);
    fireEvent.click(screen.getByRole("button", { name: "Go to previous page" }));
    expect(page()).toBe(5);
    fireEvent.click(screen.getByRole("button", { name: "Go to page 20" }));
    expect(pageLabels()).toEqual(["1", "...", "16", "17", "18", "19", "20"]);
  });

  it.each([
    [0, ["1", "2", "3", "4", "...", "20"]],
    [3, ["1", "2", "3", "4", "5", "...", "20"]],
    [7, ["1", "2", "3", "4", "5"]],
  ])("shows the window of a narrow limit (%i)", (moreLimit, expected) => {
    renderGrid(PagedGrid({ moreLimit }, expected.length === 5 ? { data: manyPeople(25) } : {}));

    if (moreLimit === 0) expect(pageLabels()).toEqual(["1", "2", "3", "...", "20"]);
    else expect(pageLabels()).toEqual(moreLimit === 3 ? ["1", "2", "3", "...", "20"] : expected);
  });

  it("fills in a template and keeps quiet with one page", () => {
    renderGrid(PagedGrid({ info: "{from}..{to}/{count}", moreLimit: undefined }, { data: [] }));

    expect(screen.getByText("0..0/0")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Go to/ })).toBeNull();
  });

  it("offers no page sizes when the list is explicitly left out", async () => {
    renderGrid(PagedGrid({ sizes: undefined }));

    await userEvent.click(screen.getByRole("combobox"));

    expect(screen.queryAllByRole("option")).toHaveLength(0);
  });

  it("changes the page size", async () => {
    const grid = renderGrid(PagedGrid({ sizes: [5, 20], className: "mine" }));
    expect(one('[data-slot="data-grid-pagination"]')).toHaveClass("mine");

    await userEvent.click(screen.getByRole("combobox", { name: "Rows per page" }));
    await userEvent.click(await screen.findByRole("option", { name: "20" }));

    expect(grid.table().state.pagination.pageSize).toBe(20);
  });

  it("shows skeletons while loading", () => {
    renderGrid(PagedGrid({ sizesSkeleton: <b>sizes</b>, infoSkeleton: <b>info</b> }, { isLoading: true }));

    expect(screen.getByText("sizes")).toBeInTheDocument();
    expect(screen.getByText("info")).toBeInTheDocument();
  });
});

describe("column visibility and labels", () => {
  const Toggle = () =>
    useDataGrid().render(({ table }) => (
      <>
        <DataGridColumnVisibility table={table} trigger={<button type="button">cols</button>} />
        <DataGridTable />
      </>
    ));

  it("toggles a column", async () => {
    renderGrid({
      columns: [{ accessorKey: "name" }, { accessorKey: "team", header: "The Team" }],
      children: <Toggle />,
    });

    await openMenu("cols");
    const name = screen.getByRole("menuitemcheckbox", { name: "name" });
    expect(name).toHaveClass("capitalize");
    expect(screen.getByRole("menuitemcheckbox", { name: "The Team" })).not.toHaveClass("capitalize");
    await userEvent.click(name);

    expect(order()).toEqual(["team"]);
  });

  it("keeps the frozen defaults until a label is replaced", () => {
    expect(mergeDataGridI18n({})).toBe(mergeDataGridI18n());
    expect(Object.isFrozen(mergeDataGridI18n().labels)).toBe(true);

    const { labels } = mergeDataGridI18n({ labels: { loading: "Hang on" } });

    expect(labels.loading).toBe("Hang on");
    expect(labels.filterSelectedCount(3)).toBe("3 selected");
    expect(labels.unpinColumn("A")).toBe("Unpin A column");
  });
});
