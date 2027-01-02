import { GRID_FILTER_MAX_CHILDREN, type GridFilterCondition, type GridFilterGroup } from "@repo/contracts";
import type { GridFilterPreset, GridQuickFilter } from "@repo/ui-kit-logic";
import { DataTableQuickFilters } from "@repo/ui/components/data-table/quick-filters/data-table-quick-filters";
import type { FilterAndSearch } from "@repo/ui/internal/data-grid/features/quick-filters/quick-filters";
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import * as React from "react";
import { renderToString } from "react-dom/server";

import { accessibilityViolations } from "../../../../../test/axe";

const OPEN: GridFilterCondition = { kind: "condition", field: "status", operator: "in", values: ["open"] };
const MINE: GridFilterCondition = { kind: "condition", field: "owner", operator: "eq", value: "me" };
const QUICK: readonly GridQuickFilter[] = [
  { id: "open", label: "Open", node: OPEN },
  { id: "mine", label: "Mine", node: MINE },
];
const PRESETS: readonly GridFilterPreset[] = [
  { id: "milk", label: "Milk runs", filter: { kind: "group", combinator: "and", children: [OPEN] }, search: "milk" },
];

afterEach(() => {
  cleanup();
});

/** The control with its filter and search kept in state. */
function Harness({ initial }: { readonly initial: FilterAndSearch }): React.JSX.Element {
  const [current, setCurrent] = React.useState(initial);
  return (
    <>
      <output data-testid="state">{JSON.stringify(current)}</output>
      <DataTableQuickFilters quickFilters={QUICK} presets={PRESETS} current={current} onChange={setCurrent} />
    </>
  );
}

/** The state the harness holds. */
function state(): string {
  return screen.getByTestId("state").textContent;
}

describe("DataTableQuickFilters", () => {
  it("adds and removes quick filters alongside what else is filtered", async () => {
    const user = userEvent.setup();
    const other: GridFilterCondition = { kind: "condition", field: "title", operator: "contains", value: "a" };
    render(<Harness initial={{ filter: { kind: "group", combinator: "and", children: [other] }, search: "x" }} />);
    const open = screen.getByRole("button", { name: "Open" });
    expect(open).toHaveAttribute("aria-pressed", "false");
    await user.click(open);
    expect(open).toHaveAttribute("aria-pressed", "true");
    expect(JSON.parse(state())).toEqual({ filter: { kind: "group", combinator: "and", children: [other, OPEN] }, search: "x" });
    await user.click(screen.getByRole("button", { name: "Mine" }));
    await user.click(open);
    expect(JSON.parse(state())).toEqual({ filter: { kind: "group", combinator: "and", children: [other, MINE] }, search: "x" });
  });

  it("applies a preset, shows it pressed, and clears it when clicked again", async () => {
    const user = userEvent.setup();
    render(<Harness initial={{ filter: null, search: "" }} />);
    const preset = screen.getByRole("button", { name: "Milk runs" });
    await user.click(preset);
    expect(preset).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByRole("button", { name: "Open" })).toHaveAttribute("aria-pressed", "true");
    expect(JSON.parse(state())).toMatchObject({ search: "milk" });
    await user.click(preset);
    expect(JSON.parse(state())).toEqual({ filter: null, search: "" });
  });

  it("disables a quick filter that would overfill the filter, with the reason", () => {
    const full: GridFilterGroup = {
      kind: "group",
      combinator: "and",
      children: Array.from({ length: GRID_FILTER_MAX_CHILDREN }, (_unused, index): GridFilterCondition => ({
        kind: "condition",
        field: "title",
        operator: "contains",
        value: `t${String(index)}`,
      })),
    };
    render(<Harness initial={{ filter: full, search: "" }} />);
    const open = screen.getByRole("button", { name: "Open" });
    expect(open).toBeDisabled();
    expect(open).toHaveAccessibleDescription("The filter is full. Turn a filter off to add another.");
  });

  it("shows only what it is given, nothing when given nothing, and passes axe", async () => {
    const { container, rerender } = render(<DataTableQuickFilters current={{ filter: null, search: "" }} onChange={vi.fn()} />);
    expect(container).toBeEmptyDOMElement();
    rerender(
      <DataTableQuickFilters
        presets={PRESETS}
        current={{ filter: null, search: "" }}
        onChange={vi.fn()}
        labels={{ presets: "Vues" }}
      />,
    );
    expect(screen.getByRole("group", { name: "Vues" })).toBeInTheDocument();
    expect(screen.queryByRole("group", { name: "Quick filters" })).toBeNull();
    rerender(<DataTableQuickFilters quickFilters={QUICK} current={{ filter: null, search: "" }} onChange={vi.fn()} />);
    expect(screen.queryByRole("group", { name: "Presets" })).toBeNull();
    expect(await accessibilityViolations(container)).toEqual([]);
  });

  it("renders the same pressed state on the server", () => {
    const html = renderToString(
      <DataTableQuickFilters
        quickFilters={QUICK}
        current={{ filter: { kind: "group", combinator: "and", children: [MINE] }, search: "" }}
        onChange={vi.fn()}
      />,
    );
    expect(html).toContain('aria-pressed="true"');
  });
});
