"use client";

// ============================================
// data-table-cells/editors/cell-editor-registry.tsx — columns name an editor by key, with a type-checked config
// ============================================
// A column says `meta: { editor: cellEditor("money", { currency: "MYR" }) }`, the way it names a renderer with
// `cellRenderer`; `DataTableCellEditor` draws the spec's editor, and `cellEditorBehaviour` (beside it) says how it
// opens and how its draft is read. Every editor is one of the kit's controls: `Input` for text, numbers, money and
// percentages; `DatePicker` for dates; `DataTableChoice` (the kit's `Select`) for one choice; `Combobox` with chips for
// several; `Switch` or `Checkbox` for on and off. None is a browser-native select or date input.

import type { Combobox as ComboboxPrimitive } from "@base-ui/react";
import { type GridEditDraft, type GridEditValue, gridTextDraft, gridValueDraft } from "@repo/ui-kit-logic";
import { Checkbox } from "@repo/ui/components/checkbox";
import {
  Combobox,
  ComboboxChip,
  ComboboxChips,
  ComboboxChipsInput,
  ComboboxCollection,
  ComboboxContent,
  ComboboxEmpty,
  ComboboxItem,
  ComboboxList,
  useComboboxAnchor,
} from "@repo/ui/components/combobox";
import { type DataTableChoiceOption, DataTableChoice } from "@repo/ui/components/data-table/choice/data-table-choice";
import { DatePicker } from "@repo/ui/components/date-picker";
import { Input } from "@repo/ui/components/input";
import { Switch } from "@repo/ui/components/switch";
import { cn } from "cn";
import * as React from "react";
import { z } from "zod";

import type { CellEditorSpec } from "./cell-editor-behaviour";
import type { DataTableCellEditorProps, DataTableInlineEditorProps } from "./cell-editor-types";

export type { CellEditorSpec, CellEditorSpecOf } from "./cell-editor-behaviour";

const TEXT_ALIGN = { start: "text-start", center: "text-center", end: "text-end tabular-nums" } satisfies Record<string, string>;

/** The classes that make a kit control sit flush inside the editor's frame, which draws the ring. */
const FLUSH_CONTROL =
  "h-full min-h-0 w-full rounded-none border-0 bg-transparent px-0 py-0 shadow-none ring-0 focus-visible:border-0 focus-visible:ring-0 dark:bg-transparent aria-invalid:ring-0";

/** Focuses `element` once it is drawn; a typed character keeps the caret after it, otherwise the text is selected. */
function useFocusOnOpen(element: React.RefObject<HTMLElement | null>, select: (() => void) | null): void {
  const focus = React.useEffectEvent((): void => {
    element.current?.focus({ preventScroll: true });
    select?.();
  });
  React.useLayoutEffect((): void => focus(), []);
}

/** How a text box suits the column: its keyboard on a phone, and a sign before or after the text. */
interface TextBoxShape {
  readonly inputMode: "text" | "decimal";
  readonly maxLength?: number | undefined;
  readonly suffix?: string | undefined;
}

/** A text box over the cell, for text, numbers, money and percentages. */
function TextBoxEditor({
  props,
  shape,
}: {
  readonly props: DataTableCellEditorProps;
  readonly shape: TextBoxShape;
}): React.JSX.Element {
  const input = React.useRef<HTMLInputElement | null>(null);
  const text = props.draft.kind === "text" ? props.draft.text : "";
  // The caret goes after the text, as a spreadsheet puts it: a typed character is kept, and Enter, F2 or a
  // double-click edit what is there rather than replace it.
  useFocusOnOpen(input, (): void => {
    const box = input.current;
    box?.setSelectionRange(box.value.length, box.value.length);
  });
  return (
    <>
      <Input
        ref={input}
        value={text}
        inputMode={shape.inputMode}
        maxLength={shape.maxLength}
        aria-label={props.label}
        aria-invalid={props.invalid || undefined}
        aria-describedby={props.describedBy}
        autoComplete="off"
        spellCheck={shape.inputMode === "text"}
        data-slot="data-table-cell-editor-input"
        onChange={(event: React.ChangeEvent<HTMLInputElement>): void => props.onDraft(gridTextDraft(event.target.value))}
        onKeyDown={props.onKeyDown}
        className={cn(FLUSH_CONTROL, "text-sm", TEXT_ALIGN[props.align])}
      />
      {shape.suffix === undefined ? null : (
        <span aria-hidden="true" className="shrink-0 text-muted-foreground">
          {shape.suffix}
        </span>
      )}
    </>
  );
}

