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
  type GridRowCreateCommand,
} from "@repo/ui-kit-logic";
import { DataTable, type DataTableColumnDef, type DataTableFeature } from "@repo/ui/components/data-table";
import { draftRows } from "@repo/ui/internal/data-grid/features/draft-rows/draft-rows";
import { act, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vite-plus/test";

import { accessibilityViolations } from "../../../../../../test/axe";
import { ServedDataTable } from "../../../../../../test/served-data-table";
import { hydrateFromServer } from "../../../../../../test/server-render";

interface Person {
  readonly id: string;
  readonly name: string;
}

const people: readonly Person[] = [{ id: "1", name: "Chen" }];
const columns: readonly DataTableColumnDef<Person>[] = [{ accessorKey: "name", header: "Name" }];
/** A person's id. */
const idOf = (person: Person): string => person.id;

/** A command port whose answers the test gives, one per command, in order. */
function controlledPort(): {
  readonly port: GridCommandPort<GridRowCreateCommand<Person>>;
  readonly commands: GridRowCreateCommand<Person>[];
  answer(result: GridCommandResult | Error): Promise<void>;
} {
  const commands: GridRowCreateCommand<Person>[] = [];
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

/** The feature with a one-field editor and numbered command ids. */
function featureFor(port: GridCommandPort<GridRowCreateCommand<Person>>, ids = true): DataTableFeature {
  let count = 0;
  return draftRows<Person>({
    port,
    createDraft: () => ({ id: "", name: "" }),
    renderEditor: (draft, change) => (
      <label>
        Name
        <input value={draft.name} onChange={(event) => change({ ...draft, name: event.target.value })} />
      </label>
    ),
    ...(ids ? { newCommandId: () => `c${String(++count)}` } : {}),
  });
}

/** The announcer's text, after its microtask. */
async function announced(container: HTMLElement): Promise<string> {
  await act(async () => Promise.resolve());
  return container.querySelector('[data-slot="data-table-announcer"]')?.textContent ?? "";
}

describe("DataTable draft rows", () => {
  it("starts a draft with focus in its first field, saves it as a create command, and reads the rows again", async () => {
    const user = userEvent.setup();
    const { port, commands, answer } = controlledPort();
    let loads = 0;
    const source: GridQueryPort<Person> = {
      capabilities: { sorting: true, filtering: true, search: true, grouping: false, totals: true },
      load: async (): Promise<GridResult<GridPage<Person>, GridLoadError>> => {
        loads += 1;
        return gridOk({ rows: people, total: 1, nextCursor: null });
      },
    };
    const { container } = render(
      <DataTable source={source} columns={columns} getRowId={idOf} aria-label="People" features={[featureFor(port)]} />,
    );
    await act(async () => Promise.resolve());
    const add = screen.getByRole("button", { name: "Add row" });
    await user.click(add);
    const draft = screen.getByRole("group", { name: "New row 1" });
    expect(draft).toHaveAttribute("data-status", "draft");
    expect(within(draft).getByRole("textbox", { name: "Name" })).toHaveFocus();
    await user.keyboard("Dana");
    await user.click(within(draft).getByRole("button", { name: "Save" }));
    expect(commands).toEqual([
      { type: "row.create", commandId: "c1", draftId: "draft-1", row: { id: "", name: "Dana" }, afterRowId: null },
    ]);
    expect(draft).toHaveAttribute("aria-busy", "true");
    expect(within(draft).getByRole("button", { name: "Save" })).toHaveAttribute("aria-disabled", "true");
    expect(within(draft).getByRole("button", { name: "Discard" })).toBeDisabled();
    const before = loads;
    await answer(gridApplied("c1"));
    expect(screen.queryByRole("group", { name: "New row 1" })).toBeNull();
    expect(add).toHaveFocus();
    expect(await announced(container)).toBe("New row 1 saved");
    await act(async () => Promise.resolve());
    expect(loads).toBeGreaterThan(before);
  });

  it("keeps a refused, conflicting or failed draft with the reason, and discards it back to Add row", async () => {
    const user = userEvent.setup();
    const { port, answer } = controlledPort();
    const { container } = render(
      <ServedDataTable rows={people} columns={columns} getRowId={idOf} aria-label="People" features={[featureFor(port)]} />,
    );
    await user.click(screen.getByRole("button", { name: "Add row" }));
    await user.keyboard("Eve");
    const draft = screen.getByRole("group", { name: "New row 1" });
    const save = within(draft).getByRole("button", { name: "Save" });
    await user.click(save);
    await answer(gridRejected("c1", "Name is taken"));
    expect(within(draft).getByRole("alert")).toHaveTextContent("The row was not saved: Name is taken");
    expect(within(draft).getByRole("textbox", { name: "Name" })).toHaveValue("Eve");
    expect(draft).not.toHaveAttribute("aria-busy");
    await user.click(save);
    expect(within(draft).queryByRole("alert")).toBeNull();
    await answer(gridConflict("c2", []));
    expect(within(draft).getByRole("alert")).toHaveTextContent("the rows changed meanwhile");
    await user.click(save);
    await answer(new Error("offline"));
    expect(within(draft).getByRole("alert")).toHaveTextContent("Check your connection");
    await user.click(within(draft).getByRole("button", { name: "Discard" }));
    expect(screen.queryByRole("group")).toBeNull();
    expect(screen.queryByRole("region", { name: "New rows" })).toBeNull();
    expect(screen.getByRole("button", { name: "Add row" })).toHaveFocus();
    expect(await announced(container)).toBe("New row 1 discarded");
  });

  it("lists drafts newest first, focuses a draft with no field itself, and makes UUID command ids by default", async () => {
    const user = userEvent.setup();
    const { port, commands } = controlledPort();
    const plain = draftRows<Person>({
      port,
      createDraft: () => ({ id: "", name: "Ann" }),
      renderEditor: (draft) => <span>{draft.name}</span>,
      labels: { add: "New person" },
    });
    render(<ServedDataTable rows={people} columns={columns} getRowId={idOf} aria-label="People" features={[plain]} />);
    await user.click(screen.getByRole("button", { name: "New person" }));
    await user.click(screen.getByRole("button", { name: "New person" }));
    const list = screen.getByRole("region", { name: "New rows" });
    expect(
      within(list)
        .getAllByRole("group")
        .map((group) => group.getAttribute("aria-label")),
    ).toEqual(["New row 2", "New row 1"]);
    expect(screen.getByRole("group", { name: "New row 2" })).toHaveFocus();
    await user.click(within(screen.getByRole("group", { name: "New row 1" })).getByRole("button", { name: "Save" }));
    expect(commands.at(0)?.commandId).toMatch(/^[0-9a-f-]{36}$/u);
    expect(commands.at(0)?.draftId).toBe("draft-1");
  });

  it("passes axe with a draft open and renders on the server with the same markup", async () => {
    const user = userEvent.setup();
    const { port } = controlledPort();
    const element = (
      <ServedDataTable rows={people} columns={columns} getRowId={idOf} aria-label="People" features={[featureFor(port)]} />
    );
    const { container, unmount } = render(element);
    await user.click(screen.getByRole("button", { name: "Add row" }));
    expect(await accessibilityViolations(container)).toEqual([]);
    unmount();
    const hydrated = await hydrateFromServer(element);
    expect(hydrated.html).toContain("Add row");
    expect(hydrated.recoverable).toEqual([]);
    expect(hydrated.consoleErrors).toBe(0);
    hydrated.unmount();
  });
});
