import {
  gridConflict,
  gridRejected,
  type GridCellEditCommand,
  type GridCommandPort,
  type GridCommandResult,
} from "@repo/ui-kit-logic";
import {
  type DataTableCellEdit,
  type DataTableColumnDef,
  type DataTableFeature,
  editing,
  type EditingOptions,
  keyboardNavigation,
} from "@repo/ui/components/data-table";
import { cellEditor } from "@repo/ui/components/data-table-cells/data-table-cells";
import { act, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import * as React from "react";
import { describe, expect, it } from "vite-plus/test";
import { z } from "zod";

import { accessibilityViolations } from "../../../../../test/axe";
import { ServedDataTable } from "../../../../../test/served-data-table";

interface Item {
  readonly id: string;
  readonly name: string;
  readonly qty: number;
  readonly active: boolean;
}

const ITEMS: readonly Item[] = [
  { id: "1", name: "Bolt", qty: 4, active: true },
  { id: "2", name: "Nut", qty: 9, active: false },
  { id: "3", name: "Gear", qty: 2, active: true },
];

const columns: readonly DataTableColumnDef<Item>[] = [
  { accessorKey: "name", header: "Name", meta: { editor: cellEditor("text", {}), validate: { schema: z.string().min(1) } } },
  {
    accessorKey: "qty",
    header: "Qty",
    meta: {
      align: "end",
      editor: cellEditor("number", { integer: true }),
      validate: { schema: z.number().min(0) },
      editable: (row) => row.getValue<string>("name") !== "Gear",
    },
  },
  { accessorKey: "active", header: "Active", meta: { editor: cellEditor("boolean", {}) } },
];

/** A person's id. */
const idOf = (item: Item): string => item.id;

/** A command port whose answers the test gives, one per command, in order. */
function controlledPort(): {
  readonly port: GridCommandPort<GridCellEditCommand>;
  readonly commands: GridCellEditCommand[];
  answer(result: GridCommandResult | Error): Promise<void>;
} {
  const commands: GridCellEditCommand[] = [];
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
        await Promise.resolve();
      });
    },
  };
}

/** Local rows that follow each edit, as a consumer's state would. */
function LocalTable(props: {
  readonly options?: EditingOptions;
  readonly features?: readonly DataTableFeature[];
  readonly onEdit?: (edit: DataTableCellEdit) => void;
}): React.JSX.Element {
  const [items, setItems] = React.useState(ITEMS);
  const [features] = React.useState(
    (): readonly DataTableFeature[] =>
      props.features ?? [
        keyboardNavigation(),
        editing({
          newCommandId: counter(),
          onCellEdit: (edit) => {
            props.onEdit?.(edit);
            setItems((previous) =>
              previous.map((item) => (item.id === edit.rowId ? { ...item, [edit.columnId]: edit.value } : item)),
            );
          },
          ...props.options,
        }),
      ],
  );
  return <ServedDataTable rows={items} columns={columns} getRowId={idOf} aria-label="Items" features={features} />;
}

/** Numbered command ids. */
function counter(): () => string {
  let count = 0;
  return () => `c${String(++count)}`;
}

/** The body cell of row `id` and column `column`. */
function cellOf(id: string, column: string): HTMLElement {
  const cell = document.querySelector<HTMLElement>(`table tr[data-row-id="${id}"] > td[data-column-id="${column}"]`);
  if (cell === null) throw new Error(`no cell ${id}/${column}`);
  return cell;
}

/** The announcer's text, after its microtask. */
async function announced(): Promise<string> {
  await act(async () => Promise.resolve());
  return document.querySelector('[data-slot="data-table-announcer"]')?.textContent ?? "";
}

/** Focuses a cell as a click would. */
async function focusCell(id: string, column: string): Promise<HTMLElement> {
  const cell = cellOf(id, column);
  await act(async () => cell.focus());
  return cell;
}

