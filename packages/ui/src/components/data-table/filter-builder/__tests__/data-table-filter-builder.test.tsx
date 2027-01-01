import type { GridFilterCondition, GridFilterGroup } from "@repo/contracts";
import { gridInstantDayFilter, startOfLocalDateInTimeZone } from "@repo/ui-kit-logic";
import { DataTableFilterBuilder } from "@repo/ui/components/data-table/filter-builder/data-table-filter-builder";
import type { FilterBuilderField } from "@repo/ui/internal/data-grid/features/filter-builder/filter-draft";
import { cleanup, render, screen, waitFor, within } from "@testing-library/react";
import userEvent, { type UserEvent } from "@testing-library/user-event";
import * as React from "react";
import { renderToString } from "react-dom/server";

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

/** The builder, with its applied filter kept in state as a grid keeps it. */
function Harness({
  initial,
  onApply,
  fields = FIELDS,
}: {
  readonly initial: GridFilterGroup | null;
  readonly onApply: (filter: GridFilterGroup | null) => void;
  readonly fields?: readonly FilterBuilderField[];
}): React.JSX.Element {
  const [filter, setFilter] = React.useState(initial);
  return (
    <DataTableFilterBuilder
      fields={fields}
      filter={filter}
      timeZone={KL}
      onApply={(next: GridFilterGroup | null): void => {
        setFilter(next);
        onApply(next);
      }}
    />
  );
}

/** The open dialog. */
function dialog(): HTMLElement {
  return screen.getByRole("dialog", { name: "Filter rows" });
}

/** The condition rows of the open dialog. */
function rows(): HTMLElement[] {
  return Array.from(dialog().querySelectorAll<HTMLElement>('[data-slot="filter-builder-condition"]'));
}

/** The nth condition row. */
function row(index: number): HTMLElement {
  const found = rows().at(index);
  if (found === undefined) throw new Error(`No condition ${String(index)}`);
  return found;
}

/** Opens the choice named `name` in `scope` and picks the option named `option`. */
async function choose(user: UserEvent, scope: HTMLElement, name: string, option: string): Promise<void> {
  await user.click(within(scope).getByRole("combobox", { name }));
  await user.click(await screen.findByRole("option", { name: option }));
}

/** Opens the day picker named `name` in `scope` and picks `day` (`yyyy-MM-dd`) in the month it opens on. */
async function chooseDay(user: UserEvent, scope: HTMLElement, name: string, day: string): Promise<void> {
  await user.click(within(scope).getByRole("button", { name }));
  const button = await waitFor((): HTMLElement => {
    const found = document.querySelector<HTMLElement>(`[data-day="${day}"] button`);
    if (found === null) throw new Error(`No calendar day ${day}`);
    return found;
  });
  await user.click(button);
}

