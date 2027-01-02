// Cell editing where the table is not the plain case: in mobile cards, with the toolbar's Undo and Redo, a failed save's
// reason on hover, grouped and read-only columns, the column's own renderer under a pending value, words from a
// language pack, and the keys and clicks that must leave the cells alone.
import {
  gridApplied,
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
  mobileCards,
} from "@repo/ui/components/data-table";
import { cellEditor } from "@repo/ui/components/data-table-cells/data-table-cells";
import { UiKitLabelsProvider } from "@repo/ui/components/ui-kit-labels-provider";
import { UI_KIT_LANGUAGE_PACKS } from "@repo/ui/lib/labels/all-language-packs";
import { act, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import * as React from "react";
import { renderToString } from "react-dom/server";
import { describe, expect, it, vi } from "vite-plus/test";
import { z } from "zod";

import { ServedDataTable } from "../../../../../test/served-data-table";

interface Part {
  readonly id: string;
  readonly name: string;
  readonly qty: number;
  readonly code: string;
}

const PARTS: readonly Part[] = [
  { id: "1", name: "Bolt", qty: 4, code: "B-1" },
  { id: "2", name: "Nut", qty: 9, code: "N-1" },
];

/** Columns in a group, one the feature must leave alone, and one with its own renderer. */
const columns: readonly DataTableColumnDef<Part>[] = [
  {
    id: "part",
    header: "Part",
    columns: [
      {
        accessorKey: "name",
        header: "Name",
        meta: { editor: cellEditor("text", {}), validate: { schema: z.string().min(2) } },
        cell: (context) => <strong data-testid={`name-${context.row.id}`}>{context.getValue<string>()}</strong>,
      },
      { accessorKey: "code", header: "Code", meta: { editor: cellEditor("text", {}), readOnly: true } },
    ],
  },
  {
    accessorKey: "qty",
    header: "Qty",
    meta: {
      editor: cellEditor("number", { integer: true }),
      editable: true,
      // A nut comes in tens; anything else in any number.
      validateFor: (row) => ({ schema: row.value("name") === "Nut" ? z.number().multipleOf(10) : z.number() }),
    },
  },
];

/** Numbered command ids. */
function counter(): () => string {
  let count = 0;
  return () => `c${String(++count)}`;
}

/** A port whose answers the test gives, in order. */
function controlledPort(): {
  readonly port: GridCommandPort<GridCellEditCommand>;
  answer(result: GridCommandResult): Promise<void>;
} {
  const pending: ((result: GridCommandResult) => void)[] = [];
  return {
    port: { execute: () => new Promise<GridCommandResult>((resolve) => void pending.push(resolve)) },
    answer: async (result) => {
      await act(async () => {
        pending.shift()?.(result);
        await Promise.resolve();
        await Promise.resolve();
      });
    },
  };
}

/** Rows that follow each edit. */
function Parts(props: { readonly options?: EditingOptions; readonly extra?: readonly DataTableFeature[] }): React.JSX.Element {
  const [parts, setParts] = React.useState(PARTS);
  const [features] = React.useState((): readonly DataTableFeature[] => [
    keyboardNavigation(),
    editing({
      newCommandId: counter(),
      onCellEdit: (edit: DataTableCellEdit) =>
        setParts((previous) =>
          previous.map((part) => (part.id === edit.rowId ? { ...part, [edit.columnId]: edit.value } : part)),
        ),
      ...props.options,
    }),
    ...(props.extra ?? []),
  ]);
  return <ServedDataTable rows={parts} columns={columns} getRowId={(part) => part.id} aria-label="Parts" features={features} />;
}

/** The body cell of row `id` and column `column` in the table. */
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

/** The card list. */
function cards(): HTMLElement {
  const list = document.querySelector<HTMLElement>('[data-slot="data-table-cards"]');
  if (list === null) throw new Error("no cards");
  return list;
}

describe("cell editing in mobile cards", () => {
  it("opens from a visible button, keeps a refused draft with its reason in the flow, and saves or cancels in place", async () => {
    const user = userEvent.setup();
    render(<Parts options={{ newCommandId: undefined }} extra={[mobileCards()]} />);
    const first = within(cards()).getAllByRole("listitem").at(0);
    if (first === undefined) throw new Error("no card");
    await user.click(within(first).getByRole("button", { name: "Edit Name" }));
    const input = within(first).getByRole("textbox", { name: "Name of Bolt" });
    expect(input).toHaveFocus();
    await user.clear(input);
    await user.type(input, "B");
    await user.click(within(first).getByRole("button", { name: "Save" }));
    expect(input).toHaveAttribute("aria-invalid", "true");
    expect(input).toHaveFocus();
    expect(document.getElementById(input.getAttribute("aria-describedby") ?? "")).toHaveTextContent("Use at least 2 characters.");
    await user.keyboard("{Tab}");
    expect(within(first).getByRole("textbox", { name: "Name of Bolt" })).toBeInTheDocument();
    await user.click(within(first).getByRole("button", { name: "Edit Qty" }));
    expect(within(first).getAllByRole("textbox")).toHaveLength(1);
    await user.click(within(first).getByRole("button", { name: "Cancel" }));
    expect(within(first).getByRole("button", { name: "Edit Name" })).toHaveFocus();
    await user.click(within(first).getByRole("button", { name: "Edit Qty" }));
    await user.keyboard("{Control>}a{/Control}12{Enter}");
    expect(within(first).getByRole("button", { name: "Edit Qty" })).toHaveFocus();
    expect(cellOf("1", "qty")).toHaveTextContent("12");
    expect(await announced()).toBe("Qty of Bolt saved");
  });

  it("leaves the table's cell alone while its card edits", async () => {
    const user = userEvent.setup();
    render(<Parts extra={[mobileCards()]} />);
    const first = within(cards()).getAllByRole("listitem").at(0);
    if (first === undefined) throw new Error("no card");
    await user.click(within(first).getByRole("button", { name: "Edit Qty" }));
    expect(within(cellOf("1", "qty")).queryByRole("textbox")).not.toBeInTheDocument();
    await user.dblClick(cellOf("2", "qty"));
    expect(within(cellOf("2", "qty")).queryByRole("textbox")).not.toBeInTheDocument();
  });
});

describe("cell editing's toolbar, reasons and columns", () => {
  it("undoes and redoes from the toolbar, naming the step each button takes", async () => {
    const user = userEvent.setup();
    render(<Parts />);
    const undo = screen.getByRole("button", { name: "Undo" });
    const redo = screen.getByRole("button", { name: "Redo" });
    expect(undo).toBeDisabled();
    expect(undo).toHaveAttribute("aria-keyshortcuts", "Control+Z");
    expect(redo).toHaveAttribute("aria-keyshortcuts", "Control+Y Control+Shift+Z");
    await user.dblClick(cellOf("1", "qty"));
    await user.keyboard("{Control>}a{/Control}7{Enter}");
    expect(undo).toBeEnabled();
    await user.hover(undo);
    expect(await screen.findByText("Undo the edit to Qty of Bolt")).toBeInTheDocument();
    await user.click(undo);
    expect(cellOf("1", "qty")).toHaveTextContent("4");
    await user.hover(redo);
    expect(await screen.findByText("Redo the edit to Qty of Bolt")).toBeInTheDocument();
    await user.click(redo);
    expect(cellOf("1", "qty")).toHaveTextContent("7");
  });

  it("shows the Mac's shortcuts on a Mac, and no toolbar when the history is off", () => {
    const platform = vi.spyOn(navigator, "platform", "get").mockReturnValue("MacIntel");
    const { unmount } = render(<Parts options={{ history: { limit: 5 } }} />);
    expect(screen.getByRole("button", { name: "Undo" })).toHaveAttribute("aria-keyshortcuts", "Meta+Z");
    expect(screen.getByRole("button", { name: "Redo" })).toHaveAttribute("aria-keyshortcuts", "Meta+Shift+Z");
    unmount();
    platform.mockRestore();
    render(<Parts options={{ history: false }} />);
    expect(screen.queryByRole("button", { name: "Undo" })).not.toBeInTheDocument();
  });

  it("shows a refused save's reason on hover, keeps the column's own renderer under a pending value, and commits on blur", async () => {
    const user = userEvent.setup();
    const { port, answer } = controlledPort();
    render(
      <>
        <Parts options={{ port }} />
        <button type="button">Elsewhere</button>
      </>,
    );
    await user.dblClick(cellOf("2", "name"));
    await user.keyboard("{Control>}a{/Control}Washer");
    await user.click(screen.getByRole("button", { name: "Elsewhere" }));
    expect(screen.getByTestId("name-2")).toHaveTextContent("Washer");
    expect(cellOf("2", "name").querySelector('[data-slot="data-table-edit-hint"]')).toBeNull();
    await answer(gridRejected("c1", "Locked", []));
    const mark = cellOf("2", "name").querySelector<HTMLElement>('[data-slot="data-table-cell-failure"]');
    if (mark === null) throw new Error("no failure mark");
    await user.hover(mark);
    expect(await screen.findAllByText("Name of Nut not saved: Locked")).toHaveLength(2);
    expect(screen.getByTestId("name-2")).toHaveTextContent("Nut");
  });

  it("never wraps a read-only column, and lets a saved value go once the rows hold it", async () => {
    const user = userEvent.setup();
    const { port, answer } = controlledPort();
    const features = [keyboardNavigation(), editing({ port, newCommandId: counter() })];
    const { rerender } = render(
      <ServedDataTable rows={PARTS} columns={columns} getRowId={(part) => part.id} aria-label="Parts" features={features} />,
    );
    expect(cellOf("1", "code").querySelector('[data-slot="data-table-editable-cell"]')).toBeNull();
    await user.dblClick(cellOf("1", "code"));
    expect(screen.queryByRole("textbox")).not.toBeInTheDocument();
    await user.dblClick(cellOf("1", "qty"));
    await user.keyboard("{Control>}a{/Control}5{Enter}");
    await answer(gridApplied("c1"));
    expect(cellOf("1", "qty")).toHaveTextContent("5");
    const caughtUp = PARTS.map((part) => (part.id === "1" ? { ...part, qty: 5 } : part));
    rerender(
      <ServedDataTable rows={caughtUp} columns={columns} getRowId={(part) => part.id} aria-label="Parts" features={features} />,
    );
    rerender(
      <ServedDataTable rows={PARTS} columns={columns} getRowId={(part) => part.id} aria-label="Parts" features={features} />,
    );
    expect(cellOf("1", "qty")).toHaveTextContent("4");
  });

  it("checks a cell by a rule its row decides", async () => {
    const user = userEvent.setup();
    render(<Parts />);
    await user.dblClick(cellOf("2", "qty"));
    await user.keyboard("{Control>}a{/Control}15{Enter}");
    expect(screen.getByRole("textbox")).toHaveAttribute("aria-invalid", "true");
    await user.keyboard("{Control>}a{/Control}20{Enter}");
    expect(cellOf("2", "qty")).toHaveTextContent("20");
  });

  it("leaves keys inside an editor, on a plain cell and while another edit is open to the grid", async () => {
    const user = userEvent.setup();
    render(<Parts />);
    await act(async () => cellOf("1", "code").focus());
    await user.keyboard("x");
    expect(screen.queryByRole("textbox")).not.toBeInTheDocument();
    await act(async () => cellOf("1", "name").focus());
    await user.keyboard("{Enter}");
    const input = screen.getByRole("textbox", { name: "Name of Bolt" });
    await user.keyboard("{F2}z");
    expect(input).toHaveValue("Boltz");
    await user.dblClick(cellOf("2", "qty"));
    expect(screen.getAllByRole("textbox")).toHaveLength(1);
  });
});

describe("cell editing's words", () => {
  it("speaks the language pack, with the consumer's own words over it", async () => {
    const user = userEvent.setup();
    render(
      <UiKitLabelsProvider labels={UI_KIT_LANGUAGE_PACKS.ms}>
        <Parts options={{ labels: { undo: "Batal", problem: { required: "Wajib" } } }} />
      </UiKitLabelsProvider>,
    );
    expect(screen.getByRole("button", { name: "Batal" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: UI_KIT_LANGUAGE_PACKS.ms.dataGrid.editing.redo })).toBeInTheDocument();
    await user.dblClick(cellOf("1", "name"));
    expect(screen.getByRole("textbox")).toHaveAccessibleName(expect.stringContaining(" bagi "));
  });
});

interface Ticket {
  readonly id: string;
  readonly stage: string;
  readonly tags: readonly string[] | null;
}

const STAGES = [
  { value: "open", label: "Open" },
  { value: "done", label: "Done" },
];

/** A select column and a list column, neither with a renderer of its own. */
const ticketColumns: readonly DataTableColumnDef<Ticket>[] = [
  { accessorKey: "stage", header: "Stage", meta: { editor: cellEditor("select", { options: STAGES }) } },
  { accessorKey: "tags", header: "Tags", meta: { editor: cellEditor("multiSelect", { options: STAGES }) } },
];

/** Tickets that follow each edit. */
function Tickets(): React.JSX.Element {
  const [tickets, setTickets] = React.useState<readonly Ticket[]>([
    { id: "1", stage: "open", tags: ["open", "done"] },
    { id: "2", stage: "done", tags: null },
  ]);
  const [features] = React.useState((): readonly DataTableFeature[] => [
    keyboardNavigation(),
    editing({
      onCellEdit: (edit: DataTableCellEdit) => setTickets((previous) => previous.filter((ticket) => ticket.id !== edit.rowId)),
    }),
  ]);
  return (
    <ServedDataTable
      rows={tickets}
      columns={ticketColumns}
      getRowId={(ticket) => ticket.id}
      aria-label="Tickets"
      features={features}
    />
  );
}

describe("cell editing with pickers and the page around it", () => {
  it("writes a value as text where the column has no renderer, and commits a pick from the list", async () => {
    const user = userEvent.setup();
    render(<Tickets />);
    expect(cellOf("1", "tags")).toHaveTextContent("open, done");
    expect(cellOf("2", "tags").textContent).toBe("");
    await act(async () => cellOf("1", "stage").focus());
    await user.keyboard("d");
    expect(screen.queryByRole("listbox")).not.toBeInTheDocument();
    await user.dblClick(cellOf("1", "stage"));
    await user.click(await screen.findByRole("option", { name: "Done" }));
    // This consumer archives a ticket once it is done: the saved write lets go of a row that is gone.
    expect(document.querySelector('tr[data-row-id="1"]')).toBeNull();
    expect(cellOf("2", "stage")).toHaveTextContent("done");
  });

  it("renders on the server with Ctrl's shortcuts, so the markup matches before the page knows its platform", () => {
    const html = renderToString(<Parts />);
    expect(html).toContain('aria-keyshortcuts="Control+Z"');
  });
});
