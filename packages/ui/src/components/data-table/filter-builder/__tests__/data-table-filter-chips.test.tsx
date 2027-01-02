import type { GridFilterGroup, GridFilterNode } from "@repo/contracts";
import {
  type GridDayFilterError,
  gridInstantDayFilter,
  gridInstantDayRangeFilter,
  type GridResult,
  startOfLocalDateInTimeZone,
} from "@repo/ui-kit-logic";
import { DataTableFilterChips } from "@repo/ui/components/data-table/filter-builder/data-table-filter-chips";
import { filterChipsOf, filterWithoutChip } from "@repo/ui/internal/data-grid/features/filter-builder/filter-chips";
import type { FilterBuilderField } from "@repo/ui/internal/data-grid/features/filter-builder/filter-draft";
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import * as React from "react";

import { accessibilityViolations } from "../../../../../test/axe";

const KL = "Asia/Kuala_Lumpur";
const FIELDS: readonly FilterBuilderField[] = [
  { id: "title", label: "Title", kind: "text", options: [] },
  { id: "estimate", label: "Estimate", kind: "number", options: [] },
  { id: "done", label: "Done", kind: "boolean", options: [] },
  { id: "createdAt", label: "Created", kind: "instant", options: [] },
  { id: "due", label: "Due", kind: "date", options: [] },
  {
    id: "status",
    label: "Status",
    kind: "enum",
    options: [
      { value: "open", label: "Open" },
      { value: "closed", label: "Closed" },
    ],
  },
];

afterEach(() => {
  cleanup();
});

/** A day filter node, or a failing test. */
function day(result: GridResult<GridFilterNode, GridDayFilterError>): GridFilterNode {
  if (!result.ok) throw new Error(result.error.message);
  return result.value;
}

const and = (...children: GridFilterNode[]): GridFilterGroup => ({ kind: "group", combinator: "and", children });

const FILTER = and(
  { kind: "condition", field: "title", operator: "contains", value: "milk" },
  {
    kind: "group",
    combinator: "or",
    children: [
      { kind: "condition", field: "estimate", operator: "between", from: 1, to: 1500 },
      { kind: "condition", field: "status", operator: "in", values: ["open", "closed"] },
    ],
  },
  day(gridInstantDayFilter("createdAt", "on", "2027-01-01", KL)),
  day(gridInstantDayRangeFilter("createdAt", "2027-01-01", "2027-01-31", KL)),
  { kind: "condition", field: "done", operator: "eq", value: true },
  { kind: "condition", field: "done", operator: "eq", value: false },
  { kind: "condition", field: "due", operator: "lt", value: "2027-02-01" },
  { kind: "condition", field: "due", operator: "eq", value: "soon" },
  { kind: "condition", field: "createdAt", operator: "gte", value: startOfLocalDateInTimeZone("2027-01-01", KL) + 3_600_000 },
  { kind: "condition", field: "owner", operator: "isEmpty" },
);

/** The chips, with their filter and search kept in state as a grid keeps them. */
function Harness({ filter, search }: { readonly filter: GridFilterGroup | null; readonly search: string }): React.JSX.Element {
  const [state, setState] = React.useState({ filter, search });
  return (
    <>
      <output data-testid="state">{JSON.stringify(state)}</output>
      <DataTableFilterChips
        fields={FIELDS}
        filter={state.filter}
        search={state.search}
        locale="en-GB"
        timeZone={KL}
        onFilterChange={(next: GridFilterGroup | null): void => setState((previous) => ({ ...previous, filter: next }))}
        onSearchChange={(next: string): void => setState((previous) => ({ ...previous, search: next }))}
      />
    </>
  );
}

/** The chips' texts. */
function chipTexts(): string[] {
  return Array.from(document.querySelectorAll('[data-slot="filter-chip"]'), (chip) => chip.textContent);
}

describe("filterChipsOf", () => {
  it("reads a root that is one day filter as one chip that removes everything", () => {
    const root = day(gridInstantDayFilter("createdAt", "on", "2027-01-01", KL));
    if (root.kind !== "group") throw new Error("A day is a group");
    const chips = filterChipsOf(root, "", FIELDS, KL);
    expect(chips).toMatchObject([{ key: "root", operator: "on", path: [] }]);
    const chip = chips.at(0);
    if (chip?.kind !== "condition") throw new Error("No chip");
    expect(filterWithoutChip(root, chip)).toBeNull();
  });

  it("names a day filter on a column the grid does not list by its id", () => {
    const filter = and(day(gridInstantDayFilter("seenAt", "on", "2027-01-01", KL)));
    expect(filterChipsOf(filter, "", [], KL)).toMatchObject([{ fieldLabel: "seenAt", operator: "on" }]);
  });
});

