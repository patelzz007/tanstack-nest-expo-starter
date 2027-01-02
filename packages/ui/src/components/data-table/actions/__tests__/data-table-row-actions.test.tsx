import type { GridPage, GridQuery } from "@repo/contracts";
import {
  gridApplied,
  type GridCommandPort,
  type GridCommandResult,
  gridConflict,
  gridOk,
  gridRejected,
  type GridLoadError,
  type GridQueryPort,
  type GridResult,
  type GridRowActionCommand,
} from "@repo/ui-kit-logic";
import { DataTable, type DataTableColumnDef } from "@repo/ui/components/data-table";
import { useRowActionRunner } from "@repo/ui/components/data-table/actions/data-table-row-actions-provider";
import { elementOf, isContextMenuKey } from "@repo/ui/components/data-table/actions/data-table-row-context-menu";
import { type RowAction, rowActions } from "@repo/ui/internal/data-grid/features/row-actions/row-actions";
import { rowSelection } from "@repo/ui/internal/data-grid/features/row-selection/row-selection";
import type { GridRowLabel } from "@repo/ui/internal/data-grid/features/row-selection/row-selection-config";
import { act, render, renderHook, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { PencilIcon } from "lucide-react";
import { describe, expect, it, vi } from "vite-plus/test";

import { accessibilityViolations } from "../../../../../test/axe";
import { ServedDataTable } from "../../../../../test/served-data-table";
import { hydrateFromServer } from "../../../../../test/server-render";

interface Person {
  readonly id: string;
  readonly name: string;
  readonly archived: boolean;
}

const people: readonly Person[] = [
  { id: "1", name: "Chen", archived: false },
  { id: "2", name: "Aisha", archived: true },
  { id: "3", name: "Bala", archived: false },
];
const columns: readonly DataTableColumnDef<Person>[] = [
  { accessorKey: "name", header: "Name" },
  { accessorKey: "archived", header: "Archived", cell: ({ getValue }) => (getValue<boolean>() ? "yes" : "no") },
];
/** A person's id. */
const idOf = (person: Person): string => person.id;
/** A row's name. */
const nameOf: GridRowLabel = (row) => row.getValue<string>("name");

/** The announcer's text. */
function announced(container: HTMLElement): string {
  return container.querySelector('[data-slot="data-table-announcer"]')?.textContent ?? "";
}

/** The body row of `id`. */
function rowOf(container: HTMLElement, id: string): HTMLElement {
  const row = container.querySelector<HTMLElement>(`tr[data-row-id="${id}"]`);
  if (row === null) throw new Error(`no row ${id}`);
  return row;
}

/** Lets pending promises and the announcer's microtask run. */
async function settle(): Promise<void> {
  await act(async () => {
    await Promise.resolve();
    await Promise.resolve();
  });
}

/** A command port whose answers the test gives, in order. */
function commandPort(): {
  readonly port: GridCommandPort<GridRowActionCommand>;
  readonly commands: GridRowActionCommand[];
  answer(result: (commandId: string) => GridCommandResult): Promise<void>;
  fail(): Promise<void>;
} {
  const commands: GridRowActionCommand[] = [];
  const pending: { resolve(result: GridCommandResult): void; reject(error: Error): void }[] = [];
  return {
    commands,
    port: {
      execute: (command: GridRowActionCommand): Promise<GridCommandResult> => {
        commands.push(command);
        return new Promise<GridCommandResult>((resolve, reject) => void pending.push({ resolve, reject }));
      },
    },
    answer: async (result) => {
      await act(async () => pending.shift()?.resolve(result(commands.at(-1)?.commandId ?? "")));
      await settle();
    },
    fail: async () => {
      await act(async () => pending.shift()?.reject(new Error("offline")));
      await settle();
    },
  };
}

/** A read port over the people that counts its reads. */
function readPort(queries: GridQuery[]): GridQueryPort<Person> {
  return {
    capabilities: { sorting: true, filtering: true, search: true, grouping: false, totals: true },
    load: (query: GridQuery): Promise<GridResult<GridPage<Person>, GridLoadError>> => {
      queries.push(query);
      return Promise.resolve(gridOk({ rows: people, total: people.length, nextCursor: null }));
    },
  };
}

const archive: RowAction = {
  id: "archive",
  label: "Archive",
  disabled: (row) => row.getValue("archived") === true,
};
const remove: RowAction = { id: "delete", label: "Delete", destructive: true, visible: (row) => row.id !== "3" };

describe("DataTable row actions", () => {
  it("opens a row's menu, runs a browser action on that row, and keeps focus on its button", async () => {
    const user = userEvent.setup();
    const edit = vi.fn();
    render(
      <ServedDataTable
        rows={people}
        columns={columns}
        getRowId={idOf}
        aria-label="People"
        features={[
          rowActions({
            actions: [{ id: "edit", label: "Edit", icon: <PencilIcon />, onSelect: (row) => edit(row.id) }, archive],
            rowLabel: (row) => row.getValue<string>("name"),
          }),
        ]}
      />,
    );
    expect(screen.getByRole("columnheader", { name: "Actions" })).toBeInTheDocument();
    const button = screen.getByRole("button", { name: "Actions for Aisha" });
    await user.click(button);
    const menu = await screen.findByRole("menu");
    expect(within(menu).getByRole("menuitem", { name: "Archive" })).toHaveAttribute("aria-disabled", "true");
    await user.click(within(menu).getByRole("menuitem", { name: "Edit" }));
    expect(edit).toHaveBeenCalledWith("2");
    await waitFor(() => expect(screen.queryByRole("menu")).toBeNull());
    expect(button).toHaveFocus();
  });

  it("hides the actions a row does not offer, and the whole menu when it offers none", async () => {
    const user = userEvent.setup();
    const { container } = render(
      <ServedDataTable
        rows={people}
        columns={columns}
        getRowId={idOf}
        aria-label="People"
        features={[rowActions({ actions: [remove] })]}
      />,
    );
    expect(screen.getByRole("button", { name: "Actions for 1" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Actions for 3" })).toBeNull();
    await user.pointer({ keys: "[MouseRight]", target: rowOf(container, "3") });
    expect(screen.queryByRole("menu")).toBeNull();
    await user.click(screen.getByRole("button", { name: "Actions for 1" }));
    const item = within(await screen.findByRole("menu")).getByRole("menuitem", { name: "Delete" });
    expect(item).toHaveAttribute("data-variant", "destructive");
  });

  it("is operated from the keyboard: Enter opens the menu, the arrows move, Enter chooses", async () => {
    const user = userEvent.setup();
    const chosen = vi.fn();
    render(
      <ServedDataTable
        rows={people}
        columns={columns}
        getRowId={idOf}
        aria-label="People"
        features={[
          rowActions({
            actions: [
              { id: "edit", label: "Edit", onSelect: (row) => chosen("edit", row.id) },
              { id: "copy", label: "Copy", onSelect: (row) => chosen("copy", row.id) },
            ],
          }),
        ]}
      />,
    );
    await user.tab();
    const button = screen.getByRole("button", { name: "Actions for 1" });
    expect(button).toHaveFocus();
    await user.keyboard("{Enter}");
    const menu = await screen.findByRole("menu");
    await waitFor(() => expect(within(menu).getByRole("menuitem", { name: "Edit" })).toHaveFocus());
    await user.keyboard("{ArrowDown}");
    expect(within(menu).getByRole("menuitem", { name: "Copy" })).toHaveFocus();
    await user.keyboard("{Enter}");
    expect(chosen).toHaveBeenCalledWith("copy", "1");
    await waitFor(() => expect(screen.queryByRole("menu")).toBeNull());
    expect(button).toHaveFocus();
  });

  it("offers the same actions in the row's context menu, by right click and by Shift+F10 or the ContextMenu key", async () => {
    const user = userEvent.setup();
    const edit = vi.fn();
    const { container } = render(
      <ServedDataTable
        rows={people}
        columns={columns}
        getRowId={idOf}
        aria-label="People"
        features={[
          rowSelection(),
          rowActions({ actions: [{ id: "edit", label: "Edit", onSelect: (row) => edit(row.id) }, archive, remove] }),
        ]}
      />,
    );
    await user.pointer({ keys: "[MouseRight]", target: within(rowOf(container, "2")).getByText("Aisha") });
    const menu = await screen.findByRole("menu", { name: "Actions for 2" });
    expect(
      within(menu)
        .getAllByRole("menuitem")
        .map((item) => item.textContent),
    ).toEqual(["Edit", "Archive", "Delete"]);
    expect(within(menu).getByRole("menuitem", { name: "Archive" })).toHaveAttribute("aria-disabled", "true");
    await user.click(within(menu).getByRole("menuitem", { name: "Edit" }));
    expect(edit).toHaveBeenLastCalledWith("2");

    screen.getByRole("checkbox", { name: "Select row 1" }).focus();
    await user.keyboard("{Shift>}{F10}{/Shift}");
    const keyed = await screen.findByRole("menu", { name: "Actions for 1" });
    await user.click(within(keyed).getByRole("menuitem", { name: "Edit" }));
    expect(edit).toHaveBeenLastCalledWith("1");

    screen.getByRole("button", { name: "Actions for 3" }).focus();
    await user.keyboard("{ContextMenu}");
    expect(await screen.findByRole("menu", { name: "Actions for 3" })).toBeInTheDocument();
    await user.keyboard("{Escape}");
    await waitFor(() => expect(screen.queryByRole("menu")).toBeNull());
    await user.keyboard("{F10}");
    expect(screen.queryByRole("menu")).toBeNull();
    expect(rowOf(container, "1")).toHaveClass("select-text");
  });

  it("sends an action without onSelect to the port, busy until it applies, then announces and reads the rows again", async () => {
    const user = userEvent.setup();
    const commands = commandPort();
    const queries: GridQuery[] = [];
    const { container } = render(
      <DataTable
        source={readPort(queries)}
        columns={columns}
        getRowId={idOf}
        aria-label="People"
        features={[rowActions({ actions: [archive], port: commands.port, newCommandId: () => "c-1", rowLabel: nameOf })]}
      />,
    );
    const button = await screen.findByRole("button", { name: "Actions for Chen" });
    await user.click(button);
    await user.click(within(await screen.findByRole("menu")).getByRole("menuitem", { name: "Archive" }));
    expect(commands.commands).toEqual([{ type: "row.action", commandId: "c-1", actionId: "archive", rowId: "1" }]);
    expect(button).toHaveAttribute("aria-busy", "true");
    expect(button).toHaveAttribute("aria-disabled", "true");
    await user.pointer({ keys: "[MouseRight]", target: rowOf(container, "1") });
    expect(within(await screen.findByRole("menu")).getByRole("menuitem", { name: "Archive" })).toHaveAttribute(
      "aria-disabled",
      "true",
    );
    await user.keyboard("{Escape}");
    const reads = queries.length;
    await commands.answer(gridApplied);
    expect(announced(container)).toBe("Archive: done for Chen");
    expect(queries.length).toBe(reads + 1);
    expect(button).not.toHaveAttribute("aria-busy");
  });

  it("says a row the server no longer holds in the pack's words", async () => {
    const user = userEvent.setup();
    const commands = commandPort();
    render(
      <ServedDataTable
        rows={people}
        columns={columns}
        getRowId={idOf}
        aria-label="People"
        features={[rowActions({ actions: [archive], port: commands.port, rowLabel: nameOf })]}
      />,
    );
    await user.click(screen.getByRole("button", { name: "Actions for Bala" }));
    await user.click(within(await screen.findByRole("menu")).getByRole("menuitem", { name: "Archive" }));
    await commands.answer((commandId) => ({
      ...gridRejected(commandId, "This row does not exist"),
      because: { code: "row-gone" },
    }));
    expect(screen.getByRole("alert")).toHaveTextContent(
      "Archive for Bala was refused: this row is no longer there. The table now shows the rows as they are.",
    );
  });

  it("shows a refusal above the table with Try again (the same command) and Dismiss, focus back on the row's button", async () => {
    const user = userEvent.setup();
    const commands = commandPort();
    render(
      <ServedDataTable
        rows={people}
        columns={columns}
        getRowId={idOf}
        aria-label="People"
        features={[rowActions({ actions: [archive], port: commands.port, rowLabel: nameOf })]}
      />,
    );
    await user.click(screen.getByRole("button", { name: "Actions for Bala" }));
    await user.click(within(await screen.findByRole("menu")).getByRole("menuitem", { name: "Archive" }));
    await commands.answer((commandId) => gridRejected(commandId, "The row is locked"));
    const alert = screen.getByRole("alert");
    expect(alert).toHaveTextContent("Archive for Bala was refused: The row is locked");
    await user.click(within(alert).getByRole("button", { name: "Try again" }));
    expect(commands.commands).toHaveLength(2);
    expect(commands.commands.at(1)).toEqual(commands.commands.at(0));
    expect(screen.getByRole("button", { name: "Actions for Bala" })).toHaveFocus();
    await commands.fail();
    expect(screen.getByRole("alert")).toHaveTextContent(
      "Archive for Bala could not be sent. Check the connection and try again.",
    );
    await user.click(screen.getByRole("button", { name: "Dismiss" }));
    expect(screen.queryByRole("alert")).toBeNull();
    expect(screen.getByRole("button", { name: "Actions for Bala" })).toHaveFocus();
  });

  it("says when the row changed under the action and reloads the rows", async () => {
    const user = userEvent.setup();
    const commands = commandPort();
    const queries: GridQuery[] = [];
    render(
      <DataTable
        source={readPort(queries)}
        columns={columns}
        getRowId={idOf}
        aria-label="People"
        features={[rowActions({ actions: [archive], port: commands.port })]}
      />,
    );
    await user.click(await screen.findByRole("button", { name: "Actions for 1" }));
    await user.click(within(await screen.findByRole("menu")).getByRole("menuitem", { name: "Archive" }));
    await commands.answer((commandId) => gridConflict(commandId, [{ rowId: "1", columnId: null, message: "Changed" }]));
    const alert = screen.getByRole("alert");
    expect(alert).toHaveTextContent("Archive for 1 was not done: the row was changed by someone else.");
    const reads = queries.length;
    await user.click(within(alert).getByRole("button", { name: "Reload" }));
    await settle();
    expect(queries.length).toBe(reads + 1);
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("does nothing for an action with neither onSelect nor a port", async () => {
    const user = userEvent.setup();
    render(
      <ServedDataTable
        rows={people}
        columns={columns}
        getRowId={idOf}
        aria-label="People"
        features={[rowActions({ actions: [archive] })]}
      />,
    );
    await user.click(screen.getByRole("button", { name: "Actions for 1" }));
    await user.click(within(await screen.findByRole("menu")).getByRole("menuitem", { name: "Archive" }));
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("knows its keys and targets, and needs its grid", () => {
    expect(isContextMenuKey({ key: "F10", shiftKey: false })).toBe(false);
    const fallback = document.createElement("tr");
    expect(elementOf(new EventTarget(), fallback)).toBe(fallback);
    expect(() => renderHook(() => useRowActionRunner())).toThrow("rendered outside a DataTable with rowActions()");
  });

  it("passes axe with a menu open, and renders on the server with the same markup", async () => {
    const user = userEvent.setup();
    const element = (
      <ServedDataTable
        rows={people}
        columns={columns}
        getRowId={idOf}
        aria-label="People"
        features={[rowSelection(), rowActions({ actions: [archive, remove], rowLabel: nameOf })]}
      />
    );
    const { unmount } = render(element);
    expect(await accessibilityViolations(document.body)).toEqual([]);
    await user.click(screen.getByRole("button", { name: "Actions for Chen" }));
    await screen.findByRole("menu");
    expect(await accessibilityViolations(document.body)).toEqual([]);
    unmount();
    const hydrated = await hydrateFromServer(element);
    expect(hydrated.html).toContain('data-slot="data-table-row-actions"');
    expect(hydrated.recoverable).toEqual([]);
    expect(hydrated.consoleErrors).toBe(0);
    hydrated.unmount();
  });
});
