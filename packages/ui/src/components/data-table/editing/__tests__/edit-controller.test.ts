// The controller over one table's editing state: opening, drafting, committing and cancelling, each write sent,
// shown at once and settled, its row flashed for a moment, the history told, and everything said once.
import {
  gridApplied,
  gridConflict,
  gridEditCheckOf,
  gridRejected,
  gridTextDraft,
  gridCellShownValue,
  parseGridTextInput,
  type GridCellEditCommand,
  type GridCommandPort,
  type GridCommandResult,
  type GridEditDraft,
} from "@repo/ui-kit-logic";
import {
  cancelCellEditor,
  changeCellDraft,
  commitCellEditor,
  EDIT_FLASH_MS,
  openCellEditor,
  redoCellEdit,
  undoCellEdit,
  writeCell,
  type DataTableCellEdit,
  type DataTableEditingContext,
  type DataTableEditingVoice,
} from "@repo/ui/components/data-table/editing/edit-controller";
import { createGridTableStores } from "@repo/ui/components/data-table/rows/table-store";
import { DEFAULT_EDITING_LABELS } from "@repo/ui/internal/data-grid/features/editing/editing-labels";
import { initialGridEditingState } from "@repo/ui/internal/data-grid/features/editing/editing-state";
import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";

const CELL = { rowId: "1", columnId: "name" };
/** Text, refused when it is "bad". */
const CHECK = gridEditCheckOf(
  (draft: GridEditDraft) => parseGridTextInput(draft.kind === "text" ? draft.text : ""),
  (value) => (value === "bad" ? { code: "custom", message: "No" } : null),
);

/** A context over a fresh store, with numbered command ids and a voice that records what it says. */
function setup(options: {
  readonly port?: GridCommandPort<GridCellEditCommand>;
  readonly onCellEdit?: (edit: DataTableCellEdit) => void;
  readonly history?: boolean;
}): { readonly context: DataTableEditingContext; readonly voice: DataTableEditingVoice; readonly said: string[] } {
  let count = 0;
  const said: string[] = [];
  const context: DataTableEditingContext = {
    store: createGridTableStores(() => initialGridEditingState()).of({}),
    port: options.port ?? null,
    onCellEdit: options.onCellEdit ?? null,
    history: options.history ?? true,
    newCommandId: () => `c${String(++count)}`,
    labels: DEFAULT_EDITING_LABELS,
  };
  const voice: DataTableEditingVoice = {
    announce: (message) => void said.push(message),
    names: () => ({ column: "Name", row: "Chen" }),
  };
  return { context, voice, said };
}

/** A port that answers each command with the next of `answers`. */
function portOf(
  ...answers: (GridCommandResult | Error)[]
): GridCommandPort<GridCellEditCommand> & { readonly sent: GridCellEditCommand[] } {
  const sent: GridCellEditCommand[] = [];
  return {
    sent,
    execute: async (command) => {
      sent.push(command);
      const answer = answers.shift() ?? gridApplied(command.commandId);
      if (answer instanceof Error) throw answer;
      return answer;
    },
  };
}

/** Opens the editor on the cell with `text`. */
function open(context: DataTableEditingContext, voice: DataTableEditingVoice, text: string): void {
  openCellEditor(context, voice, { cell: CELL, initial: "Chen", draft: gridTextDraft(text), surface: "table", seeded: false });
}

beforeEach(() => {
  vi.useFakeTimers();
});
afterEach(() => {
  vi.useRealTimers();
});

