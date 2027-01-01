// @vitest-environment jsdom
// Extra scenario E5, Project management: rendered from the API's stored tasks, grouped by project with exact subtotals
// and a grand total, a status and an owner changed in place and sent to the API, and an axe scan with no console error.
import { type ProjectTask, ProjectTaskSchema } from "@repo/contracts/showcase";
import { CurrencyFormatSpecSchema, formatCurrencyValue } from "@repo/ui-kit-logic";
import { act, cleanup, fireEvent, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it } from "vite-plus/test";

import {
  DataTableExtraE05Example,
  progressFor,
  PROJECTS_DATASET,
  projectTaskChangeOf,
  projectTaskStatusOf,
} from "@/features/showcase/examples/data-table/data-table-extra-e05";

import { choose } from "../../../../../../../../packages/ui/test/choose";
import { servedDataset, storedRows } from "./data-table-extra-fixtures";
import { expectAccessible, type RenderedFree, renderServed, watchFreeExamples } from "./data-table-free-harness";

const TASKS: readonly ProjectTask[] = storedRows(PROJECTS_DATASET, ProjectTaskSchema);
const TABLE = "Project tasks";

/** Renders E5 over the stored tasks, changes kept. */
async function renderE5(): Promise<RenderedFree> {
  const api = servedDataset(PROJECTS_DATASET);
  return renderServed(DataTableExtraE05Example, TABLE, api.answer, api.answers);
}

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

/** The choice (the kit's Select trigger) named `name`. */
function choiceNamed(name: string): HTMLElement {
  return screen.getByRole("combobox", { name });
}

afterEach((): void => {
  cleanup();
});

describe("E5 project management", () => {
  watchFreeExamples();

  it("groups the tasks by project, with each project's exact budget and the grand total", async () => {
    await renderE5();
    const table = screen.getByRole("treegrid", { name: TABLE });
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
    act(() => fireEvent.click(within(table).getByRole("button", { name: `Expand Project: ${closed.project}` })));
    expect(await within(table).findByRole("combobox", { name: statusName })).toBeTruthy();
    act(() => fireEvent.click(within(table).getByRole("button", { name: `Collapse Project: ${closed.project}` })));
    await waitFor((): void => expect(within(table).queryByRole("combobox", { name: statusName })).toBeNull());
    await expectAccessible();
  });

  it("sends a task's new status and owner to the API, and shows them, the progress following the status", async () => {
    const user = userEvent.setup();
    const { changes } = await renderE5();
    // A task of the first project, which starts open.
    const task = taskOf((candidate) => candidate.project === FIRST_PROJECT && candidate.status !== "done");
    const statusName = `Status of ${task.title}, ${task.id}`;
    await choose(user, choiceNamed(statusName), "Done");
    await waitFor((): void => {
      expect(choiceNamed(statusName).textContent).toContain("Done");
    });
    expect(changes.at(0)).toMatchObject({ rowId: task.id, change: { changes: { status: "done", progress: 100 } } });
    expect(document.querySelector(`tr[data-row-id="${task.id}"]`)?.textContent).toContain("100");

    const ownerName = `Owner of ${task.title}, ${task.id}`;
    const other = TASKS.map((row) => row.owner).find((owner) => owner !== task.owner) ?? task.owner;
    await choose(user, choiceNamed(ownerName), other);
    await waitFor((): void => {
      expect(choiceNamed(ownerName).textContent).toContain(other);
    });
    expect(changes.at(1)).toMatchObject({ rowId: task.id, change: { changes: { owner: other } } });
  });
});

describe("E5's edits", () => {
  it("makes a status with its progress, or an owner, the named task's change", () => {
    const task = firstTask();
    expect(projectTaskChangeOf(task, { type: "task.set-status", taskId: task.id, status: "done" })).toEqual({
      datasetId: PROJECTS_DATASET,
      rowId: task.id,
      columnId: "status",
      changes: { status: "done", progress: 100 },
      version: null,
    });
    expect(projectTaskChangeOf(task, { type: "task.set-owner", taskId: task.id, owner: "Someone Else" }).changes).toEqual({
      owner: "Someone Else",
    });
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