describe("DataTableFilterBuilder", () => {
  beforeEach((): void => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2027-01-15T04:00:00Z"));
  });

  afterEach((): void => {
    vi.useRealTimers();
  });

  it("builds a nested filter with typed operators and applies it only on Apply", async () => {
    const user = userEvent.setup();
    const onApply = vi.fn<(filter: GridFilterGroup | null) => void>();
    render(<Harness initial={null} onApply={onApply} />);

    await user.click(screen.getByRole("button", { name: "Filter" }));
    expect(within(dialog()).getByText("No conditions yet. Add one to filter the rows.")).toBeInTheDocument();
    await user.click(within(dialog()).getByRole("button", { name: "Add condition" }));
    expect(within(row(0)).getByRole("combobox", { name: "Column" })).toHaveFocus();
    await user.type(within(row(0)).getByRole("textbox", { name: "Value" }), "milk");

    await user.click(within(dialog()).getAllByRole("button", { name: "Add group" }).at(0) ?? dialog());
    await user.click(within(dialog()).getAllByRole("combobox", { name: "Match" }).at(1) ?? dialog());
    await user.click(await screen.findByRole("option", { name: "Match any of these" }));
    await choose(user, row(1), "Column", "Estimate");
    await choose(user, row(1), "Condition", "is between");
    await user.type(within(row(1)).getByRole("textbox", { name: "From" }), "1");
    await user.type(within(row(1)).getByRole("textbox", { name: "To" }), "5");
    await user.click(within(dialog()).getAllByRole("button", { name: "Add condition" }).at(0) ?? dialog());
    await choose(user, row(2), "Column", "Status");
    await user.click(within(row(2)).getByRole("checkbox", { name: "Closed" }));

    expect(onApply).not.toHaveBeenCalled();
    await user.click(within(dialog()).getByRole("button", { name: "Apply" }));
    expect(onApply).toHaveBeenCalledWith({
      kind: "group",
      combinator: "and",
      children: [
        { kind: "condition", field: "title", operator: "contains", value: "milk" },
        {
          kind: "group",
          combinator: "or",
          children: [
            { kind: "condition", field: "estimate", operator: "between", from: 1, to: 5 },
            { kind: "condition", field: "status", operator: "in", values: ["closed"] },
          ],
        },
      ],
    });
    await waitFor((): void => {
      expect(screen.queryByRole("dialog")).toBeNull();
    });
    expect(screen.getByRole("button", { name: "Filter (3)" })).toBeInTheDocument();
  });

  it("keeps the dialog open and marks each condition that still needs something, until it is fixed", async () => {
    const user = userEvent.setup();
    const onApply = vi.fn<(filter: GridFilterGroup | null) => void>();
    render(<Harness initial={null} onApply={onApply} />);
    await user.click(screen.getByRole("button", { name: "Filter" }));
    await user.click(within(dialog()).getByRole("button", { name: "Add condition" }));
    await choose(user, row(0), "Column", "Estimate");
    await user.type(within(row(0)).getByRole("textbox", { name: "Value" }), "1,5");
    await user.click(within(dialog()).getByRole("button", { name: "Apply" }));

    expect(onApply).not.toHaveBeenCalled();
    expect(within(dialog()).getByRole("alert")).toHaveTextContent("1 condition still needs a value.");
    const input = within(row(0)).getByRole("textbox", { name: "Value" });
    expect(input).toHaveAttribute("aria-invalid", "true");
    expect(input).toHaveAccessibleDescription("Enter a number, such as 12 or 3.5.");

    await user.clear(input);
    await user.type(input, "1.5");
    expect(within(dialog()).queryByRole("alert")).toBeNull();
    await user.click(within(dialog()).getByRole("button", { name: "Apply" }));
    expect(onApply).toHaveBeenCalledWith({
      kind: "group",
      combinator: "and",
      children: [{ kind: "condition", field: "estimate", operator: "eq", value: 1.5 }],
    });
  });

  it("reopens a filter as it was applied: days in the viewer's zone, booleans, kept conditions; Cancel changes nothing", async () => {
    const user = userEvent.setup();
    const onApply = vi.fn<(filter: GridFilterGroup | null) => void>();
    const onDay = gridInstantDayFilter("createdAt", "on", "2027-01-01", KL);
    if (!onDay.ok) throw new Error(onDay.error.message);
    const noon = startOfLocalDateInTimeZone("2027-01-01", KL) + 43_200_000;
    const initial: GridFilterGroup = {
      kind: "group",
      combinator: "and",
      children: [
        onDay.value,
        { kind: "condition", field: "done", operator: "eq", value: false },
        { kind: "condition", field: "createdAt", operator: "lt", value: noon },
      ],
    };
    render(<Harness initial={initial} onApply={onApply} />);
    await user.click(screen.getByRole("button", { name: "Filter (3)" }));

    expect(within(row(0)).getByRole("combobox", { name: "Condition" })).toHaveTextContent("is on");
    expect(within(row(0)).getByRole("button", { name: "Value" })).toHaveTextContent("January 1st, 2027");
    expect(within(row(1)).getByRole("combobox", { name: "Value" })).toHaveTextContent("No");
    const kept = dialog().querySelector<HTMLElement>('[data-slot="filter-builder-kept"]');
    if (kept === null) throw new Error("No kept condition");
    expect(kept).toHaveTextContent("A condition on Created");

    await user.click(within(row(0)).getByRole("button", { name: "Remove condition" }));
    await user.click(within(dialog()).getByRole("button", { name: "Cancel" }));
    expect(onApply).not.toHaveBeenCalled();
    await user.click(screen.getByRole("button", { name: "Filter (3)" }));
    expect(rows()).toHaveLength(2);

    await user.click(within(dialog()).getAllByRole("button", { name: "Remove condition" }).at(-1) ?? dialog());
    expect(within(dialog()).getAllByRole("button", { name: "Add condition" }).at(0)).toHaveFocus();
    await choose(user, row(1), "Value", "Yes");
    await user.click(within(dialog()).getByRole("button", { name: "Apply" }));
    expect(onApply).toHaveBeenCalledWith({
      kind: "group",
      combinator: "and",
      children: [onDay.value, { kind: "condition", field: "done", operator: "eq", value: true }],
    });
  });

  it("marks a day picker that still needs a day, until one is picked", async () => {
    const user = userEvent.setup();
    const onApply = vi.fn<(filter: GridFilterGroup | null) => void>();
    render(<Harness initial={null} onApply={onApply} />);
    await user.click(screen.getByRole("button", { name: "Filter" }));
    await user.click(within(dialog()).getByRole("button", { name: "Add condition" }));
    await choose(user, row(0), "Column", "Due");
    expect(within(row(0)).getByRole("button", { name: "Value" })).toHaveTextContent("Value");
    await user.click(within(dialog()).getByRole("button", { name: "Apply" }));
    expect(onApply).not.toHaveBeenCalled();
    expect(within(row(0)).getByRole("button", { name: "Value" })).toHaveAccessibleDescription("Enter a value.");
    await chooseDay(user, row(0), "Value", "2027-01-20");
    await user.click(within(dialog()).getByRole("button", { name: "Apply" }));
    expect(onApply).toHaveBeenCalledWith({
      kind: "group",
      combinator: "and",
      children: [{ kind: "condition", field: "due", operator: "eq", value: "2027-01-20" }],
    });
  });

  it("writes day conditions on instants and dates, picks and unpicks options, and clears everything", async () => {
    const user = userEvent.setup();
    const onApply = vi.fn<(filter: GridFilterGroup | null) => void>();
    render(<Harness initial={null} onApply={onApply} />);
    await user.click(screen.getByRole("button", { name: "Filter" }));
    await user.click(within(dialog()).getByRole("button", { name: "Add condition" }));
    await choose(user, row(0), "Column", "Created");
    await choose(user, row(0), "Condition", "is from … to");
    await chooseDay(user, row(0), "From", "2027-01-01");
    await chooseDay(user, row(0), "To", "2027-01-02");
    await user.click(within(dialog()).getByRole("button", { name: "Add condition" }));
    await choose(user, row(1), "Column", "Due");
    await choose(user, row(1), "Condition", "is before");
    expect(within(row(1)).getByRole("combobox", { name: "Condition" })).toHaveTextContent("is before");
    await chooseDay(user, row(1), "Value", "2027-01-20");
    await user.click(within(dialog()).getByRole("button", { name: "Add condition" }));
    await choose(user, row(2), "Column", "Status");
    await user.click(within(row(2)).getByRole("checkbox", { name: "Open" }));
    await user.click(within(row(2)).getByRole("checkbox", { name: "Closed" }));
    await user.click(within(row(2)).getByRole("checkbox", { name: "Open" }));
    await user.click(within(dialog()).getByRole("button", { name: "Add condition" }));
    await choose(user, row(3), "Condition", "is empty");
    expect(within(row(3)).queryByRole("textbox")).toBeNull();

    await user.click(within(dialog()).getByRole("button", { name: "Apply" }));
    const start = startOfLocalDateInTimeZone("2027-01-01", KL);
    expect(onApply).toHaveBeenLastCalledWith({
      kind: "group",
      combinator: "and",
      children: [
        {
          kind: "group",
          combinator: "and",
          children: [
            { kind: "condition", field: "createdAt", operator: "gte", value: start },
            { kind: "condition", field: "createdAt", operator: "lt", value: start + 2 * 86_400_000 },
          ],
        },
        { kind: "condition", field: "due", operator: "lt", value: "2027-01-20" },
        { kind: "condition", field: "status", operator: "in", values: ["closed"] },
        { kind: "condition", field: "title", operator: "isEmpty" },
      ],
    });

    await user.click(screen.getByRole("button", { name: "Filter (4)" }));
    await user.click(within(dialog()).getByRole("button", { name: "Remove all" }));
    expect(within(dialog()).getByRole("button", { name: "Add condition" })).toHaveFocus();
    expect(within(dialog()).getByRole("button", { name: "Remove all" })).toBeDisabled();
    await user.click(within(dialog()).getByRole("button", { name: "Apply" }));
    expect(onApply).toHaveBeenLastCalledWith(null);
  });

  it("removes a group and stops adding at the depth bound with a reason", async () => {
    const user = userEvent.setup();
    render(<Harness initial={null} onApply={vi.fn()} />);
    await user.click(screen.getByRole("button", { name: "Filter" }));
    for (let level = 0; level < 3; level += 1) {
      await user.click(within(dialog()).getAllByRole("button", { name: "Add group" }).at(0) ?? dialog());
    }
    const deepest = within(dialog()).getAllByRole("button", { name: "Add group" }).at(0);
    expect(deepest).toBeDisabled();
    expect(deepest).toHaveAccessibleDescription("Groups go at most 4 levels deep.");
    expect(rows()).toHaveLength(3);

    expect(within(row(0)).getByRole("combobox", { name: "Column" })).toHaveTextContent("Title");

    await user.click(within(dialog()).getAllByRole("button", { name: "Remove group" }).at(0) ?? dialog());
    expect(rows()).toHaveLength(0);
    expect(within(dialog()).getByRole("button", { name: "Add condition" })).toHaveFocus();
  });

  it("offers no add buttons without fields, takes its own copy, and passes axe open and closed", async () => {
    const user = userEvent.setup();
    const { container } = render(
      <DataTableFilterBuilder
        fields={[]}
        filter={null}
        timeZone={KL}
        onApply={vi.fn()}
        labels={{ trigger: (count: number): string => `Filtres (${String(count)})` }}
      />,
    );
    expect(await accessibilityViolations(container)).toEqual([]);
    await user.click(screen.getByRole("button", { name: "Filtres (0)" }));
    expect(within(dialog()).queryByRole("button", { name: "Add condition" })).toBeNull();
    expect(await accessibilityViolations(document.body)).toEqual([]);
  });

  it("passes axe with a full tree open", async () => {
    const user = userEvent.setup();
    render(<Harness initial={null} onApply={vi.fn()} />);
    await user.click(screen.getByRole("button", { name: "Filter" }));
    await user.click(within(dialog()).getByRole("button", { name: "Add condition" }));
    await user.click(within(dialog()).getByRole("button", { name: "Add group" }));
    await choose(user, row(1), "Column", "Status");
    await user.click(within(dialog()).getAllByRole("button", { name: "Apply" }).at(0) ?? dialog());
    expect(await accessibilityViolations(document.body)).toEqual([]);
  });

  it("renders on the server as just its button", () => {
    const html = renderToString(<DataTableFilterBuilder fields={FIELDS} filter={null} timeZone={KL} onApply={vi.fn()} />);
    expect(html).toContain("Filter");
    expect(html).not.toContain("Filter rows");
  });
});

