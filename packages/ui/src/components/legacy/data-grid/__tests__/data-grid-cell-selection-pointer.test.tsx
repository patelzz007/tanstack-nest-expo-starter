import { DataGrid, dataGridFeatures } from "@repo/ui/components/legacy/data-grid/data-grid";
import {
  DataGridCellSelection,
  type DataGridCellSelectionApi,
  type DataGridFocusCellOptions,
} from "@repo/ui/components/legacy/data-grid/data-grid-cell-selection";
import { useTable } from "@tanstack/react-table";
import { act, fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { createRef, type RefObject } from "react";
import { flushSync } from "react-dom";
import { createRoot } from "react-dom/client";

import {
  boundsText,
  COLUMNS,
  focusCell,
  focusedId,
  PEOPLE,
  query,
  renderSheet,
  selectRange,
  settle,
  type Columns,
  type Sheet,
  type SheetOptions,
} from "./data-grid-cell-selection.fixtures";

const start = (options: SheetOptions = {}, rowId = "1", columnId = "name"): Sheet => {
  const sheet = renderSheet(options);
  focusCell(sheet, rowId, columnId);
  return sheet;
};

const editor = (): HTMLElement => screen.getByRole("textbox");
const noEditor = (): void => expect(screen.queryByRole("textbox")).not.toBeInTheDocument();

const openEditor = (options: SheetOptions = {}, rowId = "1", columnId = "name"): Sheet => {
  const sheet = start(options, rowId, columnId);
  fireEvent.keyDown(sheet.grid(), { key: "F2" });
  return sheet;
};

const type = (value: string): void => {
  fireEvent.input(editor(), { target: { value } });
};

describe("built-in editor", () => {
  it("commits parsed values on Enter and keeps the cell focused", async () => {
    const onCellsChange = vi.fn();
    const sheet = openEditor({ onCellsChange }, "1", "age");
    expect(editor()).toHaveAccessibleName("Years");
    expect(editor()).toHaveValue("41y");
    expect(sheet.viewport()).toHaveAttribute("data-cell-editing");

    type("43");
    fireEvent.keyDown(editor(), { key: "Enter" });
    await settle();

    expect(onCellsChange).toHaveBeenCalledExactlyOnceWith({
      source: "edit",
      changes: [{ rowId: "1", columnId: "age", row: PEOPLE.at(0), previousValue: 41, value: 43 }],
      rejected: [],
    });
    noEditor();
    expect(sheet.viewport()).not.toHaveAttribute("data-cell-editing");
    expect(sheet.grid()).toHaveFocus();
    expect(focusedId(sheet)).toBe("1:age");
    expect(sheet.grid()).toHaveAttribute("aria-activedescendant", sheet.cell("1", "age").id);
  });

  it("reports a value the column cannot parse", () => {
    const onCellsChange = vi.fn();
    openEditor({ onCellsChange }, "1", "age");

    type("old");
    fireEvent.keyDown(editor(), { key: "Enter" });

    expect(onCellsChange).toHaveBeenCalledExactlyOnceWith({
      source: "edit",
      changes: [],
      rejected: [{ rowId: "1", columnId: "age", raw: "old", reason: "invalid" }],
    });
  });

  it("advances on Tab, and on Enter when asked to", () => {
    const sheet = openEditor({ tableLayout: { cellEditEnterAdvance: true } }, "2", "name");

    fireEvent.keyDown(editor(), { key: "Tab" });
    expect(focusedId(sheet)).toBe("2:team");
    fireEvent.keyDown(sheet.grid(), { key: "F2" });
    fireEvent.keyDown(editor(), { key: "Tab", shiftKey: true });
    expect(focusedId(sheet)).toBe("2:name");
    fireEvent.keyDown(sheet.grid(), { key: "F2" });
    fireEvent.keyDown(editor(), { key: "Enter" });
    expect(focusedId(sheet)).toBe("3:name");
    fireEvent.keyDown(sheet.grid(), { key: "F2" });
    fireEvent.keyDown(editor(), { key: "Enter", shiftKey: true });
    expect(focusedId(sheet)).toBe("2:name");
  });

  it("stays put when an advance would leave the grid", () => {
    const sheet = openEditor();

    fireEvent.keyDown(editor(), { key: "Tab", shiftKey: true });

    expect(focusedId(sheet)).toBe("1:name");
  });

  it("uses the library move when the next cell cannot be resolved", () => {
    const sheet = openEditor();
    act(() => sheet.table().resetCellSelection(true));
    const move = vi.spyOn(sheet.table(), "moveCellSelection");

    fireEvent.keyDown(editor(), { key: "Tab" });

    expect(move).toHaveBeenCalledWith("right");
  });

  it("keeps newlines in a textarea and cancels on Escape", () => {
    const onCellsChange = vi.fn();
    openEditor({ onCellsChange }, "1", "team");
    expect(editor().tagName).toBe("TEXTAREA");

    expect(fireEvent.keyDown(editor(), { key: "Enter", shiftKey: true })).toBe(true);
    expect(fireEvent.keyDown(editor(), { key: "Enter", altKey: true })).toBe(true);
    expect(fireEvent.keyDown(editor(), { key: "a" })).toBe(true);
    type("changed");
    fireEvent.keyDown(editor(), { key: "Escape" });

    noEditor();
    expect(onCellsChange).not.toHaveBeenCalled();
  });

  it("saves on blur without stealing focus back, once", () => {
    const onCellsChange = vi.fn();
    const sheet = openEditor({ onCellsChange }, "1", "team");
    const field = editor();

    type("qa");
    act(() => {
      fireEvent.keyDown(field, { key: "Enter" });
      fireEvent.blur(field);
    });
    expect(onCellsChange).toHaveBeenCalledOnce();

    fireEvent.keyDown(sheet.grid(), { key: "F2" });
    type("ux");
    act(() => editor().blur());
    expect(onCellsChange).toHaveBeenCalledTimes(2);
    expect(sheet.grid()).not.toHaveFocus();
  });

  it("closes on blur when nobody takes the changes", () => {
    openEditor({}, "1", "name");
    type("nobody listens");
    fireEvent.blur(editor());
    noEditor();
  });

  it("saves an input on blur", () => {
    const onCellsChange = vi.fn();
    openEditor({ onCellsChange }, "1", "name");
    fireEvent.blur(editor());
    expect(onCellsChange).not.toHaveBeenCalled();
  });

  it("writes nothing when the row went away before the commit", () => {
    const onCellsChange = vi.fn();
    const sheet = openEditor({ onCellsChange });
    vi.spyOn(sheet.table(), "getRowsInDisplayOrder").mockReturnValue([]);

    type("zz");
    fireEvent.blur(editor());

    expect(onCellsChange).not.toHaveBeenCalled();
  });

  it("writes nothing when the column went away before the commit", () => {
    const onCellsChange = vi.fn();
    const sheet = openEditor({ onCellsChange });
    vi.spyOn(sheet.table(), "getColumn").mockReturnValue(undefined);

    type("zz");
    fireEvent.blur(editor());

    expect(onCellsChange).not.toHaveBeenCalled();
  });

  it("seeds the typed character, labels by header or id", () => {
    const columns: Columns = [
      { accessorKey: "name", header: "Full name", meta: { cellEdit: { control: "text" } } },
      { accessorKey: "age", header: () => "A", meta: { cellEdit: { control: "text" } } },
    ];
    const sheet = start({ columns }, "3", "name");

    fireEvent.keyDown(sheet.grid(), { key: "z" });
    expect(editor()).toHaveValue("z");
    expect(editor()).toHaveAccessibleName("Full name");
    fireEvent.keyDown(editor(), { key: "Escape" });

    focusCell(sheet, "3", "age");
    fireEvent.keyDown(sheet.grid(), { key: "F2" });
    expect(editor()).toHaveValue("");
    expect(editor()).toHaveAccessibleName("age");
  });

  it("matches the cell text metrics", () => {
    const sheet = start();
    const cell = sheet.cell("1", "name");
    Object.assign(cell.style, {
      lineHeight: "18px",
      textAlign: "right",
      paddingTop: "4px",
      font: "italic bold 12px serif",
    });
    vi.spyOn(cell, "getBoundingClientRect").mockReturnValue(new DOMRect(10, 20, 100, 40));

    fireEvent.keyDown(sheet.grid(), { key: "F2" });

    expect(editor().style).toMatchObject({
      left: "10px",
      top: "20px",
      width: "100px",
      minHeight: "40px",
      textAlign: "right",
      paddingTop: "11px",
    });
  });

  it("falls back to defaults when the metrics are unreadable", () => {
    const sheet = start();
    const real = window.getComputedStyle.bind(window);
    vi.spyOn(window, "getComputedStyle").mockImplementation((element) => {
      const style = real(element);
      if (element !== sheet.cell("1", "name")) return style;
      const bare = document.createElement("div").style;
      bare.textAlign = "inherit";
      return bare;
    });

    fireEvent.keyDown(sheet.grid(), { key: "F2" });

    expect(editor().style.paddingTop).toBe("0px");
    expect(editor().style.textAlign).toBe("");
    vi.restoreAllMocks();
  });

  it("follows its cell while rows change, and closes when the row is gone", async () => {
    const sheet = openEditor();
    type("draft");

    sheet.rerender({ data: [...PEOPLE].toReversed() });
    await settle();
    expect(editor()).toHaveValue("draft");

    sheet.rerender({ data: PEOPLE.slice(1) });
    await settle();
    noEditor();
  });

  it("keeps the text while a virtual grid scrolls the cell away", async () => {
    const sheet = openEditor();
    type("draft");

    act(() => sheet.cell("1", "name").closest("tr")?.remove());
    await settle();

    expect(editor()).toHaveValue("draft");
  });

  it("closes when the edited column is hidden", async () => {
    const sheet = openEditor();

    act(() => sheet.table().getColumn("name")?.toggleVisibility(false));
    await settle();

    noEditor();
  });

  it("cancels at once when there is no cell to edit", () => {
    const sheet = start();
    const cell = sheet.cell("1", "name");
    cell.id = "elsewhere";

    fireEvent.keyDown(sheet.grid(), { key: "F2" });

    noEditor();
  });

  it("opens without observing when there is no table body", () => {
    const sheet = start();
    const real = sheet.viewport().querySelector.bind(sheet.viewport());
    vi.spyOn(sheet.viewport(), "querySelector").mockImplementation((selector: string) =>
      selector === "tbody" ? null : real(selector),
    );

    fireEvent.keyDown(sheet.grid(), { key: "F2" });

    expect(editor()).toBeInTheDocument();
  });

  it("hands focus to the viewport when it holds no table", () => {
    const sheet = openEditor();
    const real = sheet.viewport().querySelector.bind(sheet.viewport());
    vi.spyOn(sheet.viewport(), "querySelector").mockImplementation((selector: string) =>
      selector.startsWith("table") ? null : real(selector),
    );
    const focus = vi.spyOn(sheet.viewport(), "focus");

    fireEvent.keyDown(editor(), { key: "Escape" });

    expect(focus).toHaveBeenCalledWith({ preventScroll: true });
  });

  it("closes without refocusing once the controller is gone", () => {
    const sheet = openEditor();
    sheet.rerender({ tableLayout: { cellSelection: false } });
    noEditor();
  });
});

const api = (): RefObject<DataGridCellSelectionApi | null> => createRef<DataGridCellSelectionApi>();

const focusWith = (
  ref: RefObject<DataGridCellSelectionApi | null>,
  rowId: string,
  columnId: string,
  options?: DataGridFocusCellOptions,
): void => {
  act(() => ref.current?.focusCell(rowId, columnId, options));
};

describe("imperative api", () => {
  it("focuses, scrolls and clears", async () => {
    const ref = api();
    const sheet = renderSheet({ controller: { apiRef: ref } });

    focusWith(ref, "2", "team");
    expect(focusedId(sheet)).toBe("2:team");
    expect(sheet.grid()).toHaveFocus();
    expect(sheet.grid()).toHaveAttribute("aria-activedescendant", sheet.cell("2", "team").id);

    const scrolled = vi.spyOn(sheet.cell("4", "note"), "scrollIntoView");
    act(() => ref.current?.scrollToCell("4", "note"));
    act(() => ref.current?.scrollToCell("9", "note"));
    expect(scrolled).toHaveBeenCalledOnce();

    act(() => ref.current?.clearSelection());
    await settle();
    expect(boundsText(sheet)).toBe("");
    expect(sheet.grid()).not.toHaveAttribute("aria-activedescendant");

    sheet.unmount();
    expect(ref.current).toBeNull();
  });

  it("focuses a cell that has no id", () => {
    const ref = api();
    const sheet = renderSheet({ controller: { apiRef: ref } });
    sheet.cell("2", "team").removeAttribute("id");

    focusWith(ref, "2", "team");

    expect(focusedId(sheet)).toBe("2:team");
    expect(sheet.grid()).not.toHaveAttribute("aria-activedescendant");
  });

  it("opens the editor when asked", async () => {
    const ref = api();
    renderSheet({ controller: { apiRef: ref } });

    focusWith(ref, "1", "name", { edit: true });
    await settle(100);

    expect(editor()).toHaveValue("Cara");
  });

  it("waits for a row that is still mounting", async () => {
    const ref = api();
    const sheet = renderSheet({ controller: { apiRef: ref }, data: PEOPLE.slice(0, 1) });

    focusWith(ref, "2", "name");
    sheet.rerender({ controller: { apiRef: ref } });
    await settle(120);

    expect(focusedId(sheet)).toBe("2:name");
  });

  it("gives up on a row that never appears and stops after unmount", async () => {
    const ref = api();
    const sheet = renderSheet({ controller: { apiRef: ref } });
    vi.useFakeTimers();

    focusWith(ref, "9", "name");
    act(() => vi.advanceTimersByTime(1000));
    expect(vi.getTimerCount()).toBe(0);

    const focus = ref.current?.focusCell;
    sheet.unmount();
    act(() => focus?.("1", "name"));
    expect(vi.getTimerCount()).toBe(0);
    vi.useRealTimers();
  });

  it("retries the edit until the focus is painted, then gives up", () => {
    const ref = api();
    const sheet = renderSheet({ controller: { apiRef: ref } });
    const cell = sheet.cell("1", "name");
    vi.spyOn(cell, "hasAttribute").mockReturnValue(false);
    vi.useFakeTimers();

    focusWith(ref, "1", "name", { edit: true });
    act(() => vi.advanceTimersByTime(1000));

    noEditor();
    vi.useRealTimers();
  });

  it("drops an edit request for a cell that unmounted", () => {
    const ref = api();
    const sheet = renderSheet({ controller: { apiRef: ref } });
    const cell = sheet.cell("1", "name");
    vi.spyOn(cell, "isConnected", "get").mockReturnValue(false);

    focusWith(ref, "1", "name", { edit: true });

    noEditor();
  });
});

describe("controller wiring", () => {
  const Loose = ({ viewport }: { viewport: boolean }) => {
    const table = useTable({
      features: dataGridFeatures,
      columns: COLUMNS,
      data: PEOPLE,
    });
    return (
      <DataGrid table={table} recordCount={PEOPLE.length} tableLayout={{ cellSelection: true }}>
        {viewport && <div data-slot="data-grid-table-viewport" />}
        <DataGridCellSelection />
      </DataGrid>
    );
  };

  it("binds to a viewport that holds no table", () => {
    render(<Loose viewport />);

    const viewport = document.querySelector('[data-slot="data-grid-table-viewport"]');

    expect(viewport).toHaveAttribute("tabindex", "0");
  });

  it("stays idle without a viewport", () => {
    render(<Loose viewport={false} />);

    expect(document.querySelector("[tabindex]")).toBeNull();
  });

  it("stays idle when mounted outside any element", () => {
    const fragment = document.createDocumentFragment();
    const root = createRoot(fragment);

    act(() => root.render(<Loose viewport={false} />));

    expect(fragment.querySelector('[data-slot="data-grid-cell-selection"]')).not.toBeNull();
    act(() => root.unmount());
  });

  it("does nothing while cell selection is off", () => {
    const ref = api();
    renderSheet({ tableLayout: { cellSelection: false }, controller: { apiRef: ref } });

    expect(ref.current).toBeNull();
  });

  it("binds no keys or clipboard when told not to, and restores the tab stop", () => {
    const sheet = renderSheet({ controller: { keyboard: false, clipboard: false } });
    expect(sheet.grid()).not.toHaveAttribute("tabindex");
    sheet.unmount();

    const bound = renderSheet();
    expect(bound.grid()).toHaveAttribute("tabindex", "0");
    const grid = bound.grid();
    bound.rerender({ tableLayout: { cellSelection: false } });
    expect(grid).not.toHaveAttribute("tabindex");
  });

  it("puts back a tab stop the table already had", () => {
    const sheet = renderSheet({ tableLayout: { cellSelection: false } });
    sheet.grid().setAttribute("tabindex", "-1");

    sheet.rerender({});
    expect(sheet.grid()).toHaveAttribute("tabindex", "0");
    sheet.rerender({ tableLayout: { cellSelection: false } });
    expect(sheet.grid()).toHaveAttribute("tabindex", "-1");
  });

  it("reports selection snapshots", () => {
    const onCellSelectionChange = vi.fn();
    const sheet = renderSheet({ onCellSelectionChange });

    selectRange(sheet, ["1", "name"], ["2", "team"]);
    const bound = { minRowIndex: 0, maxRowIndex: 1, minColumnIndex: 0, maxColumnIndex: 1 };
    expect(onCellSelectionChange).toHaveBeenLastCalledWith({
      focused: { rowId: "1", columnId: "name" },
      bounds: [bound],
      activeBound: bound,
      visibleCellCount: 4,
    });

    act(() => sheet.table().resetCellSelection(true));
    expect(onCellSelectionChange).toHaveBeenLastCalledWith({
      focused: null,
      bounds: [],
      activeBound: null,
      visibleCellCount: 0,
    });
  });
});

describe("clipboard events", () => {
  const data = (text = "") => {
    const store = new Map<string, string>([["text/plain", text]]);
    return {
      setData: (format: string, value: string): void => void store.set(format, value),
      getData: (format: string): string => store.get(format) ?? "",
    };
  };

  it("copies both flavors", () => {
    const onCellsCopy = vi.fn();
    const sheet = renderSheet({ onCellsCopy });
    selectRange(sheet, ["1", "name"], ["1", "team"]);
    const clipboardData = data();

    expect(fireEvent.copy(sheet.grid(), { clipboardData })).toBe(false);

    expect(clipboardData.getData("text/plain")).toBe("Cara\tops");
    expect(clipboardData.getData("text/html")).toBe("<table><tbody><tr><td>Cara</td><td>ops</td></tr></tbody></table>");
    expect(onCellsCopy).toHaveBeenCalledWith({
      text: "Cara\tops",
      grid: [["Cara", "ops"]],
      cut: false,
    });
  });

  it("cuts the region when changes are accepted", () => {
    const onCellsChange = vi.fn();
    const sheet = start({ onCellsChange });

    fireEvent.cut(sheet.grid(), { clipboardData: data() });
    expect(onCellsChange).toHaveBeenCalledWith(expect.objectContaining({ source: "cut" }));

    focusCell(sheet, "1", "note");
    fireEvent.cut(sheet.grid(), { clipboardData: data() });
    expect(onCellsChange).toHaveBeenCalledOnce();
  });

  it("copies without clearing when cut has no handler or there is nothing to copy", () => {
    const sheet = renderSheet();
    expect(fireEvent.cut(sheet.grid(), { clipboardData: data() })).toBe(true);
    expect(fireEvent.copy(sheet.grid(), { clipboardData: data() })).toBe(true);
    focusCell(sheet, "1", "name");
    expect(fireEvent.copy(sheet.grid())).toBe(true);
    expect(fireEvent.cut(sheet.grid(), { clipboardData: data() })).toBe(false);
  });

  it("leaves editable targets their own clipboard", () => {
    const onCellsChange = vi.fn();
    const sheet = start({ onCellsChange });
    const field = document.createElement("input");
    sheet.viewport().appendChild(field);
    const clipboardData = data("x");

    expect(fireEvent.copy(field, { clipboardData })).toBe(true);
    expect(fireEvent.cut(field, { clipboardData })).toBe(true);
    expect(fireEvent.paste(field, { clipboardData })).toBe(true);
    expect(onCellsChange).not.toHaveBeenCalled();
  });

  it("pastes and selects what was written", () => {
    const onCellsChange = vi.fn();
    const sheet = start({ onCellsChange });

    fireEvent.paste(sheet.grid(), { clipboardData: data("x\ty\nz\tw") });

    expect(onCellsChange).toHaveBeenCalledWith(expect.objectContaining({ source: "paste" }));
    expect(boundsText(sheet)).toBe("0-1/0-1");
  });

  it("keeps only the focused cell after a paste in single mode", () => {
    const sheet = start({
      onCellsChange: vi.fn(),
      tableLayout: { cellSelectionMode: "single" },
    });

    fireEvent.paste(sheet.grid(), { clipboardData: data("x\ty") });

    expect(boundsText(sheet)).toBe("0-0/0-0");
  });

  it("survives the pasted rows vanishing before they can be selected", () => {
    const sheet: Sheet = renderSheet({
      onCellsChange: () => flushSync(() => sheet.rerender({ data: [] })),
    });
    focusCell(sheet, "1", "name");

    fireEvent.paste(sheet.grid(), { clipboardData: data("x\ty") });

    expect(boundsText(sheet)).toBe("");
  });

  it("ignores a paste it cannot apply", () => {
    const onCellsChange = vi.fn();
    const sheet = renderSheet({ onCellsChange });

    expect(fireEvent.paste(sheet.grid(), { clipboardData: data("") })).toBe(true);
    expect(fireEvent.paste(sheet.grid())).toBe(true);
    expect(fireEvent.paste(sheet.grid(), { clipboardData: data("x") })).toBe(false);
    expect(onCellsChange).not.toHaveBeenCalled();
    sheet.unmount();

    const readOnly = renderSheet();
    expect(fireEvent.paste(readOnly.grid(), { clipboardData: data("x") })).toBe(true);
  });
});

describe("copy and cut chords", () => {
  class Item {
    public constructor(public readonly items: Record<string, Blob>) {}
  }
  const write = vi.fn<() => Promise<void>>();
  const writeText = vi.fn<() => Promise<void>>();
  const clipboard = (value: object = {}): void => {
    vi.stubGlobal("navigator", { clipboard: { write, writeText, ...value } });
  };

  beforeEach(() => {
    write.mockReset().mockResolvedValue();
    writeText.mockReset().mockResolvedValue();
    document.execCommand = () => true;
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  const chord = async (sheet: Sheet, key: string, code?: string): Promise<void> => {
    fireEvent.keyDown(sheet.grid(), { key, code, metaKey: true });
    await settle();
  };

  it("writes rich and plain flavors through ClipboardItem", async () => {
    vi.stubGlobal("ClipboardItem", Item);
    clipboard();
    const onCellsCopy = vi.fn();
    const sheet = start({ onCellsCopy });

    await chord(sheet, "c");

    expect(write).toHaveBeenCalledOnce();
    expect(onCellsCopy).toHaveBeenCalledWith({ text: "Cara", grid: [["Cara"]], cut: false });
  });

  it("uses writeText without ClipboardItem, then clears on cut", async () => {
    vi.stubGlobal("ClipboardItem", undefined);
    clipboard();
    const onCellsChange = vi.fn();
    const sheet = start({ onCellsChange });

    await chord(sheet, "ч", "KeyX");

    expect(writeText).toHaveBeenCalledWith("Cara");
    expect(onCellsChange).toHaveBeenCalledWith(expect.objectContaining({ source: "cut" }));
  });

  it("cuts without a handler, and reports nothing to clear on read-only cells", async () => {
    vi.stubGlobal("ClipboardItem", undefined);
    clipboard();
    const onCellsCopy = vi.fn();
    const sheet = start({ onCellsCopy });
    await chord(sheet, "X");
    expect(onCellsCopy).toHaveBeenCalledWith(expect.objectContaining({ cut: true }));
    sheet.unmount();

    const onCellsChange = vi.fn();
    const readOnly = start({ onCellsChange }, "1", "note");
    await chord(readOnly, "x");
    expect(onCellsChange).not.toHaveBeenCalled();
  });

  it("falls back to a scratch textarea when the async API fails", async () => {
    vi.stubGlobal("ClipboardItem", Item);
    write.mockRejectedValue(new Error("denied"));
    clipboard();
    const copied = vi.fn(() => true);
    document.execCommand = copied;
    const onCellsCopy = vi.fn();
    const sheet = start({ onCellsCopy });

    await chord(sheet, "C", "KeyC");

    expect(copied).toHaveBeenCalledWith("copy");
    expect(onCellsCopy).toHaveBeenCalledOnce();
    expect(sheet.grid()).toHaveFocus();
    expect(document.querySelector("body > textarea")).toBeNull();
  });

  it("reports nothing when every route fails or nothing is selected", async () => {
    clipboard({ write: undefined, writeText: undefined });
    const onCellsCopy = vi.fn();
    const sheet = renderSheet({ onCellsCopy });
    await chord(sheet, "c");
    focusCell(sheet, "1", "name");
    document.execCommand = () => false;
    await chord(sheet, "c");
    document.execCommand = () => {
      throw new Error("blocked");
    };
    await chord(sheet, "c");

    expect(onCellsCopy).not.toHaveBeenCalled();
  });

  it("leaves the chords native when clipboard handling is off", () => {
    const sheet = start({ controller: { clipboard: false } });

    expect(fireEvent.keyDown(sheet.grid(), { key: "c", ctrlKey: true })).toBe(true);
  });
});

describe("selection in a single-cell grid with the mouse", () => {
  it("opens the editor on double-click and on click in click mode", async () => {
    const sheet = renderSheet();
    await userEvent.dblClick(sheet.cell("1", "name"));
    expect(editor()).toHaveValue("Cara");
    fireEvent.keyDown(editor(), { key: "Escape" });
    sheet.unmount();

    const click = renderSheet({ tableLayout: { cellEditMode: "click" } });
    await userEvent.click(click.cell("2", "name"));
    expect(editor()).toHaveValue("Abe");
  });

  it("ignores clicks that are not a plain press on the focused cell", () => {
    const sheet = start({
      tableLayout: { cellEditMode: "click" },
      columns: [...COLUMNS, { id: "go", cell: () => <button type="button">go</button> }],
    });

    fireEvent.click(sheet.cell("1", "name"), { shiftKey: true });
    fireEvent.click(sheet.cell("1", "name"), { ctrlKey: true });
    fireEvent.click(sheet.cell("1", "name"), { metaKey: true });
    fireEvent.click(sheet.cell("2", "name"));
    fireEvent.click(sheet.grid());
    fireEvent.click(query(sheet.cell("1", "go"), "button", HTMLButtonElement));
    fireEvent.dblClick(query(sheet.cell("1", "go"), "button", HTMLButtonElement));
    fireEvent.dblClick(sheet.cell("2", "name"));
    fireEvent.dblClick(sheet.grid());

    noEditor();
  });

  it("accepts events from a bare text node", () => {
    const sheet = start();
    const text = sheet.cell("1", "name").firstChild;
    if (!text) throw new Error("no text");

    fireEvent.mouseDown(text);
    fireEvent.click(text);
    fireEvent.dblClick(text);
    fireEvent.pointerDown(text);

    noEditor();
  });
});
