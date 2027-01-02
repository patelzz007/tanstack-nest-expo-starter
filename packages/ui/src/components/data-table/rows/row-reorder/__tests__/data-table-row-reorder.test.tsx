import {
  gridApplied,
  gridConflict,
  type GridCommandPort,
  type GridCommandResult,
  gridRejected,
  type GridRowMoveCommand,
} from "@repo/ui-kit-logic";
import { type DataTableColumnDef, type DataTableFeature, sorting } from "@repo/ui/components/data-table";
import { gridRowLabel } from "@repo/ui/components/data-table/rows/row-label";
import { gridRowNamesOf } from "@repo/ui/components/data-table/rows/row-reorder/data-table-row-reorder";
import { expanding } from "@repo/ui/internal/data-grid/features/expanding/expanding";
import { rowReorder, type RowReorderOptions } from "@repo/ui/internal/data-grid/features/row-reorder/row-reorder";
import { virtualization } from "@repo/ui/internal/data-grid/features/virtualization/virtualization";
import { rowPinningFeature } from "@tanstack/react-table";
import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import * as React from "react";
import { afterEach, describe, expect, it, vi } from "vite-plus/test";

import { accessibilityViolations } from "../../../../../../test/axe";
import { ServedDataTable } from "../../../../../../test/served-data-table";
import { hydrateFromServer } from "../../../../../../test/server-render";

interface Task {
  readonly id: string;
  readonly title: string;
  readonly steps?: readonly Task[];
}

const tasks: readonly Task[] = [
  { id: "a", title: "Alpha" },
  { id: "b", title: "Bravo" },
  { id: "c", title: "Charlie" },
];
const columns: readonly DataTableColumnDef<Task>[] = [{ accessorKey: "title", header: "Title" }];
/** A task's id. */
const idOf = (task: Task): string => task.id;
const ROW_HEIGHT = 40;

/** The tasks in their new order after `command`. */
function applyMove(rows: readonly Task[], command: GridRowMoveCommand): readonly Task[] {
  const moved = rows.find((task) => task.id === command.rowId);
  const rest = rows.filter((task) => task.id !== command.rowId);
  const at = command.beforeRowId === null ? rest.length : rest.findIndex((task) => task.id === command.beforeRowId);
  return moved === undefined ? rows : [...rest.slice(0, at), moved, ...rest.slice(at)];
}

/** A table of local tasks that applies each move to its own array, and reports it. */
function LocalTasks({
  onCommand,
  options = {},
  features = [],
}: {
  readonly onCommand: (command: GridRowMoveCommand) => void;
  readonly options?: RowReorderOptions;
  readonly features?: readonly DataTableFeature[];
}): React.JSX.Element {
  const [rows, setRows] = React.useState(tasks);
  const [feature] = React.useState(() =>
    rowReorder({
      newCommandId: () => "cmd",
      onMove: (command) => {
        onCommand(command);
        setRows((previous) => applyMove(previous, command));
      },
      ...options,
    }),
  );
  return <ServedDataTable rows={rows} columns={columns} getRowId={idOf} aria-label="Tasks" features={[...features, feature]} />;
}

/** The titles of the body rows, top to bottom. */
function titles(): readonly string[] {
  return screen
    .getAllByRole("row")
    .slice(1)
    .map((row) => row.getAttribute("data-row-id") ?? "");
}

/** The body row of `id`. */
function rowOf(id: string): HTMLElement {
  const row = screen.getAllByRole("row").find((element) => element.getAttribute("data-row-id") === id);
  if (row === undefined) throw new Error(`no row ${id}`);
  return row;
}

/** The announcer's text, after its queued update. */
async function announced(): Promise<string> {
  await act(async () => Promise.resolve());
  return document.querySelector('[data-slot="data-table-announcer"]')?.textContent ?? "";
}

/** jsdom has no layout: stack the rows, so the keyboard sensor has somewhere to move. */
function stubRowLayout(): void {
  vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockImplementation(function stubRect(this: HTMLElement): DOMRect {
    const row = this.closest<HTMLElement>("tr[data-row-id]");
    const index = row === null ? 0 : titles().indexOf(row.dataset.rowId ?? "");
    return new DOMRect(0, Math.max(index, 0) * ROW_HEIGHT, 300, ROW_HEIGHT);
  });
}

