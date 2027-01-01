// How each editor kind opens and reads its draft: text trimmed, numbers, money and percentages in the viewer's marks,
// days in the viewer's zone, choices only from the column's options, a switch as on or off, and a column's own editor.
import { gridErr, gridOk, gridTextDraft, gridValueDraft, type GridEditValue } from "@repo/ui-kit-logic";
import {
  cellEditor,
  DATA_TABLE_CELL_EDITOR_KEYS,
  type CellEditorSpec,
} from "@repo/ui/components/data-table-cells/data-table-cells";
import {
  cellEditorBehaviour,
  type CellEditorEnvironment,
} from "@repo/ui/components/data-table-cells/editors/cell-editor-behaviour";
import { describe, expect, it } from "vite-plus/test";

const MALAY: CellEditorEnvironment = {
  separators: { decimal: ",", group: "." },
  timeZone: "Asia/Kuala_Lumpur",
  row: { id: "r1", value: (columnId: string): GridEditValue => (columnId === "currency" ? "JPY" : null) },
  initial: null,
};

/** The behaviour of `spec` for a Malay-style viewer. */
function behaviourOf(spec: CellEditorSpec, environment: CellEditorEnvironment = MALAY): ReturnType<typeof cellEditorBehaviour> {
  return cellEditorBehaviour(spec, environment);
}

