// ============================================
// data-table-cells/editors/cell-editor-behaviour.ts — how each editor kind opens and reads its draft
// ============================================
// The pure half of the editor registry: for a column's editor spec, the draft an editor opens with (from the cell's
// value, or a typed character) and how a draft is read back as the value to write (or the problem with it). The
// reading is the domain's (`@repo/ui-kit-logic`'s editing module): exact decimals, money in minor units with the ISO
// 4217 exponent, days in the viewer's zone. The React half, `cell-editor-registry.tsx`, draws the editor.

import {
  gridDateDraft,
  gridEditCurrencyUnit,
  gridErr,
  gridMoneyDraft,
  gridNumberDraft,
  gridOk,
  gridPercentDraft,
  type GridEditDraft,
  type GridEditProblem,
  type GridEditValue,
  type GridNumberSeparators,
  type GridPercentInput,
  type GridResult,
  gridTextDraft,
  gridValueDraft,
  iso4217CurrencyMinorUnitLookup,
  parseGridDateInput,
  parseGridMoneyInput,
  parseGridNumberInput,
  parseGridPercentInput,
  parseGridTextInput,
} from "@repo/ui-kit-logic";
import type { DataTableChoiceOption } from "@repo/ui/components/data-table/choice/data-table-choice";
import type * as React from "react";
import { z } from "zod";

import type { DataTableCellEditorProps, DataTableEditRow } from "./cell-editor-types";

/** A text cell's editor. */
export interface TextEditorConfig {
  /** The most characters it takes. */
  readonly maxLength?: number | undefined;
  /** What empty text stores: `null` (the default) or the empty string. */
  readonly emptyAs?: "null" | "text" | undefined;
}

/** A number cell's editor. */
export interface NumberEditorConfig {
  /** Only whole numbers. */
  readonly integer?: boolean | undefined;
}

/** A money cell's editor: the value is a count of the currency's minor units (answer 42), as the currency renderer reads it. */
export interface MoneyEditorConfig {
  /** An ISO 4217 code. */
  readonly currency: string;
  /** The currency of each row, for a multi-currency column; wins over `currency`. */
  readonly currencyFor?: ((row: DataTableEditRow) => string) | undefined;
}

/** A percentage cell's editor: typed in percent units, stored as the column keeps them. */
export interface PercentEditorConfig {
  /** `percent` (the default: 12.5 is 12.5 %) or `ratio` (0.125 is 12.5 %), as the percentage renderer's `format.input`. */
  readonly input?: GridPercentInput | undefined;
}

/** A date cell's editor: the kit's `DatePicker`. */
export interface DateEditorConfig {
  /** The value is a calendar date (`YYYY-MM-DD`), not an instant. */
  readonly dateOnly?: boolean | undefined;
  /** The first and last day that can be picked, `YYYY-MM-DD`. */
  readonly fromDate?: string | undefined;
  readonly toDate?: string | undefined;
}

/** A one-choice cell's editor: the grid's `DataTableChoice`. */
export interface SelectEditorConfig {
  readonly options: readonly DataTableChoiceOption[];
  /** Offers "None", which empties the cell. */
  readonly clearable?: boolean | undefined;
}

/** A many-choice cell's editor: the kit's `Combobox` with chips. The value is a list of option values. */
export interface MultiSelectEditorConfig {
  readonly options: readonly DataTableChoiceOption[];
}

/** An on/off cell's editor, always shown in the cell: a flip is written at once. */
export interface BooleanEditorConfig {
  /** `switch` (the default) or `checkbox`. */
  readonly control?: "switch" | "checkbox" | undefined;
}

/** A column's own editor: it draws its draft, and may say how it opens and how its draft is read. */
export interface CustomEditorConfig {
  readonly render: (props: DataTableCellEditorProps) => React.ReactNode;
  /** The draft it opens with; the value as a picked value by default. */
  readonly draftOf?: ((value: GridEditValue) => GridEditDraft) | undefined;
  /** How its draft is read; a picked value as it is, text as trimmed text, by default. */
  readonly read?: ((draft: GridEditDraft) => GridResult<GridEditValue, GridEditProblem>) | undefined;
}

