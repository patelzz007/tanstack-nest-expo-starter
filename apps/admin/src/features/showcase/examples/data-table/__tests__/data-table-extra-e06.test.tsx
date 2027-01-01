// @vitest-environment jsdom
// Extra scenario E6, Resource planning: rendered from its seeded people with the person and totals pinned, a cell
// focused and moved with the arrow keys, a person opened to their weeks, a week's hours changed (totals and key figures
// following) and a refused value explained, and an axe scan with no console error.
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";

import {
  allocationOf,
  applyResourceAllocationEdit,
  DataTableExtraE06Example,
  readWeeklyHours,
  ResourceWeeksEditor,
  weekLabelOf,
  withAllocationTotals,
} from "@/features/showcase/examples/data-table/data-table-extra-e06";
import { RESOURCE_PLANNING_WEEKS, resourcePlanningDataset, type ResourceRow } from "@/features/showcase/sample-data/data-grid";

import { accessibilityViolations } from "../../../../../../../../packages/ui/test/axe";
import { installJsdomUiShims } from "../../../../../../test/showcase/jsdom-ui-shims";
import { UiKitTestProviders } from "../../../../../../test/showcase/providers";

const PEOPLE: readonly ResourceRow[] = resourcePlanningDataset.rows().toArray();
const FIRST_WEEK = RESOURCE_PLANNING_WEEKS.at(0) ?? "";

/** The first person, whom the interactions edit. */
function firstPerson(): ResourceRow {
  const person = PEOPLE.at(0);
  if (person === undefined) {
    throw new Error("no people");
  }
  return person;
}

/** The text of the first person's cell in `columnId`. */
function cellText(columnId: string): string {
  return document.querySelector(`tr[data-row-id="${firstPerson().id}"] [data-column-id="${columnId}"]`)?.textContent ?? "";
}

afterEach((): void => {
  cleanup();
});

describe("E6 resource planning", () => {
  installJsdomUiShims();
  const errors = vi.fn();

  beforeEach((): void => {
    errors.mockReset();
    vi.spyOn(console, "error").mockImplementation(errors);
    // jsdom lays nothing out: the scroll box is 520 by 1200 and every row 41 tall, so both windows have cells to mount.
    vi.spyOn(Element.prototype, "clientHeight", "get").mockReturnValue(520);
    vi.spyOn(Element.prototype, "clientWidth", "get").mockReturnValue(1200);
    vi.spyOn(HTMLElement.prototype, "offsetHeight", "get").mockReturnValue(41);
  });

  afterEach((): void => {
    vi.restoreAllMocks();
  });

  it("pins the person and their totals, and moves a focused cell with the arrow keys", async () => {
    render(<DataTableExtraE06Example />, { wrapper: UiKitTestProviders });
    const table = screen.getByRole("grid", { name: "Resource plan" });
    const person = firstPerson();
    expect(within(table).getByText(person.name)).toBeTruthy();
    expect(table.querySelector('[data-pinned="start"]')?.textContent).toContain("Person");

    const first = table.querySelector<HTMLElement>("tbody td[tabindex]");
    if (first === null) {
      throw new Error("no focusable cell");
    }
    first.focus();
    fireEvent.keyDown(first, { key: "ArrowRight" });
    expect(document.activeElement).not.toBe(first);

    expect(await accessibilityViolations(document.body)).toEqual([]);
    expect(errors).not.toHaveBeenCalled();
  });

  it("opens a person's weeks, books an hour more, and explains a refused value", async () => {
    render(<DataTableExtraE06Example />, { wrapper: UiKitTestProviders });
    const person = firstPerson();
    fireEvent.click(screen.getByRole("button", { name: `Show details for ${person.name}` }));
    const panel = screen.getByRole("region", { name: `Details for ${person.name}` });
    const field = within(panel).getByRole("textbox", { name: `Week of ${weekLabelOf(FIRST_WEEK)}` });
    const booked = allocationOf(person, FIRST_WEEK) + 1;
    fireEvent.change(field, { target: { value: String(booked) } });
    fireEvent.blur(field);
    expect(cellText("allocatedHours")).toContain(String(person.allocatedHours + 1));
    const figures = screen.getByRole("region", { name: "Key figures of the plan" });
    const allocated = PEOPLE.reduce((sum, row) => sum + row.allocatedHours, 1);
    expect(figures.textContent).toContain(allocated.toLocaleString("en-MY"));

    fireEvent.change(field, { target: { value: "" } });
    expect(panel.textContent).toContain("Enter whole hours from 0 to 80.");
    expect(await accessibilityViolations(document.body)).toEqual([]);
    expect(errors).not.toHaveBeenCalled();
  });
});

describe("E6's edits", () => {
  it("draws no editor outside a plan", () => {
    const { container } = render(<ResourceWeeksEditor resourceId={firstPerson().id} />);
    expect(container.childElementCount).toBe(0);
  });

  it("reads only whole hours from 0 to 80", () => {
    expect(readWeeklyHours(40)).toEqual({ ok: true, hours: 40 });
    for (const refused of [null, -1, 81, 2.5]) {
      expect(readWeeklyHours(refused).ok).toBe(false);
    }
  });

  it("books a week and works the person's totals out again", () => {
    const person = firstPerson();
    const edited = applyResourceAllocationEdit([person, ...PEOPLE.slice(1)], {
      type: "resource.set-allocation",
      resourceId: person.id,
      week: FIRST_WEEK,
      hours: 80,
    }).at(0);
    const rest = RESOURCE_PLANNING_WEEKS.slice(1).reduce((sum, week) => sum + allocationOf(person, week), 0);
    expect(edited?.allocatedHours).toBe(rest + 80);
    expect(edited?.utilisation).toBe(Math.round(((rest + 80) / person.totalCapacityHours) * 1000) / 10);
    expect(
      applyResourceAllocationEdit(PEOPLE, {
        type: "resource.set-allocation",
        resourceId: person.id,
        week: FIRST_WEEK,
        hours: 0,
      }).slice(1),
    ).toEqual(PEOPLE.slice(1));
  });

  it("counts the weeks over capacity, and reads a missing week as 0", () => {
    const person = { ...firstPerson(), capacityHours: 10, allocation: { [FIRST_WEEK]: 11 } };
    expect(allocationOf(person, "2099-01-05")).toBe(0);
    expect(withAllocationTotals(person)).toMatchObject({ allocatedHours: 11, overAllocatedWeeks: 1 });
  });
});
