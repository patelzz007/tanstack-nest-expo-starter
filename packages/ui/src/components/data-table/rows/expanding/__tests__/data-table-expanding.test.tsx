import { type DataTableColumnDef, type DataTableFeature } from "@repo/ui/components/data-table";
import { expanding } from "@repo/ui/internal/data-grid/features/expanding/expanding";
import { rowSelectionFeature } from "@tanstack/react-table";
import { act, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vite-plus/test";

import { accessibilityViolations } from "../../../../../../test/axe";
import { ServedDataTable } from "../../../../../../test/served-data-table";
import { hydrateFromServer } from "../../../../../../test/server-render";

interface Team {
  readonly id: string;
  readonly name: string;
  readonly size: number;
  readonly children?: readonly Team[];
}

const teams: readonly Team[] = [
  {
    id: "eng",
    name: "Engineering",
    size: 12,
    children: [
      { id: "web", name: "Web", size: 5, children: [{ id: "ui", name: "UI", size: 2 }] },
      { id: "api", name: "API", size: 4 },
    ],
  },
  { id: "ops", name: "Operations", size: 3 },
];
const columns: readonly DataTableColumnDef<Team>[] = [
  { accessorKey: "name", header: "Team" },
  { accessorKey: "size", header: "People" },
];
/** A team's id. */
const idOf = (team: Team): string => team.id;
/** A team's sub-teams. */
const childrenOf = (team: Team): readonly Team[] | undefined => team.children;

/** The body row of `id`. */
function rowOf(id: string): HTMLElement {
  const row = screen.getAllByRole("row").find((element) => element.getAttribute("data-row-id") === id);
  if (row === undefined) throw new Error(`no row ${id}`);
  return row;
}

/** The ids of the body rows, top to bottom. */
function rowIds(): readonly (string | null)[] {
  return screen
    .getAllByRole("row")
    .slice(1)
    .map((row) => row.getAttribute("data-row-id"));
}

/** The announcer's text. */
function announced(container: HTMLElement): string {
  return container.querySelector('[data-slot="data-table-announcer"]')?.textContent ?? "";
}

/** Renders the teams as a tree. */
function renderTeams(features: readonly DataTableFeature[] = [expanding()]): { readonly container: HTMLElement } {
  return render(
    <ServedDataTable
      rows={teams}
      columns={columns}
      getRowId={idOf}
      getSubRows={childrenOf}
      aria-label="Teams"
      features={features}
    />,
  );
}

describe("DataTable tree rows", () => {
  it("opens and closes a row by its toggle, giving each row its level and place among its siblings", async () => {
    const user = userEvent.setup();
    renderTeams();
    expect(rowIds()).toEqual(["eng", "ops"]);
    const toggle = screen.getByRole("button", { name: "Expand Engineering" });
    expect(toggle).toHaveAttribute("aria-expanded", "false");
    expect(rowOf("eng")).toHaveAttribute("data-level", "1");
    expect(rowOf("eng")).toHaveAttribute("data-setsize", "2");
    expect(rowOf("ops")).toHaveAttribute("data-posinset", "2");
    expect(within(rowOf("ops")).queryByRole("button")).toBeNull();
    await user.click(toggle);
    expect(toggle).toHaveAttribute("aria-expanded", "true");
    expect(rowIds()).toEqual(["eng", "web", "api", "ops"]);
    expect(rowOf("api")).toHaveAttribute("data-level", "2");
    expect(rowOf("api")).toHaveAttribute("data-posinset", "2");
    expect(rowOf("api")).toHaveAttribute("data-setsize", "2");
    expect(rowOf("api")).toHaveAttribute("data-depth", "1");
    const indent = rowOf("api").querySelector<HTMLElement>('[data-slot="data-table-tree-cell"]');
    expect(indent?.style.getPropertyValue("--data-table-depth")).toBe("1");
    expect(indent).toHaveClass("ps-[calc(var(--data-table-depth)*1.25rem)]");
    expect(within(rowOf("api")).getByRole("cell", { name: "API, level 2, 2 of 2" })).toBeInTheDocument();
    await user.click(toggle);
    expect(rowIds()).toEqual(["eng", "ops"]);
  });

  it("is a tree from the keyboard: Enter and Space toggle, ArrowRight opens, ArrowLeft closes or goes to the parent", async () => {
    const user = userEvent.setup();
    renderTeams();
    await user.tab();
    expect(screen.getByRole("button", { name: "Expand all" })).toHaveFocus();
    await user.tab();
    const eng = screen.getByRole("button", { name: "Expand Engineering" });
    expect(eng).toHaveFocus();
    await user.keyboard("{ArrowRight}");
    expect(eng).toHaveAttribute("aria-expanded", "true");
    await user.keyboard("{ArrowRight}");
    expect(eng).toHaveAttribute("aria-expanded", "true");
    await user.tab();
    const web = screen.getByRole("button", { name: "Expand Web" });
    expect(web).toHaveFocus();
    await user.keyboard("{Enter}");
    expect(rowIds()).toEqual(["eng", "web", "ui", "api", "ops"]);
    expect(rowOf("ui")).toHaveAttribute("data-level", "3");
    await user.keyboard("{ArrowLeft}");
    expect(web).toHaveAttribute("aria-expanded", "false");
    await user.keyboard("{ArrowDown}");
    expect(web).toHaveFocus();
    await user.keyboard("{ArrowLeft}");
    expect(eng).toHaveFocus();
    await user.keyboard("{ArrowLeft}");
    expect(eng).toHaveAttribute("aria-expanded", "false");
    await user.keyboard("{ArrowLeft}");
    expect(eng).toHaveFocus();
    await user.keyboard(" ");
    expect(eng).toHaveAttribute("aria-expanded", "true");
  });

  it("opens and closes every row from the toolbar, announcing it, and shows no such button for flat rows", async () => {
    const user = userEvent.setup();
    const onExpandedChange = vi.fn();
    const { container } = render(
      <ServedDataTable
        rows={teams}
        columns={columns}
        getRowId={idOf}
        getSubRows={childrenOf}
        aria-label="Teams"
        features={[expanding({ labels: { expandAll: "Open all" } })]}
        onExpandedChange={onExpandedChange}
      />,
    );
    await user.click(screen.getByRole("button", { name: "Open all" }));
    expect(rowIds()).toEqual(["eng", "web", "ui", "api", "ops"]);
    expect(onExpandedChange).toHaveBeenLastCalledWith(true, { slice: "expanded", source: "user" });
    await act(async () => Promise.resolve());
    expect(announced(container)).toBe("Every row is expanded");
    await user.click(screen.getByRole("button", { name: "Collapse all" }));
    expect(rowIds()).toEqual(["eng", "ops"]);
    await act(async () => Promise.resolve());
    expect(announced(container)).toBe("Every row is collapsed");
  });

  it("shows no expand-all button and no toggles when no row has children", () => {
    render(
      <ServedDataTable rows={teams.slice(1)} columns={columns} getRowId={idOf} aria-label="Teams" features={[expanding()]} />,
    );
    expect(screen.queryByRole("button")).toBeNull();
    expect(rowOf("ops")).toHaveAttribute("data-level", "1");
  });

  it("names rows as the consumer says, and wraps the first leaf column inside a group, keeping its own cell", async () => {
    const user = userEvent.setup();
    const grouped: readonly DataTableColumnDef<Team>[] = [
      {
        id: "who",
        header: "Who",
        columns: [{ accessorKey: "name", header: "Team", cell: (context) => <em>{context.getValue<string>()}</em> }],
      },
      { accessorKey: "size", header: "People", cell: "many" },
    ];
    render(
      <ServedDataTable
        rows={teams}
        columns={grouped}
        getRowId={idOf}
        getSubRows={childrenOf}
        aria-label="Teams"
        features={[expanding({ rowLabel: (row) => `team ${row.id}` })]}
      />,
    );
    await user.click(screen.getByRole("button", { name: "Expand team eng" }));
    expect(within(rowOf("web")).getByText("Web").tagName).toBe("EM");
    expect(within(rowOf("web")).getAllByText("many")).toHaveLength(1);
  });

  it("keeps the tree and its keys working with row selection, a selected parent selecting its children", async () => {
    const user = userEvent.setup();
    const selecting: DataTableFeature = {
      id: "rowSelection",
      requires: [],
      tableFeatures: { rowSelectionFeature },
      tableOptions: { enableRowSelection: true, enableSubRowSelection: true },
      slots: {
        leadingColumns: () => [
          {
            id: "select",
            header: () => <span className="sr-only">Select</span>,
            cell: ({ row }) => (
              <input
                type="checkbox"
                aria-label={`Select ${row.id}`}
                checked={row.getIsSelected()}
                onChange={row.getToggleSelectedHandler()}
              />
            ),
          },
        ],
      },
    };
    renderTeams([selecting, expanding()]);
    await user.tab();
    await user.tab();
    expect(screen.getByRole("checkbox", { name: "Select eng" })).toHaveFocus();
    await user.keyboard(" ");
    await user.tab();
    expect(screen.getByRole("button", { name: "Expand Engineering" })).toHaveFocus();
    await user.keyboard("{ArrowRight}");
    expect(rowOf("eng")).toHaveAttribute("data-state", "selected");
    expect(rowOf("web")).toHaveAttribute("data-state", "selected");
    expect(screen.getByRole("checkbox", { name: "Select api" })).toBeChecked();
    await user.tab();
    expect(screen.getByRole("checkbox", { name: "Select web" })).toHaveFocus();
    await user.keyboard(" ");
    expect(rowOf("web")).not.toHaveAttribute("data-state");
    await user.tab();
    await user.keyboard("{ArrowLeft}");
    expect(screen.getByRole("button", { name: "Expand Engineering" })).toHaveFocus();
  });

  it("passes axe and renders an open tree on the server with the same markup", async () => {
    const element = (
      <ServedDataTable
        rows={teams}
        columns={columns}
        getRowId={idOf}
        getSubRows={childrenOf}
        aria-label="Teams"
        features={[expanding()]}
        initialState={{ expanded: { eng: true } }}
      />
    );
    const { container, unmount } = render(element);
    expect(await accessibilityViolations(container)).toEqual([]);
    unmount();
    const hydrated = await hydrateFromServer(element);
    expect(hydrated.html).toContain("level 2, 1 of 2");
    expect(hydrated.recoverable).toEqual([]);
    expect(hydrated.consoleErrors).toBe(0);
    hydrated.unmount();
  });
});