describe("the editing controller", () => {
  it("opens, refuses a bad draft, checks it again as it changes, and commits a good one through onCellEdit", async () => {
    const edits: DataTableCellEdit[] = [];
    const { context, voice, said } = setup({ onCellEdit: (edit) => void edits.push(edit) });
    open(context, voice, "bad");
    expect(said).toEqual(["Editing Name of Chen. Enter saves, Escape cancels."]);
    expect(commitCellEditor(context, voice, CHECK)).toBe("invalid");
    changeCellDraft(context, gridTextDraft("bad!"), CHECK);
    expect(context.store.get().session.status).toBe("editing");
    changeCellDraft(context, gridTextDraft("Ada"), CHECK);
    expect(commitCellEditor(context, voice, CHECK)).toBe("closed");
    await vi.runAllTimersAsync();
    expect(edits).toEqual([{ rowId: "1", columnId: "name", value: "Ada", previous: "Chen", origin: "edit" }]);
    expect(said.at(-1)).toBe("Name of Chen saved");
    expect(context.store.get().history.past.map((step) => step.id)).toEqual(["c1"]);
  });

  it("closes without a write when nothing changed, and says a cancel only when an editor was open", () => {
    const { context, voice, said } = setup({});
    expect(commitCellEditor(context, voice, CHECK)).toBe("idle");
    open(context, voice, "Chen");
    expect(commitCellEditor(context, voice, CHECK)).toBe("closed");
    expect(context.store.get().writes.writes.size).toBe(0);
    cancelCellEditor(context, voice);
    expect(said).toHaveLength(1);
    open(context, voice, "x");
    cancelCellEditor(context, voice);
    expect(said.at(-1)).toBe("Edit cancelled");
  });

  it("shows a port's write at once, flashes the row saved for a moment, and tells onCellEdit after", async () => {
    const edits: DataTableCellEdit[] = [];
    const port = portOf(gridApplied("c1"));
    const { context, voice, said } = setup({ port, onCellEdit: (edit) => void edits.push(edit) });
    const written = writeCell(context, voice, { cell: CELL, previous: "Chen", value: "Ada", origin: "edit" });
    expect(gridCellShownValue(context.store.get().writes, CELL, "Chen")).toBe("Ada");
    await written;
    expect(edits).toHaveLength(1);
    expect(context.store.get().flashes.get("1")).toEqual({ tone: "saved", commandId: "c1" });
    expect(said).toEqual(["Name of Chen saved"]);
    vi.advanceTimersByTime(EDIT_FLASH_MS);
    expect(context.store.get().flashes.has("1")).toBe(false);
  });

  it("keeps a newer flash when an older one's time is up", async () => {
    const { context, voice } = setup({ port: portOf() });
    await writeCell(context, voice, { cell: CELL, previous: "Chen", value: "Ada", origin: "edit" });
    vi.advanceTimersByTime(EDIT_FLASH_MS / 2);
    await writeCell(context, voice, { cell: CELL, previous: "Ada", value: "Bo", origin: "edit" });
    vi.advanceTimersByTime(EDIT_FLASH_MS / 2);
    expect(context.store.get().flashes.get("1")?.commandId).toBe("c2");
  });

  it("rolls back a rejection, a conflict and a failed call, drops them from the history and says why", async () => {
    const port = portOf(
      gridRejected("c1", "taken", []),
      gridConflict(
        "c2",
        [{ rowId: "1", columnId: "name", message: "changed" }],
        [{ rowId: "1", columnId: "name", server: "Bea" }],
      ),
      new Error("offline"),
    );
    const { context, voice, said } = setup({ port });
    await writeCell(context, voice, { cell: CELL, previous: "Chen", value: "Ada", origin: "edit" });
    expect(gridCellShownValue(context.store.get().writes, CELL, "Chen")).toBe("Chen");
    expect(context.store.get().flashes.get("1")?.tone).toBe("error");
    await writeCell(context, voice, { cell: CELL, previous: "Chen", value: "Ada", origin: "edit" });
    expect(gridCellShownValue(context.store.get().writes, CELL, "Chen")).toBe("Bea");
    await writeCell(context, voice, { cell: CELL, previous: "Chen", value: "Ada", origin: "edit" });
    expect(context.store.get().history.past).toEqual([]);
    expect(said).toEqual([
      "Name of Chen not saved: taken",
      "Name of Chen not saved: someone else changed it. The latest value is shown.",
      "Name of Chen not saved: the change did not go through. Try again.",
    ]);
  });

  it("treats a throwing onCellEdit as a change that did not go through", async () => {
    const { context, voice, said } = setup({
      onCellEdit: () => {
        throw new Error("nope");
      },
    });
    await writeCell(context, voice, { cell: CELL, previous: "Chen", value: "Ada", origin: "edit" });
    expect(said).toEqual(["Name of Chen not saved: the change did not go through. Try again."]);
  });

  it("keeps no history when it is off, and says there is nothing to undo or redo", async () => {
    const { context, voice, said } = setup({ history: false });
    await writeCell(context, voice, { cell: CELL, previous: "Chen", value: "Ada", origin: "edit" });
    undoCellEdit(context, voice);
    redoCellEdit(context, voice);
    expect(said.slice(-2)).toEqual(["Nothing to undo", "Nothing to redo"]);
  });

  it("undoes and redoes as new commands, and puts a refused undo or redo back where it was", async () => {
    const port = portOf(gridApplied("c1"), gridRejected("c2", "locked", []), gridApplied("c3"), gridRejected("c4", "locked", []));
    const { context, voice, said } = setup({ port });
    await writeCell(context, voice, { cell: CELL, previous: "Chen", value: "Ada", origin: "edit" });
    undoCellEdit(context, voice);
    await vi.runAllTimersAsync();
    expect(port.sent.at(-1)).toMatchObject({ value: "Chen", previous: "Ada", origin: "undo" });
    expect(context.store.get().history.past).toHaveLength(1);
    undoCellEdit(context, voice);
    await vi.runAllTimersAsync();
    expect(said.at(-1)).toBe("Undone: Name of Chen");
    expect(context.store.get().history.future).toHaveLength(1);
    redoCellEdit(context, voice);
    await vi.runAllTimersAsync();
    expect(port.sent.at(-1)).toMatchObject({ value: "Ada", previous: "Chen", origin: "redo" });
    expect(context.store.get().history.future).toHaveLength(1);
    expect(context.store.get().moves.size).toBe(0);
  });

  it("says a redo once it applies", async () => {
    const { context, voice, said } = setup({ port: portOf() });
    await writeCell(context, voice, { cell: CELL, previous: "Chen", value: "Ada", origin: "edit" });
    undoCellEdit(context, voice);
    await vi.runAllTimersAsync();
    redoCellEdit(context, voice);
    await vi.runAllTimersAsync();
    expect(said.at(-1)).toBe("Redone: Name of Chen");
  });

  it("settles nothing for a write a newer one on the same cell replaced", async () => {
    let answer: (result: GridCommandResult) => void = () => undefined;
    const port: GridCommandPort<GridCellEditCommand> = {
      execute: (command) =>
        command.commandId === "c1"
          ? new Promise((resolve) => void (answer = resolve))
          : Promise.resolve(gridApplied(command.commandId)),
    };
    const { context, voice, said } = setup({ port });
    const first = writeCell(context, voice, { cell: CELL, previous: "Chen", value: "Ada", origin: "edit" });
    await writeCell(context, voice, { cell: CELL, previous: "Ada", value: "Bo", origin: "edit" });
    answer(gridApplied("c1"));
    await first;
    expect(said).toEqual(["Name of Chen saved"]);
  });
});
