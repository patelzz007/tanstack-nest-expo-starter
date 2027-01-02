import type { GridPage } from "@repo/contracts";
import {
  gridApplied,
  gridConflict,
  gridOk,
  gridRejected,
  type GridCommandPort,
  type GridCommandResult,
  type GridLoadError,
  type GridQueryPort,
  type GridResult,
  type GridRowDeleteCommand,
  type GridRowDuplicateCommand,
  type GridRowRestoreCommand,
} from "@repo/ui-kit-logic";
import { DataTable, type DataTableColumnDef, type DataTableFeature } from "@repo/ui/components/data-table";
import { rowCommands, type RowCommandsOptions } from "@repo/ui/internal/data-grid/features/draft-rows/row-commands";
import { act, render, screen, within, waitFor } from "@testing-library/react";
import userEvent, { type UserEvent } from "@testing-library/user-event";
import { describe, expect, it } from "vite-plus/test";

import { accessibilityViolations } from "../../../../../../test/axe";
import { ServedDataTable } from "../../../../../../test/served-data-table";
import { hydrateFromServer } from "../../../../../../test/server-render";

interface Person {
  readonly id: string;
  readonly name: string;
  readonly deleted: boolean;
}

type Command = GridRowDuplicateCommand | GridRowDeleteCommand | GridRowRestoreCommand;

const people: readonly Person[] = [
  { id: "1", name: "Chen", deleted: false },
  { id: "2", name: "Aisha", deleted: true },
];
const columns: readonly DataTableColumnDef<Person>[] = [
  { accessorKey: "name", header: "Name" },
  { accessorKey: "deleted", header: "Deleted" },
];
/** A person's id. */
const idOf = (person: Person): string => person.id;

/** A command port whose answers the test gives, one per command, in order. */
function controlledPort(): {
  readonly port: GridCommandPort<Command>;
  readonly commands: Command[];
  answer(result: GridCommandResult | Error): Promise<void>;
} {
  const commands: Command[] = [];
  const pending: { resolve(result: GridCommandResult): void; reject(error: Error): void }[] = [];
  return {
    port: {
      execute: (command) => {
        commands.push(command);
        return new Promise<GridCommandResult>((resolve, reject) => void pending.push({ resolve, reject }));
      },
    },
    commands,
    answer: async (result) => {
      const next = pending.shift();
      await act(async () => {
        if (result instanceof Error) next?.reject(result);
        else next?.resolve(result);
        await Promise.resolve();
      });
    },
  };
}

/** The feature over `port` with numbered command ids and the people's own deleted flag. */
function featureFor(port: GridCommandPort<Command>, options: Partial<RowCommandsOptions> = {}): DataTableFeature {
  let count = 0;
  return rowCommands({
    port,
    isDeleted: (row) => row.getValue<boolean>("deleted"),
    newCommandId: () => `c${String(++count)}`,
    ...options,
  });
}

/** The body row of `id`. */
function rowOf(id: string): HTMLElement {
  const row = screen.getAllByRole("row").find((element) => element.getAttribute("data-row-id") === id);
  if (row === undefined) throw new Error(`no row ${id}`);
  return row;
}

/** Opens `row`'s menu and picks `item`. */
async function choose(user: UserEvent, row: string, item: string): Promise<void> {
  await user.click(screen.getByRole("button", { name: `Actions for ${row}` }));
  await user.click(await screen.findByRole("menuitem", { name: item }));
}

/** The announcer's text, after its microtask. */
async function announced(container: HTMLElement): Promise<string> {
  await act(async () => Promise.resolve());
  return container.querySelector('[data-slot="data-table-announcer"]')?.textContent ?? "";
}

