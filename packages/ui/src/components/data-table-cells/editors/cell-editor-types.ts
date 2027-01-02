// ============================================
// data-table-cells/editors/cell-editor-types.ts — what every cell editor takes
// ============================================
// An editor is presentation only, like a renderer: it shows a draft and reports what the person does with it (a new
// draft, a commit, a cancel). It never writes anything itself; the DataTable's editing feature reads the draft, checks
// it and sends the command. The editors are the kit's own controls (Input, DataTableChoice, Combobox, DatePicker,
// Switch, Checkbox), never a browser-native select or date input.

import type { GridEditDraft, GridEditMove, GridEditValue } from "@repo/ui-kit-logic";
import type * as React from "react";

import type { DataTableCellDensity } from "../shared/cell-types";

/** Where an editor is drawn: over a table cell, or in a mobile card's field. */
export type DataTableEditSurface = "table" | "card";

/** The row an editor is for, as a config's callback reads it: its id and the value of any of its columns. */
export interface DataTableEditRow {
  readonly id: string;
  readonly value: (columnId: string) => GridEditValue;
}

/** The props of every cell editor. */
export interface DataTableCellEditorProps {
  readonly draft: GridEditDraft;
  /** The person changed the draft (typed, picked without closing). */
  readonly onDraft: (draft: GridEditDraft) => void;
  /** Commit: `draft` when the pick itself is the commit (a date, an option), and where focus goes after. */
  readonly onCommit: (move: GridEditMove | null, draft?: GridEditDraft) => void;
  readonly onCancel: () => void;
  /** The keys of a text box: Enter and Tab commit, Escape cancels; the rest stay the box's. */
  readonly onKeyDown: (event: React.KeyboardEvent<HTMLElement>) => void;
  /** The editor's accessible name: the column and the row. */
  readonly label: string;
  readonly invalid: boolean;
  /** The id of the element that says why the draft is refused, while it is. */
  readonly describedBy: string | undefined;
  readonly density: DataTableCellDensity;
  readonly surface: DataTableEditSurface;
  /** Where the column's text sits, so the editor's text stays where the cell's was. */
  readonly align: "start" | "center" | "end";
  /** The editor opened with a typed character: the caret goes after it instead of selecting the text. */
  readonly seeded: boolean;
  /** The placeholder of a choice with nothing picked. */
  readonly emptyLabel: string;
  readonly row: DataTableEditRow;
}

/** The props an inline editor (a switch or a checkbox, always shown) takes. */
export interface DataTableInlineEditorProps {
  readonly value: GridEditValue;
  /** The person flipped it: the new value is written at once. */
  readonly onChange: (value: GridEditValue) => void;
  readonly label: string;
  readonly disabled: boolean;
  readonly density: DataTableCellDensity;
}
