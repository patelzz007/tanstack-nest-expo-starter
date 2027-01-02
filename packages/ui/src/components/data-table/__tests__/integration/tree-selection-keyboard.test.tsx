// Spec §11.5 and plan 4.5: tree rows + selection + keyboard navigation, operated from the keyboard alone.

import type { GridRowSelection } from "@repo/ui-kit-logic";
import { expanding, keyboardNavigation, rowSelection, type DataTableColumnDef } from "@repo/ui/components/data-table";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vite-plus/test";

import { accessibilityViolations } from "../../../../../test/axe";
import { ServedDataTable } from "../../../../../test/served-data-table";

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
      { id: "web", name: "Web", size: 5 },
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

/** The ids of the body rows, top to bottom. */
function rowIds(): readonly string[] {
  return [...document.querySelectorAll("tbody tr[data-row-id]")].map((row) => row.getAttribute("data-row-id") ?? "");
}

describe("tree rows, selection and the keyboard together", () => {
  it("opens a branch, selects a child and moves between rows with the keys alone", async () => {
    const user = userEvent.setup();
    const onRowSelectionChange = vi.fn<(next: GridRowSelection) => void>();
    const { container } = render(
      <ServedDataTable
        rows={teams}
        columns={columns}
        getRowId={idOf}
        getSubRows={childrenOf}
        aria-label="Teams"
        features={[expanding(), rowSelection(), keyboardNavigation()]}
        onRowSelectionChange={onRowSelectionChange}
      />,
    );
    // A navigable tree is a treegrid.
    expect(screen.getByRole("treegrid", { name: "Teams" })).toBeInTheDocument();
    // Past the toolbar's "Expand all", the grid's one tab stop is the header's "select all" checkbox.
    await user.tab();
    expect(screen.getByRole("button", { name: "Expand all" })).toHaveFocus();
    await user.tab();
    expect(screen.getByRole("checkbox", { name: /Select all rows/u })).toHaveFocus();
    // Down to Engineering's row, then right to its name, whose only control is the branch toggle.
    await user.keyboard("{ArrowDown}{ArrowRight}");
    const toggle = screen.getByRole("button", { name: "Expand Engineering" });
    expect(toggle).toHaveFocus();
    await user.keyboard("{Enter}");
    expect(rowIds()).toEqual(["eng", "web", "api", "ops"]);
    const apiRow = document.querySelector('[data-row-id="api"]');
    expect(apiRow).toHaveAttribute("aria-level", "2");
    expect(apiRow).toHaveAttribute("aria-posinset", "2");
    expect(apiRow).toHaveAttribute("aria-setsize", "2");
    expect(document.querySelector('[data-row-id="ops"]')).toHaveAttribute("aria-level", "1");
    // The rows say their place, so the cells no longer repeat it in words.
    expect(apiRow?.textContent).not.toContain("level");
    // Down to Web, back to its checkbox, and select it.
    await user.keyboard("{ArrowDown}{ArrowLeft}");
    const web = screen.getByRole("checkbox", { name: "Select row web" });
    expect(web).toHaveFocus();
    await user.keyboard(" ");
    expect(web).toBeChecked();
    expect(onRowSelectionChange).toHaveBeenCalled();
    // Up and back to the branch's toggle: closing it hides the selected child, and the selection stays.
    await user.keyboard("{ArrowUp}{ArrowRight}{Enter}");
    expect(rowIds()).toEqual(["eng", "ops"]);
    await user.keyboard("{Enter}");
    expect(screen.getByRole("checkbox", { name: "Select row web" })).toBeChecked();
    expect(await accessibilityViolations(container)).toEqual([]);
  });
});
