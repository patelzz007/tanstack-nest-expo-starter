import { SavedViewSnapshotSchema } from "@repo/ui-kit-logic";
import {
  gridStateFromSnapshot,
  type SavedViewGridState,
  snapshotFromGridState,
} from "@repo/ui/internal/data-grid/features/saved-views/saved-view-state";
import { describe, expect, it } from "vite-plus/test";

const state: SavedViewGridState = {
  sorting: [
    { id: "due", desc: false },
    { id: "revenue", desc: true },
  ],
  columnFilters: [
    { id: "status", value: ["open", "won"] },
    { id: "revenue", value: { min: 10, max: null } },
  ],
  globalFilter: "acme",
  columnVisibility: { notes: false },
  columnOrder: ["title", "due", "revenue"],
  columnSizing: { title: 240 },
  columnPinning: { start: ["title"], end: [] },
  density: "compact",
  grouping: ["status"],
};

describe("snapshotFromGridState", () => {
  it("keeps the sort, the filters, the search, the columns, the density and the grouping, as a valid snapshot", () => {
    const { snapshot, droppedFilters } = snapshotFromGridState(state);
    expect(droppedFilters).toEqual([]);
    expect(snapshot).toEqual({
      query: {
        sorting: [
          { columnId: "due", direction: "asc", nulls: null },
          { columnId: "revenue", direction: "desc", nulls: null },
        ],
        filters: [
          { columnId: "status", value: ["open", "won"] },
          { columnId: "revenue", value: { min: 10, max: null } },
        ],
        globalSearch: "acme",
      },
      layout: {
        columns: {
          order: ["title", "due", "revenue"],
          widths: { title: 240 },
          visibility: { notes: false },
          pinning: { start: ["title"], end: [] },
        },
        density: "compact",
      },
      grouping: ["status"],
    });
    expect(SavedViewSnapshotSchema.safeParse(snapshot).success).toBe(true);
  });

  it("leaves out, and names, a filter whose value a store cannot keep", () => {
    const { snapshot, droppedFilters } = snapshotFromGridState({
      ...state,
      columnFilters: [
        { id: "due", value: new Date(0) },
        { id: "title", value: "milk" },
      ],
    });
    expect(droppedFilters).toEqual(["due"]);
    expect(snapshot.query.filters).toEqual([{ columnId: "title", value: "milk" }]);
  });
});

describe("gridStateFromSnapshot", () => {
  it("gives back the slices it was made from", () => {
    expect(gridStateFromSnapshot(snapshotFromGridState(state).snapshot, "default")).toEqual(state);
  });

  it("uses the grid's own density when the view keeps none", () => {
    const { snapshot } = snapshotFromGridState(state);
    const restored = gridStateFromSnapshot({ ...snapshot, layout: { ...snapshot.layout, density: null } }, "spacious");
    expect(restored.density).toBe("spacious");
  });
});
