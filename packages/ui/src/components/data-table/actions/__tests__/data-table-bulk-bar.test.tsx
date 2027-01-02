import type { GridPage, GridQuery } from "@repo/contracts";
import {
  gridApplied,
  type GridBulkActionCommand,
  type GridCommandPort,
  type GridCommandResult,
  gridConflict,
  gridOk,
  gridRejected,
  type GridLoadError,
  type GridQueryPort,
  type GridResult,
} from "@repo/ui-kit-logic";
import { DataTable, type DataTableColumnDef } from "@repo/ui/components/data-table";
import { bulkActions } from "@repo/ui/internal/data-grid/features/bulk-actions/bulk-actions";
import { rowSelection } from "@repo/ui/internal/data-grid/features/row-selection/row-selection";
import { act, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { ArchiveIcon } from "lucide-react";
import { describe, expect, it, vi } from "vite-plus/test";

import { accessibilityViolations } from "../../../../../test/axe";
import { ServedDataTable } from "../../../../../test/served-data-table";
import { hydrateFromServer } from "../../../../../test/server-render";

interface Person {
  readonly id: string;
  readonly name: string;
}

const people: readonly Person[] = [
  { id: "1", name: "Chen" },
  { id: "2", name: "Aisha" },
  { id: "3", name: "Bala" },
];
const columns: readonly DataTableColumnDef<Person>[] = [{ accessorKey: "name", header: "Name" }];
/** A person's id. */
const idOf = (person: Person): string => person.id;
const byName = rowSelection({ rowLabel: (row) => row.getValue<string>("name") });

/** The announcer's text. */
function announced(container: HTMLElement): string {
  return container.querySelector('[data-slot="data-table-announcer"]')?.textContent ?? "";
}

/** The ids of the rows marked selected. */
function selectedRows(container: HTMLElement): readonly string[] {
  return [...container.querySelectorAll('tr[data-state="selected"]')].map((row) => row.getAttribute("data-row-id") ?? "");
}

/** Lets pending promises and the announcer's microtask run. */
async function settle(): Promise<void> {
  await act(async () => {
    await Promise.resolve();
    await Promise.resolve();
  });
}

/** A read port that answers every query with the three people and `total`. */
function readPort(total: number | null, queries: GridQuery[] = []): GridQueryPort<Person> {
  return {
    capabilities: { sorting: true, filtering: true, search: true, grouping: false, totals: total !== null },
    load: (query: GridQuery): Promise<GridResult<GridPage<Person>, GridLoadError>> => {
      queries.push(query);
      return Promise.resolve(gridOk({ rows: people, total, nextCursor: null }));
    },
  };
}

/** A command port whose answers the test gives, one per command, in order. */
function commandPort(): {
  readonly port: GridCommandPort<GridBulkActionCommand>;
  readonly commands: GridBulkActionCommand[];
  answer(result: (commandId: string) => GridCommandResult): Promise<void>;
  fail(): Promise<void>;
} {
  const commands: GridBulkActionCommand[] = [];
  const pending: { resolve(result: GridCommandResult): void; reject(error: Error): void }[] = [];
  return {
    commands,
    port: {
      execute: (command: GridBulkActionCommand): Promise<GridCommandResult> => {
        commands.push(command);
        return new Promise<GridCommandResult>((resolve, reject) => void pending.push({ resolve, reject }));
      },
    },
    answer: async (result) => {
      const next = pending.shift();
      await act(async () => next?.resolve(result(commands.at(-1)?.commandId ?? "")));
      await settle();
    },
    fail: async () => {
      await act(async () => pending.shift()?.reject(new Error("offline")));
      await settle();
    },
  };
}

/** Selects every matching row of a server table through the page checkbox and the banner. */
async function selectAllMatching(user: ReturnType<typeof userEvent.setup>, offer: string): Promise<void> {
  await screen.findByRole("checkbox", { name: "Select row Chen" });
  await user.click(screen.getByRole("checkbox", { name: "Select all rows on this page" }));
  await user.click(screen.getByRole("button", { name: offer }));
}

describe("DataTable bulk actions", () => {
  it("acts on every matching row through the query, never the loaded rows, after the count is confirmed (audit D1)", async () => {
    const user = userEvent.setup();
    const commands = commandPort();
    const queries: GridQuery[] = [];
    const { container } = render(
      <DataTable
        source={readPort(1234, queries)}
        columns={columns}
        getRowId={idOf}
        aria-label="People"
        features={[
          byName,
          bulkActions({
            port: commands.port,
            actions: [{ id: "archive", label: "Archive", icon: <ArchiveIcon /> }],
            newCommandId: () => "command-1",
          }),
        ]}
      />,
    );
    await selectAllMatching(user, "Select all 1,234 matching rows");
    const bar = screen.getByRole("group", { name: "Bulk actions" });
    expect(within(bar).getByText("All 1,234 selected")).toBeInTheDocument();
    await user.click(within(bar).getByRole("button", { name: "Archive" }));
    const dialog = await screen.findByRole("alertdialog", { name: "Archive 1,234 rows?" });
    expect(dialog).toHaveTextContent("every row that matches the current filters and search");
    await user.click(within(dialog).getByRole("button", { name: "Cancel" }));
    expect(screen.queryByRole("alertdialog")).toBeNull();
    expect(commands.commands).toEqual([]);

    await user.click(within(bar).getByRole("button", { name: "Archive" }));
    await user.click(within(await screen.findByRole("alertdialog")).getByRole("button", { name: "Archive" }));
    expect(commands.commands).toEqual([
      {
        type: "row.bulk-action",
        commandId: "command-1",
        actionId: "archive",
        target: {
          kind: "all-matching",
          queryKey: expect.any(String),
          filter: null,
          search: "",
          excludedRowIds: [],
          count: 1234,
        },
      },
    ]);
    expect(bar).toHaveAttribute("aria-busy", "true");
    expect(within(bar).getByRole("status")).toHaveTextContent("Archive…");
    expect(within(bar).getByRole("button", { name: "Archive" })).toHaveAttribute("aria-disabled", "true");
    expect(within(bar).getByRole("button", { name: "Clear" })).toHaveAttribute("aria-disabled", "true");
    const reads = queries.length;
    await commands.answer(gridApplied);
    expect(announced(container)).toBe("Archive: done for 1,234 rows");
    expect(selectedRows(container)).toEqual([]);
    expect(screen.queryByRole("group", { name: "Bulk actions" })).toBeNull();
    expect(queries.length).toBe(reads + 1);
    expect(screen.getByRole("checkbox", { name: "Select all rows on this page" })).toHaveFocus();
  });

  it("sends picked rows by id without asking, and shows the action's rule and tone", async () => {
    const user = userEvent.setup();
    const commands = commandPort();
    render(
      <ServedDataTable
        rows={people}
        columns={columns}
        getRowId={idOf}
        aria-label="People"
        features={[
          byName,
          bulkActions({
            port: commands.port,
            actions: [
              { id: "delete", label: "Delete", destructive: true, confirm: "all-matching" },
              { id: "merge", label: "Merge", enabled: (target) => target.kind === "rows" && target.rowIds.length > 1 },
            ],
          }),
        ]}
      />,
    );
    expect(screen.queryByRole("group", { name: "Bulk actions" })).toBeNull();
    await user.click(screen.getByRole("checkbox", { name: "Select row Chen" }));
    const bar = screen.getByRole("group", { name: "Bulk actions" });
    // It appears because of what the reader did, so it fades in (behind motion-safe).
    expect(bar).toHaveClass("motion-safe:animate-in", "motion-safe:fade-in-0");
    expect(within(bar).getByText("1 selected")).toBeInTheDocument();
    expect(within(bar).getByRole("button", { name: "Merge" })).toHaveAttribute("aria-disabled", "true");
    expect(within(bar).getByRole("button", { name: "Delete" })).toHaveClass("bg-destructive/10");
    await user.click(screen.getByRole("checkbox", { name: "Select row Bala" }));
    expect(within(bar).getByRole("button", { name: "Merge" })).not.toHaveAttribute("aria-disabled", "true");
    await user.click(within(bar).getByRole("button", { name: "Delete" }));
    expect(screen.queryByRole("alertdialog")).toBeNull();
    expect(commands.commands.at(0)).toMatchObject({ actionId: "delete", target: { kind: "rows", rowIds: ["1", "3"] } });
    expect(commands.commands.at(0)?.commandId).toMatch(/^[0-9a-f-]{36}$/u);
    await commands.answer(gridApplied);
    expect(screen.queryByRole("group", { name: "Bulk actions" })).toBeNull();
  });

  it("keeps the selection after a rejection, says why and for which rows, and tries the same command again", async () => {
    const user = userEvent.setup();
    const commands = commandPort();
    const { container } = render(
      <ServedDataTable
        rows={people}
        columns={columns}
        getRowId={idOf}
        aria-label="People"
        features={[byName, bulkActions({ port: commands.port, actions: [{ id: "archive", label: "Archive" }] })]}
      />,
    );
    await user.click(screen.getByRole("checkbox", { name: "Select all rows on this page" }));
    const bar = screen.getByRole("group", { name: "Bulk actions" });
    await user.click(within(bar).getByRole("button", { name: "Archive" }));
    await commands.answer((commandId) =>
      gridRejected(commandId, "Two rows are locked", [
        { rowId: "2", columnId: null, message: "Locked" },
        { rowId: "3", columnId: "name", message: "Locked" },
        { rowId: "3", columnId: null, message: "Locked" },
      ]),
    );
    const alert = within(bar).getByRole("alert");
    expect(alert).toHaveTextContent("Archive was refused: Two rows are locked");
    expect(alert).toHaveTextContent("Rows: 2, 3");
    expect(selectedRows(container)).toEqual(["1", "2", "3"]);
    expect(bar).not.toHaveAttribute("aria-busy");
    await user.click(within(alert).getByRole("button", { name: "Try again" }));
    expect(commands.commands).toHaveLength(2);
    expect(commands.commands.at(1)).toEqual(commands.commands.at(0));
    expect(within(bar).queryByRole("alert")).toBeNull();
    await commands.answer(gridApplied);
    expect(announced(container)).toBe("Archive: done for 3 rows");
  });

  it("says a match the server could not read in its own words, naming the column by its header", async () => {
    const user = userEvent.setup();
    const commands = commandPort();
    render(
      <ServedDataTable
        rows={people}
        columns={columns}
        getRowId={idOf}
        aria-label="People"
        features={[byName, bulkActions({ port: commands.port, actions: [{ id: "archive", label: "Archive" }] })]}
      />,
    );
    await user.click(screen.getByRole("checkbox", { name: "Select all rows on this page" }));
    const bar = screen.getByRole("group", { name: "Bulk actions" });
    await user.click(within(bar).getByRole("button", { name: "Archive" }));
    await commands.answer((commandId) => ({
      ...gridRejected(commandId, "The rows could not be found"),
      because: { code: "unreadable-match", field: "name" },
    }));
    expect(within(bar).getByRole("alert")).toHaveTextContent(
      "Archive was refused: the filter on Name cannot be read here. Clear that filter and try again.",
    );
    await user.click(within(bar).getByRole("button", { name: "Try again" }));
    await commands.answer((commandId) => ({
      ...gridRejected(commandId, "The rows could not be found"),
      because: { code: "unreadable-match", field: "team" },
    }));
    expect(within(bar).getByRole("alert")).toHaveTextContent("the filter on team cannot be read here");
  });

  it("says when the rows changed under the action and reloads them, the selection kept", async () => {
    const user = userEvent.setup();
    const commands = commandPort();
    const queries: GridQuery[] = [];
    const { container } = render(
      <DataTable
        source={readPort(3, queries)}
        columns={columns}
        getRowId={idOf}
        aria-label="People"
        features={[byName, bulkActions({ port: commands.port, actions: [{ id: "archive", label: "Archive" }] })]}
      />,
    );
    await user.click(await screen.findByRole("checkbox", { name: "Select row Aisha" }));
    const bar = screen.getByRole("group", { name: "Bulk actions" });
    await user.click(within(bar).getByRole("button", { name: "Archive" }));
    await commands.answer((commandId) => gridConflict(commandId, [{ rowId: "2", columnId: null, message: "Changed" }]));
    const alert = within(bar).getByRole("alert");
    expect(alert).toHaveTextContent("Archive was not done: some of these rows were changed by someone else.");
    const reads = queries.length;
    await user.click(within(alert).getByRole("button", { name: "Reload" }));
    await settle();
    expect(queries.length).toBe(reads + 1);
    expect(within(bar).queryByRole("alert")).toBeNull();
    expect(selectedRows(container)).toEqual(["2"]);
  });

  it("reports a command that could not be sent, and forgets the problem once the selection is cleared", async () => {
    const user = userEvent.setup();
    const commands = commandPort();
    const { container } = render(
      <ServedDataTable
        rows={people}
        columns={columns}
        getRowId={idOf}
        aria-label="People"
        features={[byName, bulkActions({ port: commands.port, actions: [{ id: "archive", label: "Archive" }] })]}
      />,
    );
    await user.click(screen.getByRole("checkbox", { name: "Select row Chen" }));
    await user.click(screen.getByRole("button", { name: "Archive" }));
    await commands.fail();
    expect(screen.getByRole("alert")).toHaveTextContent("The action could not be sent. Check the connection and try again.");
    await user.click(screen.getByRole("checkbox", { name: "Select row Chen" }));
    await user.click(screen.getByRole("checkbox", { name: "Select row Chen" }));
    expect(screen.queryByRole("alert")).toBeNull();
    await user.click(screen.getByRole("button", { name: "Clear" }));
    await settle();
    expect(selectedRows(container)).toEqual([]);
    expect(announced(container)).toBe("Selection cleared");
    expect(screen.getByRole("checkbox", { name: "Select all rows on this page" })).toHaveFocus();
  });

  it("finishes a running command whose rows were unticked meanwhile, leaving focus where the person put it", async () => {
    const user = userEvent.setup();
    const commands = commandPort();
    const { container, unmount } = render(
      <ServedDataTable
        rows={people}
        columns={columns}
        getRowId={idOf}
        aria-label="People"
        features={[byName, bulkActions({ port: commands.port, actions: [{ id: "archive", label: "Archive" }] })]}
      />,
    );
    await user.click(screen.getByRole("checkbox", { name: "Select row Chen" }));
    await user.click(screen.getByRole("button", { name: "Archive" }));
    await user.click(screen.getByRole("checkbox", { name: "Select row Chen" }));
    const bar = screen.getByRole("group", { name: "Bulk actions" });
    expect(bar).toHaveAttribute("aria-busy", "true");
    expect(within(bar).getByText("1 selected")).toBeInTheDocument();
    await commands.answer(gridApplied);
    expect(announced(container)).toBe("Archive: done for 1 row");
    expect(screen.queryByRole("group", { name: "Bulk actions" })).toBeNull();
    expect(screen.getByRole("checkbox", { name: "Select row Chen" })).toHaveFocus();

    await user.click(screen.getByRole("checkbox", { name: "Select row Aisha" }));
    await user.click(screen.getByRole("button", { name: "Archive" }));
    unmount();
    await commands.answer(gridApplied);
    expect(commands.commands).toHaveLength(2);
  });

  it("confirms every matching row when the server does not count, with a destructive confirmation", async () => {
    const user = userEvent.setup();
    const commands = commandPort();
    render(
      <DataTable
        source={readPort(null)}
        columns={columns}
        getRowId={idOf}
        aria-label="People"
        features={[byName, bulkActions({ port: commands.port, actions: [{ id: "delete", label: "Delete", destructive: true }] })]}
      />,
    );
    await selectAllMatching(user, "Select all matching rows");
    expect(screen.getByText("All matching selected")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Delete" }));
    const dialog = await screen.findByRole("alertdialog", { name: "Delete all matching rows?" });
    const confirm = within(dialog).getByRole("button", { name: "Delete" });
    expect(confirm).toHaveClass("bg-destructive/10");
    expect(await accessibilityViolations(document.body)).toEqual([]);
    await user.click(confirm);
    expect(commands.commands.at(0)?.target).toMatchObject({ kind: "all-matching", count: null });
    await commands.answer(gridApplied);
  });

  it("names its command with a counter where the browser has no random UUIDs", async () => {
    const user = userEvent.setup();
    const commands = commandPort();
    const uuid = vi.spyOn(crypto, "randomUUID").mockImplementation(() => {
      throw new TypeError("not a secure context");
    });
    render(
      <ServedDataTable
        rows={people}
        columns={columns}
        getRowId={idOf}
        aria-label="People"
        features={[byName, bulkActions({ port: commands.port, actions: [{ id: "archive", label: "Archive" }] })]}
      />,
    );
    await user.click(screen.getByRole("checkbox", { name: "Select row Chen" }));
    await user.click(screen.getByRole("button", { name: "Archive" }));
    uuid.mockRestore();
    expect(commands.commands.at(0)?.commandId).toMatch(/^grid-command-\d+-\d+$/u);
  });

  it("passes axe and renders on the server with the same markup", async () => {
    const element = (
      <ServedDataTable
        rows={people}
        columns={columns}
        getRowId={idOf}
        aria-label="People"
        features={[byName, bulkActions({ port: commandPort().port, actions: [{ id: "archive", label: "Archive" }] })]}
        initialState={{ rowSelection: { kind: "explicit", queryKey: "", ids: new Set(["2"]) } }}
      />
    );
    const { container, unmount } = render(element);
    expect(screen.getByRole("group", { name: "Bulk actions" })).toBeInTheDocument();
    expect(await accessibilityViolations(container)).toEqual([]);
    unmount();
    const hydrated = await hydrateFromServer(element);
    expect(hydrated.html).toContain('data-slot="data-table-bulk-bar"');
    expect(hydrated.recoverable).toEqual([]);
    expect(hydrated.consoleErrors).toBe(0);
    hydrated.unmount();
  });
});

describe("DataTable bulk actions that confirm picked rows", () => {
  it("asks before a destructive action on picked rows by default, naming the count, and cancels back to its button", async () => {
    const user = userEvent.setup();
    const commands = commandPort();
    const { container } = render(
      <ServedDataTable
        rows={people}
        columns={columns}
        getRowId={idOf}
        aria-label="People"
        features={[
          byName,
          bulkActions({
            port: commands.port,
            actions: [
              { id: "delete", label: "Delete", destructive: true },
              { id: "archive", label: "Archive", confirm: "always" },
            ],
          }),
        ]}
      />,
    );
    await user.click(screen.getByRole("checkbox", { name: "Select row Chen" }));
    await user.click(screen.getByRole("checkbox", { name: "Select row Bala" }));
    const bar = screen.getByRole("group", { name: "Bulk actions" });
    await user.click(within(bar).getByRole("button", { name: "Delete" }));
    const dialog = await screen.findByRole("alertdialog", { name: "Delete 2 rows?" });
    expect(within(dialog).getByText("This acts on the selected rows only.")).toBeInTheDocument();
    expect(await accessibilityViolations(container.ownerDocument.body)).toEqual([]);
    await user.click(within(dialog).getByRole("button", { name: "Cancel" }));
    await waitFor(() => expect(screen.queryByRole("alertdialog")).toBeNull());
    expect(commands.commands).toEqual([]);
    await waitFor(() => expect(within(bar).getByRole("button", { name: "Delete" })).toHaveFocus());

    // An action that says so asks too, and runs once confirmed.
    await user.click(within(bar).getByRole("button", { name: "Archive" }));
    const archive = await screen.findByRole("alertdialog", { name: "Archive 2 rows?" });
    await user.click(within(archive).getByRole("button", { name: "Archive" }));
    expect(commands.commands.at(0)).toMatchObject({ actionId: "archive", target: { kind: "rows", rowIds: ["1", "3"] } });
  });
});