describe("DataTable cell editing", () => {
  it("opens with Enter, commits with Enter and moves down, through onCellEdit for local rows", async () => {
    const user = userEvent.setup();
    const edits: DataTableCellEdit[] = [];
    render(<LocalTable onEdit={(edit) => edits.push(edit)} />);
    await focusCell("1", "name");
    await user.keyboard("{Enter}");
    const input = screen.getByRole("textbox", { name: "Name of Bolt" });
    expect(input).toHaveFocus();
    expect(input).toHaveValue("Bolt");
    expect(await announced()).toBe("Editing Name of Bolt. Enter saves, Escape cancels.");
    await user.clear(input);
    await user.type(input, "Bolt M6{Enter}");
    expect(edits).toEqual([{ rowId: "1", columnId: "name", value: "Bolt M6", previous: "Bolt", origin: "edit" }]);
    expect(cellOf("1", "name")).toHaveTextContent("Bolt M6");
    expect(cellOf("2", "name")).toHaveFocus();
    expect(await announced()).toBe("Name of Bolt M6 saved");
  });

  it("opens with a typed character, commits with Tab to the next cell, and cancels with Escape", async () => {
    const user = userEvent.setup();
    render(<LocalTable />);
    await focusCell("2", "name");
    await user.keyboard("W");
    const input = screen.getByRole("textbox", { name: "Name of Nut" });
    expect(input).toHaveValue("W");
    await user.keyboard("asher{Tab}");
    expect(cellOf("2", "name")).toHaveTextContent("Washer");
    expect(cellOf("2", "qty")).toHaveFocus();
    await user.keyboard("{F2}");
    const qty = screen.getByRole("textbox", { name: "Qty of Washer" });
    await user.keyboard("{Backspace}{Backspace}5{Escape}");
    expect(qty).not.toBeInTheDocument();
    expect(cellOf("2", "qty")).toHaveTextContent("9");
    expect(cellOf("2", "qty")).toHaveFocus();
    expect(await announced()).toBe("Edit cancelled");
  });

  it("keeps a refused draft open with its reason tied to the editor, and never edits a cell the column locks", async () => {
    const user = userEvent.setup();
    const { container } = render(<LocalTable />);
    await focusCell("1", "qty");
    await user.keyboard("{Enter}");
    const input = screen.getByRole("textbox", { name: "Qty of Bolt" });
    await user.clear(input);
    await user.type(input, "-3{Enter}");
    expect(input).toHaveAttribute("aria-invalid", "true");
    const message = document.getElementById(input.getAttribute("aria-describedby") ?? "");
    expect(message).toHaveTextContent("Enter 0 or more.");
    await user.clear(input);
    await user.type(input, "1");
    expect(input).not.toHaveAttribute("aria-invalid");
    await user.type(input, ".5{Enter}");
    expect(input).toHaveAttribute("aria-invalid", "true");
    expect(document.getElementById(input.getAttribute("aria-describedby") ?? "")).toHaveTextContent("Enter a whole number.");
    expect(await accessibilityViolations(container)).toEqual([]);
    await user.keyboard("{Escape}");
    await focusCell("3", "qty");
    await user.keyboard("{Enter}");
    expect(screen.queryByRole("textbox")).not.toBeInTheDocument();
  });

  it("sends each commit through the port, shows it at once, and rolls back a rejection with its reason", async () => {
    const user = userEvent.setup();
    const { port, commands, answer } = controlledPort();
    const features = [keyboardNavigation(), editing({ port, newCommandId: counter() })];
    render(<ServedDataTable rows={ITEMS} columns={columns} getRowId={idOf} aria-label="Items" features={features} />);
    await focusCell("1", "name");
    await user.keyboard("{Enter}{Control>}a{/Control}Rivet{Enter}");
    expect(commands).toEqual([
      { type: "cell.edit", commandId: "c1", rowId: "1", columnId: "name", value: "Rivet", previous: "Bolt", origin: "edit" },
    ]);
    expect(cellOf("1", "name")).toHaveTextContent("Rivet");
    expect(cellOf("1", "name").querySelector('[data-slot="data-table-cell-pending"]')).toHaveTextContent("Saving");
    expect(cellOf("1", "name").closest("tr")).toHaveAttribute("aria-busy", "true");
    await answer(gridRejected("c1", "The name is taken", []));
    expect(cellOf("1", "name")).toHaveTextContent("Bolt");
    expect(cellOf("1", "name").closest("tr")).toHaveAttribute("data-edit-status", "error");
    expect(within(cellOf("1", "name")).getByText("Name of Bolt not saved: The name is taken")).toHaveClass("sr-only");
    expect(await announced()).toBe("Name of Bolt not saved: The name is taken");
  });

  it("shows the server's value after a conflict, and says a failed call did not go through", async () => {
    const user = userEvent.setup();
    const { port, answer } = controlledPort();
    const features = [keyboardNavigation(), editing({ port, newCommandId: counter() })];
    render(<ServedDataTable rows={ITEMS} columns={columns} getRowId={idOf} aria-label="Items" features={features} />);
    await focusCell("1", "name");
    await user.keyboard("{Enter}{Control>}a{/Control}Rivet{Enter}");
    await answer(
      gridConflict(
        "c1",
        [{ rowId: "1", columnId: "name", message: "changed" }],
        [{ rowId: "1", columnId: "name", server: "Bolt M8" }],
      ),
    );
    expect(cellOf("1", "name")).toHaveTextContent("Bolt M8");
    expect(await announced()).toBe("Name of Bolt not saved: someone else changed it. The latest value is shown.");
    await focusCell("2", "name");
    await user.keyboard("{Enter}{Control>}a{/Control}Pin{Enter}");
    await answer(new Error("offline"));
    expect(cellOf("2", "name")).toHaveTextContent("Nut");
    expect(await announced()).toBe("Name of Nut not saved: the change did not go through. Try again.");
  });

  it("undoes and redoes edits with the platform's shortcut, as new commands", async () => {
    const user = userEvent.setup();
    const edits: DataTableCellEdit[] = [];
    render(<LocalTable onEdit={(edit) => edits.push(edit)} />);
    await focusCell("1", "name");
    await user.keyboard("{Enter}{Control>}a{/Control}Rivet{Enter}");
    await focusCell("1", "name");
    await user.keyboard("{Control>}z{/Control}");
    expect(cellOf("1", "name")).toHaveTextContent("Bolt");
    expect(await announced()).toBe("Undone: Name of Bolt");
    await user.keyboard("{Control>}y{/Control}");
    expect(cellOf("1", "name")).toHaveTextContent("Rivet");
    expect(await announced()).toBe("Redone: Name of Rivet");
    await user.keyboard("{Control>}y{/Control}");
    expect(await announced()).toBe("Nothing to redo");
    expect(edits.map((edit) => edit.origin)).toEqual(["edit", "undo", "redo"]);
  });

  it("opens on a double-click or a click on the focused cell, and flips a switch at once", async () => {
    const user = userEvent.setup();
    const edits: DataTableCellEdit[] = [];
    render(<LocalTable onEdit={(edit) => edits.push(edit)} />);
    await user.dblClick(cellOf("2", "name"));
    expect(screen.getByRole("textbox", { name: "Name of Nut" })).toHaveFocus();
    await user.keyboard("{Escape}");
    await user.click(cellOf("3", "name"));
    expect(screen.queryByRole("textbox")).not.toBeInTheDocument();
    await user.click(cellOf("3", "name"));
    expect(screen.getByRole("textbox", { name: "Name of Gear" })).toBeInTheDocument();
    await user.keyboard("{Escape}");
    await user.click(screen.getByRole("switch", { name: "Active of Nut" }));
    expect(edits.at(-1)).toEqual({ rowId: "2", columnId: "active", value: true, previous: false, origin: "edit" });
    expect(screen.getByRole("switch", { name: "Active of Nut" })).toBeChecked();
  });
});
