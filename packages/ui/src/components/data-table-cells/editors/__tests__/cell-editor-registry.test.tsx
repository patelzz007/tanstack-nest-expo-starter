// Each editor is one of the kit's controls, focused as it opens: a text box with the caret after the text, the grid's
// choice and the calendar with their lists open (a pick commits, closing without one cancels), chips for several
// choices (closing commits), a switch or a box in place, and a column's own editor.
import { gridTextDraft, gridValueDraft, type GridEditDraft, type GridEditMove } from "@repo/ui-kit-logic";
import { cellEditor, draftValueOf, type CellEditorSpec } from "@repo/ui/components/data-table-cells/data-table-cells";
import {
  DataTableCellEditor,
  DataTableInlineCellEditor,
} from "@repo/ui/components/data-table-cells/editors/cell-editor-registry";
import type { DataTableCellEditorProps } from "@repo/ui/components/data-table-cells/editors/cell-editor-types";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, type Mock, vi } from "vite-plus/test";

const OPTIONS = [
  { value: "a", label: "Alpha" },
  { value: "b", label: "Beta" },
];

/** Props for an editor, with spies for what it reports. */
function propsOf(
  draft: GridEditDraft,
  overrides: Partial<Omit<DataTableCellEditorProps, "onDraft" | "onCommit" | "onCancel">> = {},
): DataTableCellEditorProps & {
  readonly onDraft: Mock<(draft: GridEditDraft) => void>;
  readonly onCommit: Mock<(move: GridEditMove | null, draft?: GridEditDraft) => void>;
  readonly onCancel: Mock<() => void>;
} {
  return {
    draft,
    onDraft: vi.fn<(draft: GridEditDraft) => void>(),
    onCommit: vi.fn<(move: GridEditMove | null, draft?: GridEditDraft) => void>(),
    onCancel: vi.fn<() => void>(),
    onKeyDown: vi.fn(),
    label: "Name of Chen",
    invalid: false,
    describedBy: undefined,
    density: "default",
    surface: "table",
    align: "start",
    seeded: false,
    emptyLabel: "None",
    row: { id: "1", value: () => null },
    ...overrides,
  };
}

/** Renders the editor of `spec` with `props`. */
function renderEditor(spec: CellEditorSpec, props: DataTableCellEditorProps): ReturnType<typeof render> {
  return render(<DataTableCellEditor spec={spec} {...props} />);
}