/** Every editor's key, and the config it takes. */
export interface DataTableCellEditorConfigs {
  readonly text: TextEditorConfig;
  readonly number: NumberEditorConfig;
  readonly money: MoneyEditorConfig;
  readonly percent: PercentEditorConfig;
  readonly date: DateEditorConfig;
  readonly select: SelectEditorConfig;
  readonly multiSelect: MultiSelectEditorConfig;
  readonly boolean: BooleanEditorConfig;
  readonly custom: CustomEditorConfig;
}

/** An editor's key. */
export type DataTableCellEditorKey = keyof DataTableCellEditorConfigs;

/** The spec of one editor: its key and its config. */
export interface CellEditorSpecOf<TKey extends DataTableCellEditorKey> {
  readonly editor: TKey;
  readonly config: DataTableCellEditorConfigs[TKey];
}

/** Any editor's spec: a union discriminated by `editor`. */
export type CellEditorSpec = { readonly [TKey in DataTableCellEditorKey]: CellEditorSpecOf<TKey> }[DataTableCellEditorKey];

/** Every editor's key, in the order the docs list them. */
export const DATA_TABLE_CELL_EDITOR_KEYS: readonly DataTableCellEditorKey[] = [
  "text",
  "number",
  "money",
  "percent",
  "date",
  "select",
  "multiSelect",
  "boolean",
  "custom",
];

/** A column's editor: `cellEditor("money", { currency: "MYR" })`. The key decides the config's type. */
export function cellEditor<TKey extends DataTableCellEditorKey>(
  editor: TKey,
  config: DataTableCellEditorConfigs[TKey],
): CellEditorSpecOf<TKey> {
  return { editor, config };
}

/** What an editor kind needs to know of the viewer and the cell. */
export interface CellEditorEnvironment {
  readonly separators: GridNumberSeparators;
  readonly timeZone: string;
  readonly row: DataTableEditRow;
  /** The value the cell holds as the editor opens. */
  readonly initial: GridEditValue;
}

/** How one editor kind opens and reads its draft. */
export interface CellEditorBehaviour {
  /** The control drawn in the cell all the time (a switch), each change written at once with no editor to open; `null` for an editor that opens. */
  readonly inline: "switch" | "checkbox" | null;
  /** Whether a typed character opens the editor with it. */
  readonly typeToEdit: boolean;
  /** The draft the editor opens with: the value's, or a typed character's (`seed`). */
  draftOf(value: GridEditValue, seed: string | null): GridEditDraft;
  read(draft: GridEditDraft): GridResult<GridEditValue, GridEditProblem>;
}

/** A draft's text: the text typed, or a picked value's text. */
function textOf(draft: GridEditDraft): string {
  if (draft.kind === "text") return draft.text;
  return draft.value === null ? "" : String(draft.value);
}

const NumberOrNullSchema = z.number().nullable().catch(null);
const TextOrNullSchema = z.string().nullable().catch(null);
const ChoicesSchema = z.array(z.string()).readonly().catch([]);

/** A behaviour that types text: `write` turns the value into the text it opens with, `read` reads the text. */
function typed(
  write: (value: GridEditValue) => string,
  read: (text: string) => GridResult<GridEditValue, GridEditProblem>,
): CellEditorBehaviour {
  return {
    inline: null,
    typeToEdit: true,
    draftOf: (value: GridEditValue, seed: string | null): GridEditDraft => gridTextDraft(seed ?? write(value)),
    read: (draft: GridEditDraft): GridResult<GridEditValue, GridEditProblem> => read(textOf(draft)),
  };
}