describe("DataTableFilterBuilder bounds and changing columns", () => {
  it("disables adding with the reason once a group or the whole filter is full", async () => {
    const user = userEvent.setup();
    const twenty = Array.from({ length: 20 }, (_unused, index): GridFilterCondition => ({
      kind: "condition",
      field: "title",
      operator: "contains",
      value: `t${String(index)}`,
    }));
    const full: GridFilterGroup = {
      kind: "group",
      combinator: "and",
      children: Array.from({ length: 5 }, (): GridFilterGroup => ({ kind: "group", combinator: "or", children: twenty })),
    };
    render(<Harness initial={full} onApply={vi.fn()} />);
    await user.click(screen.getByRole("button", { name: "Filter (100)" }));
    const adds = within(dialog()).getAllByRole("button", { name: "Add condition" });
    expect(adds.at(0)).toHaveAccessibleDescription("A group holds at most 20 parts.");
    expect(adds.at(-1)).toBeDisabled();
    expect(adds.at(-1)).toHaveAccessibleDescription("A filter holds at most 100 conditions.");
  });

  it("names a kept condition on a column it does not know by its id, and still shows a row whose column went away", async () => {
    const user = userEvent.setup();
    const filter: GridFilterGroup = {
      kind: "group",
      combinator: "and",
      children: [
        { kind: "condition", field: "owner", operator: "eq", value: "me" },
        { kind: "condition", field: "title", operator: "contains", value: "milk" },
      ],
    };
    const { rerender } = render(<DataTableFilterBuilder fields={FIELDS} filter={filter} timeZone={KL} onApply={vi.fn()} />);
    await user.click(screen.getByRole("button", { name: "Filter (2)" }));
    expect(within(dialog()).getByText("A condition on owner")).toBeInTheDocument();
    rerender(<DataTableFilterBuilder fields={FIELDS.slice(1)} filter={filter} timeZone={KL} onApply={vi.fn()} />);
    expect(within(row(0)).queryByRole("combobox", { name: "Condition" })).toBeNull();
    expect(within(row(0)).getByRole("button", { name: "Remove condition" })).toBeInTheDocument();
  });
});