describe("DataTableFilterChips", () => {
  it("shows a chip per condition, day filters as days, values in the viewer's locale and zone", () => {
    render(<Harness filter={FILTER} search="  bread " />);
    expect(screen.getByRole("group", { name: "Active filters" })).toBeInTheDocument();
    expect(chipTexts()).toEqual([
      "Search: “  bread ”",
      "Title contains “milk”",
      "Estimate is between 1 and 1,500",
      "Status is any of Open, Closed",
      "Created is on 1 Jan 2027",
      "Created is between 1 Jan 2027 and 31 Jan 2027",
      "Done is yes",
      "Done is no",
      "Due is before 1 Feb 2027",
      "Due is soon",
      "Created is at least 1 Jan 2027, 01:00",
      "owner is empty",
    ]);
  });

  it("removes one chip at a time, moving focus to the chip now in its place", async () => {
    const user = userEvent.setup();
    render(<Harness filter={FILTER} search="bread" />);
    await user.click(screen.getByRole("button", { name: "Remove filter: Estimate is between 1 and 1,500" }));
    expect(screen.getByRole("button", { name: "Remove filter: Status is any of Open, Closed" })).toHaveFocus();
    await user.click(screen.getByRole("button", { name: "Remove filter: Search: “bread”" }));
    expect(screen.getByRole("button", { name: "Remove filter: Title contains “milk”" })).toHaveFocus();
    await user.click(screen.getByRole("button", { name: "Remove filter: Created is on 1 Jan 2027" }));
    expect(chipTexts()).not.toContain("Created is on 1 Jan 2027");
    await user.click(screen.getByRole("button", { name: "Remove filter: owner is empty" }));
    expect(screen.getByRole("button", { name: "Remove filter: Created is at least 1 Jan 2027, 01:00" })).toHaveFocus();
    expect(JSON.parse(screen.getByTestId("state").textContent).search).toBe("");
  });

  it("clears everything at once, and shows nothing when nothing is filtered", async () => {
    const user = userEvent.setup();
    render(<Harness filter={FILTER} search="bread" />);
    await user.click(screen.getByRole("button", { name: "Clear all" }));
    expect(screen.queryByRole("group", { name: "Active filters" })).toBeNull();
    expect(screen.getByTestId("state")).toHaveTextContent('{"filter":null,"search":""}');
  });

  it("offers no Clear all for a single chip, and passes axe", async () => {
    const { container } = render(<Harness filter={null} search="bread" />);
    expect(screen.queryByRole("button", { name: "Clear all" })).toBeNull();
    expect(await accessibilityViolations(container)).toEqual([]);
    await userEvent.setup().click(screen.getByRole("button", { name: "Remove filter: Search: “bread”" }));
    expect(screen.queryByRole("group", { name: "Active filters" })).toBeNull();
  });

  it("takes its own copy", () => {
    render(
      <DataTableFilterChips
        fields={FIELDS}
        filter={null}
        search="pain"
        locale="fr-FR"
        timeZone={KL}
        onFilterChange={vi.fn()}
        onSearchChange={vi.fn()}
        labels={{
          search: (search: string): string => `Recherche : ${search}`,
          remove: (chip: string): string => `Retirer ${chip}`,
        }}
      />,
    );
    expect(screen.getByRole("button", { name: "Retirer Recherche : pain" })).toBeInTheDocument();
  });
});

describe("DataTableFilterChips without a filter handler", () => {
  it("does nothing to the filter when no one handles it, and still clears the search", async () => {
    const user = userEvent.setup();
    const onSearchChange = vi.fn<(search: string) => void>();
    render(
      <DataTableFilterChips
        fields={FIELDS}
        filter={and({ kind: "condition", field: "title", operator: "contains", value: "milk" })}
        search="bread"
        locale="en-GB"
        timeZone={KL}
        onSearchChange={onSearchChange}
      />,
    );
    await user.click(screen.getByRole("button", { name: "Remove filter: Title contains “milk”" }));
    await user.click(screen.getByRole("button", { name: "Clear all" }));
    expect(onSearchChange).toHaveBeenCalledWith("");
  });
});