/** A behaviour whose draft is a picked value. */
function picked(read: (value: GridEditValue) => GridResult<GridEditValue, GridEditProblem>): CellEditorBehaviour {
  return {
    inline: null,
    typeToEdit: false,
    draftOf: (value: GridEditValue): GridEditDraft => gridValueDraft(value),
    read: (draft: GridEditDraft): GridResult<GridEditValue, GridEditProblem> =>
      read(draft.kind === "value" ? draft.value : draft.text),
  };
}

/** The option values of a list of choices. */
function optionValues(options: readonly DataTableChoiceOption[]): ReadonlySet<string> {
  return new Set(options.map((option: DataTableChoiceOption): string => option.value));
}

/** The money behaviour, with the row's currency. */
function moneyBehaviour(config: MoneyEditorConfig, environment: CellEditorEnvironment): CellEditorBehaviour {
  const code = config.currencyFor === undefined ? config.currency : config.currencyFor(environment.row);
  const unit = gridEditCurrencyUnit(code, iso4217CurrencyMinorUnitLookup);
  const { separators } = environment;
  return typed(
    (value: GridEditValue): string => (unit === null ? "" : gridMoneyDraft(NumberOrNullSchema.parse(value), separators, unit)),
    (text: string): GridResult<GridEditValue, GridEditProblem> =>
      unit === null ? gridErr({ code: "invalid" }) : parseGridMoneyInput(text, separators, unit),
  );
}

/** How the editor of `spec` opens and reads, for this viewer and this cell. */
export function cellEditorBehaviour(spec: CellEditorSpec, environment: CellEditorEnvironment): CellEditorBehaviour {
  const { separators } = environment;
  switch (spec.editor) {
    case "text":
      return typed(
        (value: GridEditValue): string => TextOrNullSchema.parse(value) ?? (value === null ? "" : String(value)),
        (text: string) => parseGridTextInput(text, { emptyAs: spec.config.emptyAs ?? "null" }),
      );
    case "number":
      return typed(
        (value: GridEditValue): string => gridNumberDraft(NumberOrNullSchema.parse(value), separators),
        (text: string) => parseGridNumberInput(text, separators, { integer: spec.config.integer }),
      );
    case "money":
      return moneyBehaviour(spec.config, environment);
    case "percent": {
      const input = spec.config.input ?? "percent";
      return typed(
        (value: GridEditValue): string => gridPercentDraft(NumberOrNullSchema.parse(value), separators, input),
        (text: string) => parseGridPercentInput(text, separators, input),
      );
    }
    case "date": {
      const dateOnly = spec.config.dateOnly ?? false;
      return {
        ...picked((value: GridEditValue) =>
          parseGridDateInput(TextOrNullSchema.parse(value), {
            timeZone: environment.timeZone,
            dateOnly,
            previous: environment.initial,
          }),
        ),
        draftOf: (value: GridEditValue): GridEditDraft => gridValueDraft(gridDateDraft(value, environment.timeZone, dateOnly)),
      };
    }
    case "select": {
      const known = optionValues(spec.config.options);
      return picked((value: GridEditValue) => {
        const choice = TextOrNullSchema.parse(value);
        if (choice === null || choice === "") return gridOk(null);
        return known.has(choice) ? gridOk(choice) : gridErr({ code: "invalid-option" });
      });
    }
    case "multiSelect": {
      const known = optionValues(spec.config.options);
      return picked((value: GridEditValue) => {
        const choices = ChoicesSchema.parse(value);
        return choices.every((choice: string): boolean => known.has(choice))
          ? gridOk(choices)
          : gridErr({ code: "invalid-option" });
      });
    }
    case "boolean":
      return { ...picked((value: GridEditValue) => gridOk(value === true)), inline: spec.config.control ?? "switch" };
    case "custom": {
      const { draftOf, read } = spec.config;
      return {
        inline: null,
        typeToEdit: false,
        draftOf: (value: GridEditValue): GridEditDraft => draftOf?.(value) ?? gridValueDraft(value),
        read: (draft: GridEditDraft) =>
          read?.(draft) ?? (draft.kind === "text" ? parseGridTextInput(draft.text) : gridOk(draft.value)),
      };
    }
  }
}