/** The keyboard sensor attaches its key listeners on the next task. */
async function flushTasks(): Promise<void> {
  await act(async (): Promise<void> => {
    await new Promise<void>((resolve): void => {
      setTimeout(resolve, 0);
    });
  });
}

/** A command port whose answers the test gives. */
function controlledPort(): {
  readonly port: GridCommandPort<GridRowMoveCommand>;
  readonly commands: GridRowMoveCommand[];
  answer(result: GridCommandResult | Error): Promise<void>;
} {
  const commands: GridRowMoveCommand[] = [];
  const pending: ((result: GridCommandResult | Error) => void)[] = [];
  return {
    commands,
    port: {
      execute: (command) => {
        commands.push(command);
        return new Promise<GridCommandResult>((resolve, reject) => {
          pending.push((result) => (result instanceof Error ? reject(result) : resolve(result)));
        });
      },
    },
    answer: async (result) => {
      await act(async () => {
        pending.shift()?.(result);
        await new Promise<void>((resolve): void => {
          setTimeout(resolve, 0);
        });
      });
    },
  };
}

afterEach((): void => {
  cleanup();
  vi.restoreAllMocks();
});

describe("DataTable row reorder", () => {
  it("moves a row up and down with its buttons, as move commands, announcing each and keeping focus", async () => {
    const user = userEvent.setup();
    const onCommand = vi.fn();
    render(<LocalTasks onCommand={onCommand} />);
    await user.click(screen.getByRole("button", { name: "Move Bravo up" }));
    expect(onCommand).toHaveBeenLastCalledWith({ type: "row.move", commandId: "cmd", rowId: "b", beforeRowId: "a" });
    expect(titles()).toEqual(["b", "a", "c"]);
    expect(await announced()).toBe("Moved Bravo before Alpha");
    const down = screen.getByRole("button", { name: "Move Alpha down" });
    await user.click(down);
    expect(onCommand).toHaveBeenLastCalledWith({ type: "row.move", commandId: "cmd", rowId: "a", beforeRowId: null });
    expect(titles()).toEqual(["b", "c", "a"]);
    expect(await announced()).toBe("Moved Alpha to the end");
    expect(screen.getByRole("button", { name: "Move Alpha down" })).toHaveFocus();
    expect(screen.getByRole("button", { name: "Move Alpha down" })).toHaveAttribute("aria-disabled", "true");
    await user.click(screen.getByRole("button", { name: "Move Alpha down" }));
    await user.click(screen.getByRole("button", { name: "Move Bravo up" }));
    expect(onCommand).toHaveBeenCalledTimes(2);
  });

  it("reorders from the keyboard with the handle: Space lifts, ArrowDown moves, Space drops, naming the rows", async () => {
    stubRowLayout();
    const onCommand = vi.fn();
    render(<LocalTasks onCommand={onCommand} />);
    const handle = screen.getByRole("button", { name: "Move Alpha" });
    expect(handle).toHaveAttribute("aria-roledescription", "sortable");
    expect(document.getElementById(handle.getAttribute("aria-describedby") ?? "")?.textContent).toContain(
      "To pick up a row, press Space or Enter.",
    );
    handle.focus();
    fireEvent.keyDown(handle, { code: "Space", key: " " });
    await flushTasks();
    fireEvent.keyDown(document, { code: "ArrowDown", key: "ArrowDown" });
    await flushTasks();
    expect(document.body.textContent).toContain("Alpha was moved over Bravo.");
    fireEvent.keyDown(document, { code: "Space", key: " " });
    await flushTasks();
    expect(onCommand).toHaveBeenLastCalledWith({ type: "row.move", commandId: "cmd", rowId: "a", beforeRowId: "c" });
    expect(titles()).toEqual(["b", "a", "c"]);
    expect(document.body.textContent).toContain("Alpha was dropped over Bravo.");
  });

  it("keeps the dragged row mounted in a window while it is held, wherever the viewport scrolls", async () => {
    const many: readonly Task[] = Array.from({ length: 300 }, (_, index): Task => ({
      id: `t${String(index)}`,
      title: `Task ${String(index)}`,
    }));
    vi.spyOn(Element.prototype, "clientHeight", "get").mockReturnValue(400);
    vi.spyOn(Element.prototype, "clientWidth", "get").mockReturnValue(800);
    vi.spyOn(HTMLElement.prototype, "offsetHeight", "get").mockReturnValue(ROW_HEIGHT);
    vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockReturnValue(new DOMRect(0, 0, 300, ROW_HEIGHT));
    const { container } = render(
      <ServedDataTable
        rows={many}
        columns={columns}
        getRowId={idOf}
        aria-label="Tasks"
        features={[rowReorder({ onMove: vi.fn() }), virtualization()]}
      />,
    );
    const viewport = container.querySelector<HTMLElement>('[data-slot="data-table-viewport"]');
    /** Scrolls the viewport to `top` and lets the window follow. */
    const scrollTo = (top: number): void => {
      act((): void => {
        if (viewport !== null) viewport.scrollTop = top;
        if (viewport !== null) fireEvent.scroll(viewport);
      });
    };
    /** Whether the row of `id` is mounted. */
    const mounted = (id: string): boolean => container.querySelector(`tr[data-row-id="${id}"]`) !== null;
    const handle = screen.getByRole("button", { name: "Move Task 0" });
    handle.focus();
    fireEvent.keyDown(handle, { code: "Space", key: " " });
    await flushTasks();
    scrollTo(ROW_HEIGHT * 200);
    expect(mounted("t200")).toBe(true);
    expect(mounted("t0")).toBe(true);
    fireEvent.keyDown(document, { code: "Escape", key: "Escape" });
    await flushTasks();
    scrollTo(ROW_HEIGHT * 201);
    expect(mounted("t200")).toBe(true);
    expect(mounted("t0")).toBe(false);
  });

  it("does nothing for a drop in place, and cancels a keyboard drag with Escape", async () => {
    stubRowLayout();
    const onCommand = vi.fn();
    render(<LocalTasks onCommand={onCommand} />);
    const handle = screen.getByRole("button", { name: "Move Bravo" });
    handle.focus();
    fireEvent.keyDown(handle, { code: "Space", key: " " });
    await flushTasks();
    fireEvent.keyDown(document, { code: "Space", key: " " });
    await flushTasks();
    fireEvent.keyDown(handle, { code: "Space", key: " " });
    await flushTasks();
    fireEvent.keyDown(document, { code: "ArrowDown", key: "ArrowDown" });
    await flushTasks();
    fireEvent.keyDown(document, { code: "Escape", key: "Escape" });
    await flushTasks();
    expect(document.body.textContent).toContain("Moving was cancelled. Bravo was returned to its place.");
    expect(onCommand).not.toHaveBeenCalled();
    expect(titles()).toEqual(["a", "b", "c"]);
  });

  it("drops a row dragged away from every row as dropped outside, moving nothing", async () => {
    stubRowLayout();
    const onCommand = vi.fn();
    render(<LocalTasks onCommand={onCommand} />);
    const handle = screen.getByRole("button", { name: "Move Alpha" });
    fireEvent.mouseDown(handle, { button: 0, clientX: 10, clientY: 10 });
    fireEvent.mouseMove(document, { clientX: 10, clientY: 30 });
    await flushTasks();
    fireEvent.mouseMove(document, { clientX: 900, clientY: 2000 });
    await flushTasks();
    expect(document.body.textContent).toContain("Alpha is no longer over a row.");
    fireEvent.mouseUp(document, { clientX: 900, clientY: 2000 });
    // dnd-kit swallows clicks until 50 ms after a pointer drag ends; the next test clicks.
    await act(async (): Promise<void> => {
      await new Promise<void>((resolve): void => {
        setTimeout(resolve, 60);
      });
    });
    expect(document.body.textContent).toContain("Alpha was dropped.");
    expect(onCommand).not.toHaveBeenCalled();
  });

  it("names a row that is not among the movable ones by its id", () => {
    expect(gridRowNamesOf([], gridRowLabel)("ghost")).toBe("ghost");
  });

  it("sends moves to a port: the row is busy until the answer, and a refused move shows why until dismissed", async () => {
    const user = userEvent.setup();
    const { port, commands, answer } = controlledPort();
    render(
      <ServedDataTable rows={tasks} columns={columns} getRowId={idOf} aria-label="Tasks" features={[rowReorder({ port })]} />,
    );
    await user.click(screen.getByRole("button", { name: "Move Charlie up" }));
    expect(commands.at(0)?.commandId).toMatch(/^[0-9a-f-]{36}$/u);
    expect(commands.at(0)).toMatchObject({ rowId: "c", beforeRowId: "b" });
    expect(rowOf("c")).toHaveAttribute("aria-busy", "true");
    expect(screen.getByRole("button", { name: "Move Alpha down" })).toHaveAttribute("aria-disabled", "true");
    await user.click(screen.getByRole("button", { name: "Move Alpha down" }));
    expect(commands).toHaveLength(1);
    await answer(gridRejected("x", "The list is locked"));
    expect(rowOf("c")).not.toHaveAttribute("aria-busy");
    expect(titles()).toEqual(["a", "b", "c"]);
    const alert = screen.getByRole("alert");
    expect(alert).toHaveTextContent("Charlie could not be moved: The list is locked");
    await user.click(within(alert).getByRole("button", { name: "Dismiss" }));
    expect(screen.queryByRole("alert")).toBeNull();
    await user.click(screen.getByRole("button", { name: "Move Charlie up" }));
    await answer(gridConflict("x", []));
    expect(screen.getByRole("alert")).toHaveTextContent("Charlie was not moved, because someone else changed these rows.");
    await user.click(screen.getByRole("button", { name: "Move Charlie up" }));
    expect(screen.queryByRole("alert")).toBeNull();
    await answer(new Error("offline"));
    expect(screen.getByRole("alert")).toHaveTextContent("Charlie could not be moved. Try again.");
    await user.click(screen.getByRole("button", { name: "Move Charlie up" }));
    await answer(gridApplied("x"));
    expect(screen.queryByRole("alert")).toBeNull();
    expect(await announced()).toBe("Moved Charlie before Bravo");
  });

  it("turns moving off while sorted, and says why", async () => {
    const user = userEvent.setup();
    const onCommand = vi.fn();
    render(<LocalTasks onCommand={onCommand} features={[sorting()]} />);
    expect(screen.queryByText(/Rows are sorted/u)).toBeNull();
    await user.click(screen.getByRole("button", { name: "Title, Sort" }));
    expect(
      screen.getByText("Rows are sorted, so their order can't be changed by hand. Clear the sort to move rows."),
    ).toBeVisible();
    expect(screen.getByRole("button", { name: "Move Bravo" })).toHaveAttribute("aria-disabled", "true");
    const up = screen.getByRole("button", { name: "Move Bravo up" });
    expect(up).toHaveAttribute("aria-disabled", "true");
    await user.click(up);
    expect(onCommand).not.toHaveBeenCalled();
  });

  it("leaves pinned rows and a tree's child rows in place, and applies a move with nowhere to send it", async () => {
    const user = userEvent.setup();
    const pinning: DataTableFeature = {
      id: "rowPinning",
      requires: [],
      tableFeatures: { rowPinningFeature },
      tableOptions: { enableRowPinning: true },
    };
    const tree: readonly Task[] = [{ id: "p", title: "Plan", steps: [{ id: "p1", title: "Draft" }] }, ...tasks];
    render(
      <ServedDataTable
        rows={tree}
        columns={columns}
        getRowId={idOf}
        getSubRows={(task: Task) => task.steps}
        aria-label="Tasks"
        features={[
          pinning,
          expanding(),
          rowReorder({ rowLabel: (row) => `task ${row.id}`, labels: { moveUp: (row) => `Raise ${row}` } }),
        ]}
        initialState={{ rowPinning: { top: ["a"], bottom: [] }, expanded: { p: true } }}
      />,
    );
    expect(screen.getByRole("button", { name: "Raise task a" })).toHaveAttribute("aria-disabled", "true");
    expect(screen.getByRole("button", { name: "Move task a" })).toHaveAttribute("aria-disabled", "true");
    expect(screen.getByRole("button", { name: "Raise task p1" })).toHaveAttribute("aria-disabled", "true");
    await user.click(screen.getByRole("button", { name: "Raise task b" }));
    expect(await announced()).toBe("Moved task b before task p");
  });

  it("passes axe and renders on the server with the same markup", async () => {
    const element = (
      <ServedDataTable rows={tasks} columns={columns} getRowId={idOf} aria-label="Tasks" features={[rowReorder()]} />
    );
    const { container, unmount } = render(element);
    expect(await accessibilityViolations(container)).toEqual([]);
    unmount();
    const hydrated = await hydrateFromServer(element);
    expect(hydrated.html).toContain('aria-roledescription="sortable"');
    expect(hydrated.recoverable).toEqual([]);
    expect(hydrated.consoleErrors).toBe(0);
    hydrated.unmount();
  });
});