describe("DataTable row commands", () => {
  it("deletes softly with the row busy, offers Undo, and restores through it, keeping a failed Undo's reason", async () => {
    const user = userEvent.setup();
    const { port, commands, answer } = controlledPort();
    let loads = 0;
    const source: GridQueryPort<Person> = {
      capabilities: { sorting: true, filtering: true, search: true, grouping: false, totals: true },
      load: async (): Promise<GridResult<GridPage<Person>, GridLoadError>> => {
        loads += 1;
        return gridOk({ rows: people, total: 2, nextCursor: null });
      },
    };
    const { container } = render(
      <DataTable source={source} columns={columns} getRowId={idOf} aria-label="People" features={[featureFor(port)]} />,
    );
    await act(async () => Promise.resolve());
    await choose(user, "Chen", "Delete");
    expect(commands).toEqual([{ type: "row.delete", commandId: "c1", target: { kind: "rows", rowIds: ["1"] }, mode: "soft" }]);
    expect(rowOf("1")).toHaveAttribute("aria-busy", "true");
    expect(rowOf("1")).toHaveAttribute("data-busy", "true");
    expect(rowOf("2")).not.toHaveAttribute("aria-busy");
    await user.click(screen.getByRole("button", { name: "Actions for Chen" }));
    expect(await screen.findByRole("menuitem", { name: "Delete" })).toHaveAttribute("aria-disabled", "true");
    await user.keyboard("{Escape}");
    const before = loads;
    await answer(gridApplied("c1"));
    expect(rowOf("1")).not.toHaveAttribute("aria-busy");
    expect(screen.getByRole("status")).toHaveTextContent("Chen deleted.");
    await act(async () => Promise.resolve());
    expect(loads).toBeGreaterThan(before);
    const undo = screen.getByRole("button", { name: "Undo" });
    await user.click(undo);
    expect(commands.at(1)).toEqual({ type: "row.restore", commandId: "c2", target: { kind: "rows", rowIds: ["1"] } });
    expect(undo).toHaveAttribute("aria-disabled", "true");
    await answer(gridRejected("c2", "Locked"));
    expect(screen.getByRole("alert")).toHaveTextContent("Not done: Locked");
    await user.click(screen.getByRole("button", { name: "Undo" }));
    expect(screen.queryByRole("alert")).toBeNull();
    await answer(gridApplied("c3"));
    expect(screen.queryByRole("button", { name: "Undo" })).toBeNull();
    expect(await announced(container)).toBe("Chen restored");
  });

  it("duplicates, keeping a refused, conflicting or failed command's reason on the row until dismissed", async () => {
    const user = userEvent.setup();
    const { port, commands, answer } = controlledPort();
    const { container } = render(
      <ServedDataTable rows={people} columns={columns} getRowId={idOf} aria-label="People" features={[featureFor(port)]} />,
    );
    await choose(user, "Chen", "Duplicate");
    expect(commands.at(0)).toEqual({ type: "row.duplicate", commandId: "c1", target: { kind: "rows", rowIds: ["1"] } });
    await answer(gridApplied("c1"));
    expect(await announced(container)).toBe("Chen duplicated");
    await choose(user, "Chen", "Duplicate");
    await answer(gridRejected("c2", "Quota reached"));
    expect(within(rowOf("1")).getByRole("alert")).toHaveTextContent("Not done: Quota reached");
    await choose(user, "Chen", "Duplicate");
    expect(within(rowOf("1")).queryByRole("alert")).toBeNull();
    await answer(gridConflict("c3", []));
    expect(within(rowOf("1")).getByRole("alert")).toHaveTextContent("the row changed meanwhile");
    await choose(user, "Chen", "Duplicate");
    await answer(new Error("offline"));
    expect(within(rowOf("1")).getByRole("alert")).toHaveTextContent("did not go through");
    await user.click(within(rowOf("1")).getByRole("button", { name: "Dismiss" }));
    expect(within(rowOf("1")).queryByRole("alert")).toBeNull();
  });

  it("restores a softly deleted row from its menu, and the menu's restore ends that row's Undo", async () => {
    const user = userEvent.setup();
    const { port, commands, answer } = controlledPort();
    const feature = featureFor(port);
    const { container, rerender } = render(
      <ServedDataTable rows={people} columns={columns} getRowId={idOf} aria-label="People" features={[feature]} />,
    );
    await user.click(screen.getByRole("button", { name: "Actions for Aisha" }));
    expect(await screen.findByRole("menuitem", { name: "Restore" })).toBeInTheDocument();
    expect(screen.queryByRole("menuitem", { name: "Delete" })).toBeNull();
    await user.click(screen.getByRole("menuitem", { name: "Restore" }));
    expect(commands.at(0)).toEqual({ type: "row.restore", commandId: "c1", target: { kind: "rows", rowIds: ["2"] } });
    await answer(gridApplied("c1"));
    expect(await announced(container)).toBe("Aisha restored");
    await choose(user, "Chen", "Delete");
    await answer(gridApplied("c2"));
    await choose(user, "Aisha", "Restore");
    await answer(gridApplied("c3"));
    expect(screen.getByRole("status")).toHaveTextContent("Chen deleted.");
    await user.click(screen.getByRole("button", { name: "Dismiss" }));
    expect(screen.queryByRole("status")).toBeNull();
    await choose(user, "Chen", "Delete");
    await answer(gridApplied("c4"));
    await choose(user, "Chen", "Duplicate");
    await answer(gridApplied("c5"));
    expect(screen.getByRole("status")).toHaveTextContent("Chen deleted.");
    const chenDeleted = people.map((person) => ({ ...person, deleted: true }));
    rerender(<ServedDataTable rows={chenDeleted} columns={columns} getRowId={idOf} aria-label="People" features={[feature]} />);
    await choose(user, "Chen", "Restore");
    await answer(gridApplied("c6"));
    expect(screen.queryByRole("status")).toBeNull();
  });

  it("deletes for good only after a confirmation, which Cancel leaves without a command", async () => {
    const user = userEvent.setup();
    const { port, commands, answer } = controlledPort();
    const { container } = render(
      <ServedDataTable
        rows={people}
        columns={columns}
        getRowId={idOf}
        aria-label="People"
        features={[featureFor(port, { deleteMode: "hard", duplicate: false })]}
      />,
    );
    await user.click(screen.getByRole("button", { name: "Actions for Chen" }));
    expect(screen.queryByRole("menuitem", { name: "Duplicate" })).toBeNull();
    await user.click(await screen.findByRole("menuitem", { name: "Delete" }));
    const dialog = await screen.findByRole("alertdialog", { name: "Delete Chen?" });
    await user.click(within(dialog).getByRole("button", { name: "Cancel" }));
    expect(commands).toEqual([]);
    // Focus goes back to the button that opened the menu the dialog came from.
    await waitFor(() => expect(screen.queryByRole("alertdialog")).toBeNull());
    await waitFor(() => expect(screen.getByRole("button", { name: "Actions for Chen" })).toHaveFocus());
    await choose(user, "Chen", "Delete");
    await user.click(within(await screen.findByRole("alertdialog")).getByRole("button", { name: "Delete" }));
    expect(commands).toEqual([{ type: "row.delete", commandId: "c1", target: { kind: "rows", rowIds: ["1"] }, mode: "hard" }]);
    await answer(gridApplied("c1"));
    expect(await announced(container)).toBe("Chen deleted");
    expect(screen.queryByRole("status")).toBeNull();
  });

  it("names rows as the consumer says, makes UUID command ids by default, passes axe and hydrates cleanly", async () => {
    const user = userEvent.setup();
    const { port, commands } = controlledPort();
    const plain = rowCommands({ port, rowLabel: (row) => `person ${row.id}` });
    const element = <ServedDataTable rows={people} columns={columns} getRowId={idOf} aria-label="People" features={[plain]} />;
    const { container, unmount } = render(element);
    expect(await accessibilityViolations(container)).toEqual([]);
    await choose(user, "person 2", "Delete");
    expect(commands.at(0)?.commandId).toMatch(/^[0-9a-f-]{36}$/u);
    unmount();
    const hydrated = await hydrateFromServer(element);
    expect(hydrated.html).toContain("Actions for person 1");
    expect(hydrated.recoverable).toEqual([]);
    expect(hydrated.consoleErrors).toBe(0);
    hydrated.unmount();
  });
});