describe("cell editors", () => {
  it("type text in a focused box with the caret after it, reporting each change and its keys", async () => {
    const user = userEvent.setup();
    const props = propsOf(gridTextDraft("Chen"), { invalid: true, describedBy: "why" });
    renderEditor(cellEditor("text", { maxLength: 20 }), props);
    const box = screen.getByRole<HTMLInputElement>("textbox", { name: "Name of Chen" });
    expect(box).toHaveFocus();
    expect(box.selectionStart).toBe(4);
    expect(box).toHaveAttribute("maxlength", "20");
    expect(box).toHaveAttribute("aria-invalid", "true");
    expect(box).toHaveAttribute("aria-describedby", "why");
    await user.keyboard("g");
    expect(props.onDraft).toHaveBeenCalledWith(gridTextDraft("Cheng"));
    expect(props.onKeyDown).toHaveBeenCalled();
  });

  it("type numbers, money and percentages with a decimal keyboard, a percentage with its sign", () => {
    const { unmount } = renderEditor(cellEditor("number", {}), propsOf(gridValueDraft(3), { align: "end" }));
    expect(screen.getByRole("textbox")).toHaveAttribute("inputmode", "decimal");
    expect(screen.getByRole("textbox")).toHaveValue("");
    unmount();
    const money = renderEditor(cellEditor("money", { currency: "MYR" }), propsOf(gridTextDraft("1,50")));
    expect(screen.getByRole("textbox")).toHaveValue("1,50");
    money.unmount();
    renderEditor(cellEditor("percent", {}), propsOf(gridTextDraft("12"), { align: "center" }));
    expect(screen.getByText("%")).toHaveAttribute("aria-hidden", "true");
  });

  it("pick one option from the grid's choice, open at once, with None when the column allows it", async () => {
    const user = userEvent.setup();
    const props = propsOf(gridValueDraft("a"));
    const { unmount } = renderEditor(cellEditor("select", { options: OPTIONS, clearable: true }), props);
    expect(screen.getByRole("combobox", { name: "Name of Chen" })).toHaveFocus();
    await user.click(await screen.findByRole("option", { name: "None" }));
    expect(props.onCommit).toHaveBeenCalledWith(null, gridValueDraft(null));
    expect(props.onCancel).not.toHaveBeenCalled();
    unmount();
    const none = propsOf(gridValueDraft(null));
    const cleared = renderEditor(cellEditor("select", { options: OPTIONS, clearable: true }), none);
    expect(screen.getByRole("combobox", { name: "Name of Chen" })).toHaveTextContent("None");
    cleared.unmount();
    const other = propsOf(gridValueDraft(null));
    renderEditor(cellEditor("select", { options: OPTIONS }), other);
    await user.click(await screen.findByRole("option", { name: "Beta" }));
    expect(other.onCommit).toHaveBeenCalledWith(null, gridValueDraft("b"));
  });

  it("cancel a choice whose list closes without a pick", async () => {
    const user = userEvent.setup();
    const props = propsOf(gridTextDraft("odd"), { invalid: true, describedBy: "why" });
    renderEditor(cellEditor("select", { options: OPTIONS }), props);
    expect(await screen.findByRole("listbox")).toBeInTheDocument();
    await user.keyboard("{Escape}");
    await waitFor((): void => expect(props.onCancel).toHaveBeenCalled());
  });

  it("pick several options as chips, filtered as typed, committing when the list closes and not on Escape", async () => {
    const user = userEvent.setup();
    const props = propsOf(gridValueDraft(["a", "gone"]), { invalid: true });
    const { unmount } = renderEditor(cellEditor("multiSelect", { options: OPTIONS }), props);
    expect(await screen.findByRole("listbox")).toBeInTheDocument();
    expect(screen.getByText("gone")).toBeInTheDocument();
    await user.click(screen.getByRole("option", { name: "Beta" }));
    expect(props.onDraft).toHaveBeenCalledWith(gridValueDraft(["a", "gone", "b"]));
    await user.keyboard("Alp");
    expect(screen.queryByRole("option", { name: "Beta" })).toBeNull();
    expect(props.onKeyDown).not.toHaveBeenCalled();
    await user.keyboard("{Escape}");
    await waitFor((): void => expect(props.onCancel).toHaveBeenCalled());
    expect(props.onCommit).not.toHaveBeenCalled();
    unmount();
    const tabbed = propsOf(gridValueDraft([]));
    renderEditor(cellEditor("multiSelect", { options: OPTIONS }), tabbed);
    expect(await screen.findByRole("listbox")).toBeInTheDocument();
    await user.keyboard("{Tab}");
    expect(tabbed.onKeyDown).toHaveBeenCalled();
    await user.click(document.body);
    await waitFor((): void => expect(tabbed.onCommit).toHaveBeenCalledWith(null));
    // A refused pick keeps the editor: its list opens again for another go, which commits nothing yet.
    await user.click(screen.getByRole("combobox", { name: "Name of Chen" }));
    expect(await screen.findByRole("listbox")).toBeInTheDocument();
    expect(tabbed.onCommit).toHaveBeenCalledTimes(1);
  });

  it("read chips from a text draft as none", () => {
    renderEditor(cellEditor("multiSelect", { options: OPTIONS }), propsOf(gridTextDraft("a")));
    expect(screen.queryByText("Alpha", { selector: "[data-slot=combobox-chip] *" })).toBeNull();
  });

  it("pick a day on the calendar, open at once, and cancel when it closes without one", async () => {
    const user = userEvent.setup();
    const props = propsOf(gridValueDraft("2026-04-15"));
    const { unmount } = renderEditor(cellEditor("date", { fromDate: "2026-04-01", toDate: "2026-04-30" }), props);
    expect(await screen.findByRole("dialog")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: /April 20th, 2026/u }));
    expect(props.onCommit).toHaveBeenCalledWith(null, gridValueDraft("2026-04-20"));
    expect(props.onCancel).not.toHaveBeenCalled();
    unmount();
    const closed = propsOf(gridTextDraft("soon"));
    renderEditor(cellEditor("date", {}), closed);
    expect(await screen.findByRole("dialog")).toBeInTheDocument();
    await user.keyboard("{Escape}");
    await waitFor((): void => expect(closed.onCancel).toHaveBeenCalled());
  });

  it("draw nothing for a switch, which sits in the cell, and a column's own editor as it says", () => {
    const { container, unmount } = renderEditor(cellEditor("boolean", {}), propsOf(gridValueDraft(true)));
    expect(container).toBeEmptyDOMElement();
    unmount();
    renderEditor(
      cellEditor("custom", { render: (props) => <output aria-label={props.label}>{String(draftValueOf(props.draft))}</output> }),
      propsOf(gridValueDraft(7)),
    );
    expect(screen.getByRole("status", { name: "Name of Chen" })).toHaveTextContent("7");
    expect(draftValueOf(gridTextDraft("x"))).toBe("x");
  });

  it("flip a switch or a box in place, each flip reported at once", async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    const { unmount } = render(
      <DataTableInlineCellEditor
        control="switch"
        value={false}
        onChange={onChange}
        label="Active of Chen"
        disabled={false}
        density="default"
      />,
    );
    await user.click(screen.getByRole("switch", { name: "Active of Chen" }));
    expect(onChange).toHaveBeenCalledWith(true);
    unmount();
    render(
      <DataTableInlineCellEditor
        control="checkbox"
        value
        onChange={onChange}
        label="Active of Chen"
        disabled={false}
        density="default"
      />,
    );
    await user.click(screen.getByRole("checkbox", { name: "Active of Chen" }));
    expect(onChange).toHaveBeenLastCalledWith(false);
  });
});