/** The chips field's own border and focus ring, dropped inside the editor's frame. */
const CHIPS_FLUSH =
  "min-h-0 flex-nowrap overflow-hidden focus-within:border-0 focus-within:ring-0 has-aria-invalid:ring-0 has-data-[slot=combobox-chip]:px-0 dark:bg-transparent";

const TextSchema = z.string().nullable().catch(null);
const ChoicesSchema = z.array(z.string()).readonly().catch([]);

/** The sentinel value of "None" in a clearable choice; option values are the consumer's, so it is one they cannot use. */
const NONE_VALUE = "\u0000none";

/** One choice among the column's options, the list open from the start; a pick commits. */
function ChoiceEditor({
  props,
  options,
  clearable,
}: {
  readonly props: DataTableCellEditorProps;
  readonly options: readonly DataTableChoiceOption[];
  readonly clearable: boolean;
}): React.JSX.Element {
  const trigger = React.useRef<HTMLButtonElement | null>(null);
  const picked = React.useRef(false);
  useFocusOnOpen(trigger, null);
  const value = props.draft.kind === "value" ? TextSchema.parse(props.draft.value) : null;
  const all = clearable ? [{ value: NONE_VALUE, label: props.emptyLabel }, ...options] : options;
  return (
    <DataTableChoice
      ref={trigger}
      value={value ?? (clearable ? NONE_VALUE : null)}
      options={all}
      defaultOpen
      placeholder={props.emptyLabel}
      aria-label={props.label}
      aria-invalid={props.invalid || undefined}
      aria-describedby={props.describedBy}
      className={cn(FLUSH_CONTROL, "justify-between")}
      onPick={(option: DataTableChoiceOption): void => {
        picked.current = true;
        props.onCommit(null, gridValueDraft(option.value === NONE_VALUE ? null : option.value));
      }}
      onOpenChange={(open: boolean): void => {
        if (!open && !picked.current) props.onCancel();
      }}
    />
  );
}

/** Several of the column's options, as chips; the list opens at once, and closing it (or Tab) commits. */
function ChoicesEditor({
  props,
  options,
}: {
  readonly props: DataTableCellEditorProps;
  readonly options: readonly DataTableChoiceOption[];
}): React.JSX.Element {
  const anchor = useComboboxAnchor();
  const input = React.useRef<HTMLInputElement | null>(null);
  useFocusOnOpen(input, null);
  const chosen = props.draft.kind === "value" ? ChoicesSchema.parse(props.draft.value) : [];
  const labelOf = new Map(
    options.map((option: DataTableChoiceOption): readonly [string, string] => [option.value, option.label]),
  );
  const values = options.map((option: DataTableChoiceOption): string => option.value);
  /** An option's label, or the value itself for one the column no longer offers. */
  const nameOf = (item: string): string => labelOf.get(item) ?? item;
  return (
    <Combobox<string, true>
      multiple
      autoHighlight
      defaultOpen
      items={values}
      value={[...chosen]}
      itemToStringLabel={nameOf}
      ariaLabel={props.label}
      invalid={props.invalid}
      onValueChange={(next: string[]): void => props.onDraft(gridValueDraft(next))}
      onOpenChange={(open: boolean, details: ComboboxPrimitive.Root.OpenChangeEventDetails): void => {
        if (open) return;
        // Escape takes the picks back; any other way of closing (Tab, a click away) keeps them.
        if (details.reason === "escape-key") props.onCancel();
        else props.onCommit(null);
      }}
    >
      <ComboboxChips ref={anchor} className={cn(FLUSH_CONTROL, CHIPS_FLUSH)}>
        {chosen.map((choice: string): React.JSX.Element => (
          <ComboboxChip key={choice}>{nameOf(choice)}</ComboboxChip>
        ))}
        <ComboboxChipsInput
          ref={input}
          aria-label={props.label}
          aria-describedby={props.describedBy}
          onKeyDown={(event: React.KeyboardEvent<HTMLInputElement>): void => {
            if (event.key === "Tab") props.onKeyDown(event);
          }}
        />
      </ComboboxChips>
      <ComboboxContent anchor={anchor}>
        <ComboboxEmpty text={props.emptyLabel} />
        <ComboboxList>
          <ComboboxCollection>
            {(item: string): React.JSX.Element => (
              <ComboboxItem key={item} value={item}>
                {nameOf(item)}
              </ComboboxItem>
            )}
          </ComboboxCollection>
        </ComboboxList>
      </ComboboxContent>
    </Combobox>
  );
}