describe("cell editor behaviours", () => {
  it("name every editor by key", () => {
    expect(DATA_TABLE_CELL_EDITOR_KEYS).toEqual([
      "text",
      "number",
      "money",
      "percent",
      "date",
      "select",
      "multiSelect",
      "boolean",
      "custom",
    ]);
    expect(cellEditor("number", { integer: true })).toEqual({ editor: "number", config: { integer: true } });
  });

  it("open text on its value or a typed character, and read it trimmed, empty as null unless asked", () => {
    const text = behaviourOf(cellEditor("text", {}));
    expect(text.typeToEdit).toBe(true);
    expect(text.inline).toBeNull();
    expect(text.draftOf("Chen", null)).toEqual(gridTextDraft("Chen"));
    expect(text.draftOf(42, null)).toEqual(gridTextDraft("42"));
    expect(text.draftOf(null, null)).toEqual(gridTextDraft(""));
    expect(text.draftOf("Chen", "A")).toEqual(gridTextDraft("A"));
    expect(text.read(gridTextDraft("  Ada "))).toEqual(gridOk("Ada"));
    expect(text.read(gridTextDraft("  "))).toEqual(gridOk(null));
    expect(text.read(gridValueDraft(7))).toEqual(gridOk("7"));
    expect(text.read(gridValueDraft(null))).toEqual(gridOk(null));
    expect(behaviourOf(cellEditor("text", { emptyAs: "text" })).read(gridTextDraft(""))).toEqual(gridOk(""));
  });

  it("read numbers in the viewer's marks, whole ones when asked", () => {
    const number = behaviourOf(cellEditor("number", {}));
    expect(number.draftOf(1234.5, null)).toEqual(gridTextDraft("1234,5"));
    expect(number.draftOf("x", null)).toEqual(gridTextDraft(""));
    expect(number.read(gridTextDraft("1.234,5"))).toEqual(gridOk(1234.5));
    expect(behaviourOf(cellEditor("number", { integer: true })).read(gridTextDraft("1,5"))).toEqual(
      gridErr({ code: "not-whole" }),
    );
  });

  it("read money in the currency's minor units, the row's currency first, and refuse an unknown one", () => {
    const money = behaviourOf(cellEditor("money", { currency: "MYR" }));
    expect(money.draftOf(123_45, null)).toEqual(gridTextDraft("123,45"));
    expect(money.read(gridTextDraft("1.000,5"))).toEqual(gridOk(1_000_50));
    const yen = behaviourOf(cellEditor("money", { currency: "MYR", currencyFor: (row) => String(row.value("currency")) }));
    expect(yen.read(gridTextDraft("1,5"))).toEqual(gridErr({ code: "too-precise", places: 0 }));
    const unknown = behaviourOf(cellEditor("money", { currency: "ZZZ" }));
    expect(unknown.draftOf(5, null)).toEqual(gridTextDraft(""));
    expect(unknown.read(gridTextDraft("5"))).toEqual(gridErr({ code: "invalid" }));
  });

  it("read percentages as the column keeps them", () => {
    expect(behaviourOf(cellEditor("percent", {})).read(gridTextDraft("12,5"))).toEqual(gridOk(12.5));
    const ratio = behaviourOf(cellEditor("percent", { input: "ratio" }));
    expect(ratio.draftOf(0.125, null)).toEqual(gridTextDraft("12,5"));
    expect(ratio.read(gridTextDraft("12,5"))).toEqual(gridOk(0.125));
  });

  it("open a date on the viewer's day and keep the time of day it had", () => {
    const meeting = Date.UTC(2026, 2, 10, 6, 30);
    const date = behaviourOf(cellEditor("date", {}), { ...MALAY, initial: meeting });
    expect(date.typeToEdit).toBe(false);
    expect(date.draftOf(meeting, null)).toEqual(gridValueDraft("2026-03-10"));
    expect(date.read(gridValueDraft("2026-03-12"))).toEqual(gridOk(Date.UTC(2026, 2, 12, 6, 30)));
    expect(date.read(gridTextDraft("2026-03-12"))).toEqual(gridOk(Date.UTC(2026, 2, 12, 6, 30)));
    expect(date.read(gridValueDraft(null))).toEqual(gridOk(null));
    const day = behaviourOf(cellEditor("date", { dateOnly: true }));
    expect(day.draftOf("2026-03-10", null)).toEqual(gridValueDraft("2026-03-10"));
    expect(day.read(gridValueDraft("2026-03-12"))).toEqual(gridOk("2026-03-12"));
  });

  it("take only the column's options, one or several", () => {
    const options = [
      { value: "a", label: "A" },
      { value: "b", label: "B" },
    ];
    const select = behaviourOf(cellEditor("select", { options }));
    expect(select.draftOf("a", null)).toEqual(gridValueDraft("a"));
    expect(select.read(gridValueDraft("b"))).toEqual(gridOk("b"));
    expect(select.read(gridValueDraft(""))).toEqual(gridOk(null));
    expect(select.read(gridValueDraft(null))).toEqual(gridOk(null));
    expect(select.read(gridValueDraft("z"))).toEqual(gridErr({ code: "invalid-option" }));
    const several = behaviourOf(cellEditor("multiSelect", { options }));
    expect(several.read(gridValueDraft(["a", "b"]))).toEqual(gridOk(["a", "b"]));
    expect(several.read(gridValueDraft("a"))).toEqual(gridOk([]));
    expect(several.read(gridValueDraft(["a", "z"]))).toEqual(gridErr({ code: "invalid-option" }));
  });

  it("draw a switch in place, as on or off", () => {
    const toggle = behaviourOf(cellEditor("boolean", {}));
    expect(toggle.inline).toBe("switch");
    expect(behaviourOf(cellEditor("boolean", { control: "checkbox" })).inline).toBe("checkbox");
    expect(toggle.read(gridValueDraft(true))).toEqual(gridOk(true));
    expect(toggle.read(gridValueDraft("yes"))).toEqual(gridOk(false));
  });

  it("let a column's own editor say how it opens and reads, with plain defaults", () => {
    const plain = behaviourOf(cellEditor("custom", { render: () => null }));
    expect(plain.typeToEdit).toBe(false);
    expect(plain.draftOf(3, "x")).toEqual(gridValueDraft(3));
    expect(plain.read(gridValueDraft(3))).toEqual(gridOk(3));
    expect(plain.read(gridTextDraft(" hi "))).toEqual(gridOk("hi"));
    const own = behaviourOf(
      cellEditor("custom", {
        render: () => null,
        draftOf: (value) => gridTextDraft(`#${String(value)}`),
        read: () => gridErr({ code: "custom", message: "No" }),
      }),
    );
    expect(own.draftOf(3, null)).toEqual(gridTextDraft("#3"));
    expect(own.read(gridTextDraft("#3"))).toEqual(gridErr({ code: "custom", message: "No" }));
  });
});
