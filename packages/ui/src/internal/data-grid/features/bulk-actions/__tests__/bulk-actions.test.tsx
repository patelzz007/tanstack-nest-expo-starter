import { createMemoryGridWarnings, gridApplied, type GridBulkActionCommand, type GridCommandPort } from "@repo/ui-kit-logic";
import { type GridColumnDef, useGrid } from "@repo/ui/internal/data-grid";
import { bulkActions } from "@repo/ui/internal/data-grid/features/bulk-actions/bulk-actions";
import { DEFAULT_BULK_ACTIONS_LABELS } from "@repo/ui/internal/data-grid/features/bulk-actions/bulk-actions-labels";
import { newGridCommandId } from "@repo/ui/internal/data-grid/features/bulk-actions/grid-command-id";
import { rowSelection } from "@repo/ui/internal/data-grid/features/row-selection/row-selection";
import { renderHook } from "@testing-library/react";
import { describe, expect, it } from "vite-plus/test";

interface Item {
  readonly id: string;
}

const columns: readonly GridColumnDef<Item>[] = [{ accessorKey: "id", header: "Id" }];
const port: GridCommandPort<GridBulkActionCommand> = {
  execute: (command: GridBulkActionCommand) => Promise.resolve(gridApplied(command.commandId)),
};

describe("bulkActions", () => {
  it("needs row selection: without it, it warns and stays off", () => {
    const warnings = createMemoryGridWarnings();
    const feature = bulkActions({ port, actions: [{ id: "archive", label: "Archive" }] });
    const { result } = renderHook(() =>
      useGrid<Item>({ data: [{ id: "a" }], columns, getRowId: (item: Item) => item.id, features: [feature], warnings }),
    );
    expect(result.current.features.has("bulkActions")).toBe(false);
    expect(warnings.list().length).toBeGreaterThan(0);
    expect(result.current.config.bulkActions).toBeUndefined();
  });

  it("carries its port, actions and English copy when row selection is on", () => {
    const feature = bulkActions({ port, actions: [{ id: "archive", label: "Archive" }], labels: { clear: "Deselect" } });
    const { result } = renderHook(() =>
      useGrid<Item>({
        data: [{ id: "a" }],
        columns,
        getRowId: (item: Item) => item.id,
        features: [rowSelection(), feature],
        warnings: createMemoryGridWarnings(),
      }),
    );
    expect(result.current.features.has("bulkActions")).toBe(true);
    expect(result.current.config.bulkActions?.port).toBe(port);
    expect(result.current.config.bulkActions?.labels).toEqual({ ...DEFAULT_BULK_ACTIONS_LABELS, clear: "Deselect" });
    expect(DEFAULT_BULK_ACTIONS_LABELS.confirmTitle("Archive", 1)).toBe("Archive 1 row?");
  });

  it("names each command once", () => {
    expect(newGridCommandId()).not.toBe(newGridCommandId());
  });
});
