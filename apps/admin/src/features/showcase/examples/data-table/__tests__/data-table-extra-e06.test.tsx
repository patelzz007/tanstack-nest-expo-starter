// @vitest-environment jsdom
// Extra scenario E6, Resource planning: rendered from the API's stored people with the person and totals pinned, a
// cell focused and moved with the arrow keys, a person opened to their weeks, a week's hours changed (their totals
// following) and a refused value explained, and an axe scan with no console error.
import { RESOURCE_PLANNING_WEEKS, type ResourceRow, ResourceRowSchema } from "@repo/contracts/showcase";
import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";

import {
  allocationOf,
  applyResourceAllocationEdit,
  DataTableExtraE06Example,
  readWeeklyHours,
  RESOURCES_DATASET,
  ResourceWeeksEditor,
  weekLabelOf,
  withAllocationEdits,
  withAllocationTotals,
} from "@/features/showcase/examples/data-table/data-table-extra-e06";

import { servedDataset, storedRows } from "./data-table-extra-fixtures";
import { expectAccessible, renderServed, watchFreeExamples } from "./data-table-free-harness";

const PEOPLE: readonly ResourceRow[] = storedRows(RESOURCES_DATASET, ResourceRowSchema);
const FIRST_WEEK = RESOURCE_PLANNING_WEEKS.at(0) ?? "";
const TABLE = "Resource plan";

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

/** Renders E6 over the stored people. */
async function renderE6(): Promise<void> {
  const api = servedDataset(RESOURCES_DATASET);
  await renderServed(DataTableExtraE06Example, TABLE, api.answer, api.answers);
}

afterEach((): void => {
  cleanup();
  vi.restoreAllMocks();
});

describe("E6 resource planning", () => {
  watchFreeExamples();

  beforeEach((): void => {
    // jsdom lays nothing out: the scroll box is 520 by 1200 and every row 41 tall, so both windows have cells to mount.
    vi.spyOn(Element.prototype, "clientHeight", "get").mockReturnValue(520);
    vi.spyOn(Element.prototype, "clientWidth", "get").mockReturnValue(1200);
    vi.spyOn(HTMLElement.prototype, "offsetHeight", "get").mockReturnValue(41);
  });

  it("pins the person and their totals, and moves a focused cell with the arrow keys", async () => {
    await renderE6();
    const table = screen.getByRole("grid", { name: TABLE });
    expect(within(table).getByText(firstPerson().name)).toBeTruthy();
    expect(table.querySelector('[data-pinned="start"]')?.textContent).toContain("Person");
    expect(screen.getByRole("region", { name: "Key figures of the plan" })).toBeTruthy();

    const first = table.querySelector<HTMLElement>("tbody td[tabindex]");
    if (first === null) {
      throw new Error("no focusable cell");
    }
    act(() => first.focus());
    act(() => fireEvent.keyDown(first, { key: "ArrowRight" }));
    expect(document.activeElement).not.toBe(first);
    await expectAccessible();
  });

  it("opens a person's weeks, books an hour more, and explains a refused value", async () => {
    await renderE6();
    const person = firstPerson();
    act(() => fireEvent.click(screen.getByRole("button", { name: `Show details for ${person.name}` })));
    const panel = screen.getByRole("region", { name: `Details for ${person.name}` });
    const field = within(panel).getByRole("textbox", { name: `Week of ${weekLabelOf(FIRST_WEEK)}` });
    const booked = allocationOf(person, FIRST_WEEK) + 1;
    act((): void => {
      fireEvent.change(field, { target: { value: String(booked) } });
      fireEvent.blur(field);
    });
    await waitFor((): void => {
      expect(cellText("allocatedHours")).toContain(String(person.allocatedHours + 1));
    });

    const again = within(screen.getByRole("region", { name: `Details for ${person.name}` })).getByRole("textbox", {
      name: `Week of ${weekLabelOf(FIRST_WEEK)}`,
    });
    act(() => fireEvent.change(again, { target: { value: "" } }));
    expect(screen.getByRole("region", { name: `Details for ${person.name}` }).textContent).toContain(
      "Enter whole hours from 0 to 80.",
    );
    await expectAccessible();
  });
});

describe("E6's edits", () => {
  it("draws no editor outside a plan", () => {
    const { container } = render(<ResourceWeeksEditor original={firstPerson()} />);
    expect(container.childElementCount).toBe(0);
  });

  it("reads only whole hours from 0 to 80", () => {
    expect(readWeeklyHours(40)).toEqual({ ok: true, hours: 40 });
    for (const refused of [null, -1, 81, 2.5]) {
      expect(readWeeklyHours(refused).ok).toBe(false);
    }
  });

  it("books a week over the API's, works the person's totals out again, and leaves everyone else as they are", () => {
    const person = firstPerson();
    const edits = applyResourceAllocationEdit(new Map(), {
      type: "resource.set-allocation",
      resourceId: person.id,
      week: FIRST_WEEK,
      hours: 80,
    });
    const edited = withAllocationEdits(person, edits);
    const rest = RESOURCE_PLANNING_WEEKS.slice(1).reduce((sum, week) => sum + allocationOf(person, week), 0);
    expect(edited.allocatedHours).toBe(rest + 80);
    expect(edited.utilisation).toBe(Math.round(((rest + 80) / person.totalCapacityHours) * 1000) / 10);
    const other = PEOPLE.at(1);
    if (other === undefined) throw new Error("one person");
    expect(withAllocationEdits(other, edits)).toBe(other);
    const twice = applyResourceAllocationEdit(edits, {
      type: "resource.set-allocation",
      resourceId: person.id,
      week: FIRST_WEEK,
      hours: 1,
    });
    expect(allocationOf(withAllocationEdits(person, twice), FIRST_WEEK)).toBe(1);
    expect(allocationOf(withAllocationEdits(person, edits), FIRST_WEEK)).toBe(80);
  });

  it("counts the weeks over capacity, and reads a missing week as 0", () => {
    const person = { ...firstPerson(), capacityHours: 10, allocation: { [FIRST_WEEK]: 11 } };
    expect(allocationOf(person, "2099-01-05")).toBe(0);
    expect(withAllocationTotals(person)).toMatchObject({ allocatedHours: 11, overAllocatedWeeks: 1 });
  });
});
