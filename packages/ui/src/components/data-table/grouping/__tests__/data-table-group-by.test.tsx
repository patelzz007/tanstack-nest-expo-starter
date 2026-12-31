import type { GroupNode } from "@repo/ui-kit-logic";
import { DEFAULT_GROUPING_LABELS } from "@repo/ui/components/data-table";
import type { GroupFilterState, GroupingLevelState } from "@repo/ui/components/data-table";
import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, type Mock, vi } from "vite-plus/test";

import { groupName, keyText } from "../../analytics/group-names";
import { columnName, DataTableGroupBy, type DataTableGroupByProps, type GroupByAggregate } from "../data-table-group-by";

const COLUMNS = [
  { id: "region", label: "Region" },
  { id: "product", label: "Product" },
];

const AGGREGATES: readonly GroupByAggregate[] = [
  { column: "amount", aggregator: "sum", label: "Sum of Amount" },
  { column: "quantity", aggregator: "max", label: "Max of Qty" },
];

/** Renders the control with spies for its changes. */
function renderControl(overrides: Partial<DataTableGroupByProps> = {}): {
  readonly onLevelsChange: Mock<(levels: readonly GroupingLevelState[]) => void>;
  readonly onFiltersChange: Mock<(filters: readonly GroupFilterState[]) => void>;
  readonly rerender: (next: Partial<DataTableGroupByProps>) => void;
} {
  const onLevelsChange = vi.fn<(levels: readonly GroupingLevelState[]) => void>();
  const onFiltersChange = vi.fn<(filters: readonly GroupFilterState[]) => void>();
  const props: DataTableGroupByProps = {
    columns: COLUMNS,
    aggregates: AGGREGATES,
    levels: [{ column: "region" }, { column: "product" }],
    onLevelsChange,
    filters: [],
    onFiltersChange,
    labels: DEFAULT_GROUPING_LABELS,
    ...overrides,
  };
  const view = render(<DataTableGroupBy {...props} />);
  fireEvent.click(screen.getByRole("button", { name: /Grouped by|Group by/u }));
  return {
    onLevelsChange,
    onFiltersChange,
    rerender: (next: Partial<DataTableGroupByProps>): void => view.rerender(<DataTableGroupBy {...props} {...next} />),
  };
}

describe("DataTableGroupBy", () => {
  it("changes one level's order and keeps the others", () => {
    const { onLevelsChange } = renderControl();
    fireEvent.change(screen.getByLabelText("Order of Product groups"), { target: { value: "aggregate-1-desc" } });
    expect(onLevelsChange).toHaveBeenLastCalledWith([
      { column: "region" },
      { column: "product", sort: { by: "aggregate", column: "quantity", aggregator: "max", direction: "desc" } },
    ]);
    fireEvent.change(screen.getByLabelText("Order of Region groups"), { target: { value: "key-desc" } });
    expect(onLevelsChange).toHaveBeenLastCalledWith([
      { column: "region", sort: { by: "key", direction: "desc" } },
      { column: "product" },
    ]);
  });

  it("shows an order by an aggregate it does not offer as by name, and reads an unknown choice the same way", () => {
    const { onLevelsChange } = renderControl({
      levels: [{ column: "region", sort: { by: "aggregate", column: "amount", aggregator: "median", direction: "asc" } }],
    });
    const order = screen.getByLabelText("Order of Region groups");
    expect(order).toHaveValue("key-asc");
    fireEvent.change(order, { target: { value: "key-desc" } });
    fireEvent.change(order, { target: { value: "key-asc" } });
    expect(onLevelsChange).toHaveBeenLastCalledWith([{ column: "region", sort: { by: "key", direction: "asc" } }]);
  });

  it("names a filter on an aggregate it does not offer by its ids", () => {
    renderControl({ filters: [{ id: "f", column: "price", aggregator: "min", operator: "lt", value: "3" }] });
    expect(screen.getByText("min price < 3")).toBeInTheDocument();
  });

  it("refuses an aggregate that is no longer offered, and filters the deepest level when its level is gone", () => {
    const { onFiltersChange, rerender } = renderControl();
    fireEvent.change(screen.getByLabelText("Aggregate"), { target: { value: "1" } });
    fireEvent.change(screen.getByLabelText("Level"), { target: { value: "1" } });
    rerender({ aggregates: AGGREGATES.slice(0, 1) });
    fireEvent.change(screen.getByLabelText("Value"), { target: { value: "2" } });
    fireEvent.click(screen.getByRole("button", { name: "Add filter" }));
    expect(onFiltersChange).not.toHaveBeenCalled();
    expect(screen.getByText("Enter a number, such as 100 or -2.5.")).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText("Aggregate"), { target: { value: "0" } });
    rerender({ aggregates: AGGREGATES.slice(0, 1), levels: [{ column: "region" }] });
    fireEvent.change(screen.getByLabelText("Value"), { target: { value: "2" } });
    fireEvent.click(screen.getByRole("button", { name: "Add filter" }));
    expect(onFiltersChange).toHaveBeenLastCalledWith([
      expect.objectContaining({ column: "amount", depth: undefined, value: "2" }),
    ]);
  });

  it("names a column it does not know by its id", () => {
    expect(columnName(COLUMNS, "gone")).toBe("gone");
  });
});

describe("group names", () => {
  it("names a group of a level it does not know by the level's field", () => {
    const node: GroupNode<string> = {
      id: "x",
      field: "gone",
      key: { kind: "null" },
      path: [],
      depth: 0,
      rowCount: 0,
      rowIndexes: [],
      members: [],
      aggregates: [],
      children: [],
    };
    expect(groupName(node, [], DEFAULT_GROUPING_LABELS)).toBe("gone: (No value)");
    expect(keyText({ kind: "empty" }, DEFAULT_GROUPING_LABELS)).toBe("(Blank)");
  });
});
