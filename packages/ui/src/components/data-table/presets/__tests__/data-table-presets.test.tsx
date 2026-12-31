import { gridApplied, type GridCommandResult } from "@repo/ui-kit-logic";
import { DataTable, minimalPreset, recordsPreset, rowPinning, type DataTableColumnDef } from "@repo/ui/components/data-table";
import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vite-plus/test";

import { accessibilityViolations } from "../../../../../test/axe";
import { hydrateFromServer } from "../../../../../test/server-render";

interface Person {
  readonly id: string;
  readonly name: string;
  readonly age: number;
}

const people: readonly Person[] = Array.from({ length: 12 }, (_, index): Person => ({
  id: `p${String(index)}`,
  name: `Person ${String(index)}`,
  age: 20 + index,
}));
const columns: readonly DataTableColumnDef<Person>[] = [
  { accessorKey: "name", header: "Name" },
  { accessorKey: "age", header: "Age" },
];
/** A person's id. */
const idOf = (person: Person): string => person.id;
/** The ids of the features in a list. */
const idsOf = (features: readonly { readonly id: string }[]): readonly string[] => features.map((feature) => feature.id);

describe("the DataTable presets", () => {
  it("minimal: sorting and pagination, each one optional", () => {
    expect(idsOf(minimalPreset())).toEqual(["sorting", "pagination"]);
    expect(idsOf(minimalPreset({ pagination: false }))).toEqual(["sorting"]);
    expect(idsOf([...minimalPreset({ sorting: { multi: false } }), rowPinning()])).toEqual([
      "sorting",
      "pagination",
      "rowPinning",
    ]);
  });

  it("records: the record-management features, with filters and actions only when given", () => {
    expect(idsOf(recordsPreset())).toEqual([
      "globalSearch",
      "sorting",
      "pagination",
      "columnVisibility",
      "columnOrdering",
      "columnSizing",
      "rowSelection",
      "density",
      "mobileCards",
      "keyboardNavigation",
    ]);
    const port = { execute: vi.fn((): Promise<GridCommandResult> => Promise.resolve(gridApplied("c1"))) };
    const full = recordsPreset({
      filtering: { columns: { name: { kind: "text" } } },
      rowActions: { actions: [{ id: "open", label: "Open" }] },
      bulkActions: { port, actions: [{ id: "archive", label: "Archive" }] },
      mobileCards: false,
      keyboardNavigation: { pageRows: 5 },
    });
    expect(idsOf(full)).toEqual([
      "globalSearch",
      "filtering",
      "sorting",
      "pagination",
      "columnVisibility",
      "columnOrdering",
      "columnSizing",
      "rowSelection",
      "bulkActions",
      "rowActions",
      "density",
      "keyboardNavigation",
    ]);
  });

  it("renders a records table that passes axe and hydrates cleanly", async () => {
    const element = <DataTable data={people} columns={columns} getRowId={idOf} aria-label="People" features={recordsPreset()} />;
    const { container, unmount } = render(element);
    expect(screen.getByRole("grid", { name: "People" })).toBeInTheDocument();
    expect(screen.getByRole("searchbox")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Next page" })).toBeInTheDocument();
    expect(await accessibilityViolations(container)).toEqual([]);
    unmount();
    const hydrated = await hydrateFromServer(element);
    expect(hydrated.recoverable).toEqual([]);
    expect(hydrated.consoleErrors).toBe(0);
    hydrated.unmount();
  });

  it("renders a minimal table that passes axe", async () => {
    const { container } = render(
      <DataTable data={people} columns={columns} getRowId={idOf} aria-label="People" features={minimalPreset()} />,
    );
    expect(screen.getByRole("table", { name: "People" })).toBeInTheDocument();
    expect(await accessibilityViolations(container)).toEqual([]);
  });
});
