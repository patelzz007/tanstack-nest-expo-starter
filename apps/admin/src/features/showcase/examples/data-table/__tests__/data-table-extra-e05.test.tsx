// @vitest-environment jsdom
// Extra scenario E5, Project management: rendered from its seeded tasks, grouped by project with exact subtotals and a
// grand total, a status and an owner changed in place, and an axe scan with no console error.
import { CurrencyFormatSpecSchema, formatCurrencyValue } from "@repo/ui-kit-logic";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";

import {
  applyProjectTaskEdit,
  DataTableExtraE05Example,
  ownersOf,
  progressFor,
  projectTaskStatusOf,
} from "@/features/showcase/examples/data-table/data-table-extra-e05";
import { projectManagementDataset, type ProjectTask } from "@/features/showcase/sample-data/data-grid";

import { accessibilityViolations } from "../../../../../../../../packages/ui/test/axe";
import { installJsdomUiShims } from "../../../../../../test/showcase/jsdom-ui-shims";
import { UiKitTestProviders } from "../../../../../../test/showcase/providers";

const TASKS: readonly ProjectTask[] = projectManagementDataset.rows().toArray();

/** An amount in sen as the table writes it. */
function ringgit(minor: bigint): string {
  const result = formatCurrencyValue(minor, "MYR", CurrencyFormatSpecSchema.parse({}), "en-MY");
  return result.kind === "formatted" ? result.text : "?";
}

/** The project that sorts first, whose group starts open. */
const FIRST_PROJECT = [...new Set(TASKS.map((task) => task.project))].toSorted((left, right) => left.localeCompare(right)).at(0);

/** The first task `keep` keeps. */
function taskOf(keep: (task: ProjectTask) => boolean): ProjectTask {
  const task = TASKS.find(keep);
  if (task === undefined) {
    throw new Error("no such task");
  }
  return task;
}

/** The first task, which the interactions edit. */
function firstTask(): ProjectTask {
  const task = TASKS.at(0);
  if (task === undefined) {
    throw new Error("no tasks");
  }
  return task;
}

/** The select named `name`. */
function selectNamed(name: string): HTMLSelectElement {
  const found = screen.getByRole("combobox", { name });
  if (!(found instanceof HTMLSelectElement)) {
    throw new Error(`${name} is not a select`);
  }
  return found;
}

afterEach((): void => {
  cleanup();
});

describe("E5 project management", () => {
  installJsdomUiShims();
  const errors = vi.fn();

  beforeEach((): void => {
    errors.mockReset();
    vi.spyOn(console, "error").mockImplementation(errors);
  });

  afterEach((): void => {
    vi.restoreAllMocks();
  });

  it("groups the tasks by project, with each project's exact budget and the grand total", async () => {
    render(<DataTableExtraE05Example />, { wrapper: UiKitTestProviders });
    const table = screen.getByRole("table", { name: "Project tasks" });
    const project = firstTask().project;
    const header = within(table).getByRole("rowheader", { name: new RegExp(`^Project: ${project}`, "u") });
    const budget = TASKS.filter((task) => task.project === project).reduce((sum, task) => sum + BigInt(task.budget), 0n);
    expect(header.closest("tr")?.textContent).toContain(ringgit(budget));
    expect(table.querySelector("tfoot")?.textContent).toContain(
      ringgit(TASKS.reduce((sum, task) => sum + BigInt(task.budget), 0n)),
    );

    // The first project starts open, the others closed; a closed one opens to its tasks and closes again.
    const opened = taskOf((task) => task.project === FIRST_PROJECT);
    expect(within(table).getByRole("combobox", { name: `Status of ${opened.title}, ${opened.id}` })).toBeTruthy();
    const closed = taskOf((task) => task.project !== FIRST_PROJECT);
    const statusName = `Status of ${closed.title}, ${closed.id}`;
    expect(within(table).queryByRole("combobox", { name: statusName })).toBeNull();
    fireEvent.click(within(table).getByRole("button", { name: `Expand Project: ${closed.project}` }));
    expect(within(table).getByRole("combobox", { name: statusName })).toBeTruthy();
    fireEvent.click(within(table).getByRole("button", { name: `Collapse Project: ${closed.project}` }));
    expect(within(table).queryByRole("combobox", { name: statusName })).toBeNull();

    expect(await accessibilityViolations(document.body)).toEqual([]);
    expect(errors).not.toHaveBeenCalled();
  });

  it("changes a task's status and owner in place, and the progress follows the status", () => {
    render(<DataTableExtraE05Example />, { wrapper: UiKitTestProviders });
    // A task of the first project, which starts open.
    const task = taskOf((candidate) => candidate.project === FIRST_PROJECT);
    const statusName = `Status of ${task.title}, ${task.id}`;
    fireEvent.change(selectNamed(statusName), { target: { value: "done" } });
    expect(selectNamed(statusName).value).toBe("done");
    expect(document.querySelector(`tr[data-row-id="${task.id}"]`)?.textContent).toContain("100");

    // A value that is not a status changes nothing.
    fireEvent.change(selectNamed(statusName), { target: { value: "lost" } });
    expect(selectNamed(statusName).value).toBe("done");

    const ownerName = `Owner of ${task.title}, ${task.id}`;
    const other = ownersOf(TASKS).find((owner) => owner !== task.owner) ?? task.owner;
    fireEvent.change(selectNamed(ownerName), { target: { value: other } });
    expect(selectNamed(ownerName).value).toBe(other);
    expect(errors).not.toHaveBeenCalled();
  });
});

describe("E5's edits", () => {
  it("applies a status with its progress, and an owner, to the named task only", () => {
    const task = firstTask();
    const done = applyProjectTaskEdit(TASKS, { type: "task.set-status", taskId: task.id, status: "done" });
    expect(done.at(0)).toMatchObject({ status: "done", progress: 100 });
    expect(done.slice(1)).toEqual(TASKS.slice(1));
    const owned = applyProjectTaskEdit(TASKS, { type: "task.set-owner", taskId: task.id, owner: "Someone Else" });
    expect(owned.at(0)?.owner).toBe("Someone Else");
  });

  it("resets a task to do, fills a done one, and keeps the rest", () => {
    expect(progressFor("todo", 40)).toBe(0);
    expect(progressFor("done", 40)).toBe(100);
    expect(progressFor("review", 40)).toBe(40);
  });

  it("reads a status from a select, and nothing from another value", () => {
    expect(projectTaskStatusOf("blocked")).toBe("blocked");
    expect(projectTaskStatusOf("lost")).toBeNull();
  });
});