/** A day on the kit's calendar, open from the start; a pick commits, closing without one cancels. */
function DateEditor({
  props,
  fromDate,
  toDate,
}: {
  readonly props: DataTableCellEditorProps;
  readonly fromDate: string | undefined;
  readonly toDate: string | undefined;
}): React.JSX.Element {
  const trigger = React.useRef<HTMLButtonElement | null>(null);
  const picked = React.useRef(false);
  useFocusOnOpen(trigger, null);
  const day = props.draft.kind === "value" ? TextSchema.parse(props.draft.value) : null;
  return (
    <DatePicker
      ref={trigger}
      defaultOpen
      value={day ?? ""}
      placeholder={props.emptyLabel}
      ariaLabel={props.label}
      ariaInvalid={props.invalid}
      ariaDescribedBy={props.describedBy}
      {...(fromDate === undefined ? {} : { fromDate })}
      {...(toDate === undefined ? {} : { toDate })}
      className={cn(FLUSH_CONTROL, "text-sm")}
      onValueChange={(next: string): void => {
        picked.current = true;
        props.onCommit(null, gridValueDraft(next));
      }}
      onOpenChange={(open: boolean): void => {
        if (!open && !picked.current) props.onCancel();
      }}
    />
  );
}

/** Draws the editor the column's spec names (spec §5.7), inside the frame the editing feature puts over the cell. */
export function DataTableCellEditor({
  spec,
  ...props
}: DataTableCellEditorProps & { readonly spec: CellEditorSpec }): React.ReactNode {
  switch (spec.editor) {
    case "text":
      return <TextBoxEditor props={props} shape={{ inputMode: "text", maxLength: spec.config.maxLength }} />;
    case "number":
    case "money":
      return <TextBoxEditor props={props} shape={{ inputMode: "decimal" }} />;
    case "percent":
      return <TextBoxEditor props={props} shape={{ inputMode: "decimal", suffix: "%" }} />;
    case "date":
      return <DateEditor props={props} fromDate={spec.config.fromDate} toDate={spec.config.toDate} />;
    case "select":
      return <ChoiceEditor props={props} options={spec.config.options} clearable={spec.config.clearable ?? false} />;
    case "multiSelect":
      return <ChoicesEditor props={props} options={spec.config.options} />;
    case "boolean":
      return null;
    case "custom":
      return spec.config.render(props);
  }
}

/** An on/off cell: the switch or the box, always shown, each flip written at once (rule 51: a switch applies at once). */
export function DataTableInlineCellEditor({
  control,
  value,
  onChange,
  label,
  disabled,
}: DataTableInlineEditorProps & { readonly control: "switch" | "checkbox" }): React.JSX.Element {
  const checked = value === true;
  const change = (next: boolean): void => onChange(next);
  return control === "checkbox" ? (
    <Checkbox checked={checked} aria-label={label} disabled={disabled} onCheckedChange={change} />
  ) : (
    <Switch size="sm" checked={checked} aria-label={label} disabled={disabled} onCheckedChange={change} />
  );
}

/** A draft's value for a custom editor that works with picked values. */
export function draftValueOf(draft: GridEditDraft): GridEditValue {
  return draft.kind === "value" ? draft.value : draft.text;
}
