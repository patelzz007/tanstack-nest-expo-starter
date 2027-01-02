"use client";

// The filter builder's tree (#51, FIL-012, FIL-013): a group is a fieldset whose legend picks "all" (AND) or "any"
// (OR), then its conditions and groups, then buttons to add more. A condition is one row: the column, the condition
// (only those its column's kind offers) and the value controls that condition needs, typed text for text and numbers,
// the kit's day picker for dates and instants, ticks for options, yes or no for booleans. Every choice is the kit's
// Select (`DataTableChoice`) and every day the kit's DatePicker, never the browser's own. A condition the builder
// cannot show is a row that says so and can only be removed. A button that cannot add stays visible, disabled, with
// the reason.

import type { GridFilterCombinator } from "@repo/contracts";
import type { GridFieldOption } from "@repo/ui-kit-logic";
import { Button } from "@repo/ui/components/button";
import { Checkbox } from "@repo/ui/components/checkbox";
import { DatePicker } from "@repo/ui/components/date-picker";
import { Input } from "@repo/ui/components/input";
import { Label } from "@repo/ui/components/label";
import type { FilterBuilderLabels } from "@repo/ui/internal/data-grid/features/filter-builder/filter-builder-labels";
import {
  type DraftCondition,
  type DraftEdit,
  type DraftGroup,
  type DraftKept,
  type DraftNode,
  type DraftProblem,
  draftRoom,
  FILTER_BUILDER_OPERATORS,
  type FilterBuilderField,
  type FilterBuilderOperator,
  type FilterDraft,
} from "@repo/ui/internal/data-grid/features/filter-builder/filter-draft";
import { cn } from "cn";
import { PlusIcon, Trash2Icon } from "lucide-react";
import * as React from "react";

import { DataTableChoice, type DataTableChoiceOption } from "../choice/data-table-choice";

const COMBINATORS: readonly GridFilterCombinator[] = ["and", "or"];

/** A combinator, as a choice. */
interface CombinatorOption extends DataTableChoiceOption {
  readonly combinator: GridFilterCombinator;
}

/** A column, as a choice. */
interface FieldOption extends DataTableChoiceOption {
  readonly field: FilterBuilderField;
}

/** An operator, as a choice. */
interface OperatorOption extends DataTableChoiceOption {
  readonly operator: FilterBuilderOperator;
}

/** What every part of the tree needs. */
export interface FilterTreeContext {
  readonly draft: FilterDraft;
  readonly fields: readonly FilterBuilderField[];
  readonly labels: FilterBuilderLabels;
  /** The problems found by the last Apply, by condition key, or `null` before one. */
  readonly problems: ReadonlyMap<string, DraftProblem> | null;
  /** The control to focus once it is shown: a new condition, or the group whose child was removed. */
  readonly focus: FocusTarget | null;
  /** Applies an edit, then focuses the part with key `focusKey` when there is one. */
  readonly onEdit: (edit: DraftEdit, focusKey: string | null) => void;
}

/** A control to focus: the part with `key`. `tick` tells one request from the next for the same part. */
export interface FocusTarget {
  readonly key: string;
  readonly tick: number;
}

/** Moves focus to the element when `target` names `key`, once per request. */
function useFocusWhen<TElement extends HTMLElement>(target: FocusTarget | null, key: string): React.RefObject<TElement | null> {
  const ref = React.useRef<TElement>(null);
  const tick = target?.key === key ? target.tick : null;
  React.useEffect((): void => {
    if (tick !== null) ref.current?.focus();
  }, [tick]);
  return ref;
}

/** The field with id `id`. */
function fieldOf(fields: readonly FilterBuilderField[], id: string): FilterBuilderField | undefined {
  return fields.find((field: FilterBuilderField): boolean => field.id === id);
}

/** The props of `FilterGroupEditor`. */
interface FilterGroupEditorProps {
  readonly tree: FilterTreeContext;
  readonly group: DraftGroup;
  /** The root is 1. */
  readonly depth: number;
  /** The group holding this one, which takes focus when this one is removed; `null` for the root. */
  readonly parentKey: string | null;
}

/** A group: its combinator, its children, and the buttons that add to it. */
export function FilterGroupEditor({ tree, group, depth, parentKey }: FilterGroupEditorProps): React.JSX.Element {
  const { labels, fields, draft } = tree;
  const room = draftRoom(draft, group, depth);
  const reasonId = React.useId();
  const addRef = useFocusWhen<HTMLButtonElement>(tree.focus, group.key);
  const firstField = fields.at(0);
  const reason = room.reason === "group-full" ? labels.groupFull : room.reason === "filter-full" ? labels.filterFull : null;
  const groupReason = reason ?? (room.group ? null : labels.tooDeep);
  const root = parentKey === null;

  return (
    <fieldset
      data-slot="filter-builder-group"
      className={cn("flex min-w-0 flex-col gap-3", root ? null : "rounded-lg border border-border bg-muted/40 p-3")}
    >
      <legend className="sr-only">{labels.combinatorName(group.combinator)}</legend>
      <div className="flex flex-wrap items-center gap-2">
        <DataTableChoice<CombinatorOption>
          aria-label={labels.combinator}
          value={group.combinator}
          options={COMBINATORS.map((combinator: GridFilterCombinator): CombinatorOption => ({
            value: combinator,
            label: `${labels.combinator} ${labels.combinatorName(combinator)}`,
            combinator,
          }))}
          onPick={(option: CombinatorOption): void =>
            tree.onEdit({ type: "set-combinator", groupKey: group.key, combinator: option.combinator }, null)
          }
        />
        {root ? null : (
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="ms-auto"
            onClick={(): void => tree.onEdit({ type: "remove", key: group.key }, parentKey)}
          >
            <Trash2Icon aria-hidden="true" />
            {labels.removeGroup}
          </Button>
        )}
      </div>
      {group.children.length === 0 ? <p className="text-muted-foreground">{labels.empty}</p> : null}
      <ul className="flex flex-col gap-3">
        {group.children.map((child: DraftNode): React.JSX.Element => (
          <li key={child.key}>
            <FilterNodeEditor tree={tree} node={child} depth={depth} parentKey={group.key} />
          </li>
        ))}
      </ul>
      {firstField === undefined ? null : (
        <div className="flex flex-wrap items-center gap-2">
          <Button
            ref={addRef}
            type="button"
            variant="outline"
            size="sm"
            disabled={!room.condition}
            aria-describedby={reason === null ? undefined : reasonId}
            onClick={(): void =>
              tree.onEdit({ type: "add-condition", groupKey: group.key, field: firstField }, `n${String(draft.nextKey)}`)
            }
          >
            <PlusIcon aria-hidden="true" />
            {labels.addCondition}
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            disabled={!room.group}
            aria-describedby={groupReason === null ? undefined : reasonId}
            onClick={(): void =>
              tree.onEdit({ type: "add-group", groupKey: group.key, field: firstField }, `n${String(draft.nextKey + 1)}`)
            }
          >
            <PlusIcon aria-hidden="true" />
            {labels.addGroup}
          </Button>
          {groupReason === null ? null : (
            <p id={reasonId} className="text-xs text-muted-foreground">
              {groupReason}
            </p>
          )}
        </div>
      )}
    </fieldset>
  );
}

/** The props of `FilterNodeEditor`. */
interface FilterNodeEditorProps {
  readonly tree: FilterTreeContext;
  readonly node: DraftNode;
  /** The depth of the group holding `node`. */
  readonly depth: number;
  readonly parentKey: string;
}

/** One child of a group. */
function FilterNodeEditor({ tree, node, depth, parentKey }: FilterNodeEditorProps): React.JSX.Element {
  if (node.kind === "group") return <FilterGroupEditor tree={tree} group={node} depth={depth + 1} parentKey={parentKey} />;
  if (node.kind === "kept") return <KeptRow tree={tree} kept={node} parentKey={parentKey} />;
  return <ConditionRow tree={tree} condition={node} parentKey={parentKey} />;
}

/** A condition the builder cannot change: it says so, and can be removed. */
function KeptRow({
  tree,
  kept,
  parentKey,
}: {
  readonly tree: FilterTreeContext;
  readonly kept: DraftKept;
  readonly parentKey: string;
}): React.JSX.Element {
  const hintId = React.useId();
  const label = fieldOf(tree.fields, kept.node.field)?.label ?? kept.node.field;
  return (
    <div
      data-slot="filter-builder-kept"
      className="flex flex-wrap items-center gap-2 rounded-md border border-dashed border-border p-2"
    >
      <div className="flex min-w-0 flex-1 flex-col">
        <span className="font-medium">{tree.labels.kept(label)}</span>
        <span id={hintId} className="text-xs text-muted-foreground">
          {tree.labels.keptHint}
        </span>
      </div>
      <Button
        type="button"
        variant="ghost"
        size="icon-sm"
        aria-label={tree.labels.removeCondition}
        aria-describedby={hintId}
        onClick={(): void => tree.onEdit({ type: "remove", key: kept.key }, parentKey)}
      >
        <Trash2Icon aria-hidden="true" />
      </Button>
    </div>
  );
}

/** The props of `ConditionRow`. */
interface ConditionRowProps {
  readonly tree: FilterTreeContext;
  readonly condition: DraftCondition;
  readonly parentKey: string;
}

/** One condition: column, condition and value controls, and its problem once Apply has found one. */
function ConditionRow({ tree, condition, parentKey }: ConditionRowProps): React.JSX.Element {
  const { labels, fields } = tree;
  const field = fieldOf(fields, condition.field);
  const problem = tree.problems?.get(condition.key);
  const problemId = React.useId();
  const fieldRef = useFocusWhen<HTMLButtonElement>(tree.focus, condition.key);

  return (
    <div data-slot="filter-builder-condition" className="flex flex-col gap-1">
      <div className="flex flex-wrap items-start gap-2">
        <DataTableChoice<FieldOption>
          ref={fieldRef}
          aria-label={labels.field}
          value={condition.field}
          options={fields.map((option: FilterBuilderField): FieldOption => ({
            value: option.id,
            label: option.label,
            field: option,
          }))}
          onPick={(option: FieldOption): void =>
            tree.onEdit({ type: "set-field", key: condition.key, field: option.field }, null)
          }
        />
        {field === undefined ? null : (
          <>
            <DataTableChoice<OperatorOption>
              aria-label={labels.operator}
              value={condition.operator}
              options={FILTER_BUILDER_OPERATORS[field.kind].map((operator: FilterBuilderOperator): OperatorOption => ({
                value: operator,
                label: labels.operatorName(operator, field.kind),
                operator,
              }))}
              onPick={(option: OperatorOption): void =>
                tree.onEdit({ type: "set-operator", key: condition.key, operator: option.operator }, null)
              }
            />
            <OperandControls
              tree={tree}
              condition={condition}
              field={field}
              invalid={problem !== undefined}
              describedBy={problem === undefined ? undefined : problemId}
            />
          </>
        )}
        <Button
          type="button"
          variant="ghost"
          size="icon-sm"
          className="ms-auto"
          aria-label={labels.removeCondition}
          onClick={(): void => tree.onEdit({ type: "remove", key: condition.key }, parentKey)}
        >
          <Trash2Icon aria-hidden="true" />
        </Button>
      </div>
      {problem === undefined ? null : (
        <p id={problemId} className="text-xs text-destructive">
          {labels.problem(problem)}
        </p>
      )}
    </div>
  );
}

/** The props of `OperandControls`. */
interface OperandControlsProps {
  readonly tree: FilterTreeContext;
  readonly condition: DraftCondition;
  readonly field: FilterBuilderField;
  readonly invalid: boolean;
  readonly describedBy: string | undefined;
}

/** The value controls a condition's operator needs. */
function OperandControls({ tree, condition, field, invalid, describedBy }: OperandControlsProps): React.JSX.Element | null {
  const { labels } = tree;
  const { operator, key } = condition;
  const set = (operand: { readonly value?: string; readonly to?: string; readonly values?: readonly string[] }): void =>
    tree.onEdit({ type: "set-operand", key, ...operand }, null);
  const invalidProps = { "aria-invalid": invalid ? true : undefined, "aria-describedby": describedBy };

  if (operator === "isEmpty" || operator === "isNotEmpty") return null;
  if (operator === "in" || operator === "notIn") {
    return (
      <OptionTicks
        field={field}
        values={condition.values}
        onChange={(values) => set({ values })}
        labels={labels}
        {...invalidProps}
      />
    );
  }
  if (field.kind === "boolean") {
    return (
      <DataTableChoice
        aria-label={labels.value}
        placeholder={labels.value}
        value={condition.value}
        options={[
          { value: "true", label: labels.yes },
          { value: "false", label: labels.no },
        ]}
        onPick={(option: DataTableChoiceOption): void => set({ value: option.value })}
        {...invalidProps}
      />
    );
  }
  const range = operator === "between" || operator === "days";
  if (field.kind === "date" || field.kind === "instant") {
    /** A day picker for one end of the condition (a `yyyy-MM-dd` day, as the draft keeps it). */
    const day = (name: string, value: string, write: (next: string) => void): React.JSX.Element => (
      <DatePicker
        size="sm"
        className={range ? "w-40" : "w-44"}
        ariaLabel={name}
        placeholder={name}
        value={value}
        onValueChange={write}
        ariaInvalid={invalid}
        {...(describedBy === undefined ? {} : { ariaDescribedBy: describedBy })}
      />
    );
    if (!range) return day(labels.value, condition.value, (value: string): void => set({ value }));
    return (
      <div className="flex flex-wrap items-center gap-2">
        {day(labels.from, condition.value, (value: string): void => set({ value }))}
        {day(labels.to, condition.to, (to: string): void => set({ to }))}
      </div>
    );
  }
  const inputMode = field.kind === "number" ? "decimal" : undefined;
  if (range) {
    return (
      <div className="flex flex-wrap items-center gap-2">
        <Input
          size="sm"
          className="w-36"
          inputMode={inputMode}
          aria-label={labels.from}
          value={condition.value}
          onChange={(event) => set({ value: event.target.value })}
          {...invalidProps}
        />
        <Input
          size="sm"
          className="w-36"
          inputMode={inputMode}
          aria-label={labels.to}
          value={condition.to}
          onChange={(event) => set({ to: event.target.value })}
          {...invalidProps}
        />
      </div>
    );
  }
  return (
    <Input
      size="sm"
      className="w-44"
      inputMode={inputMode}
      aria-label={labels.value}
      value={condition.value}
      onChange={(event) => set({ value: event.target.value })}
      {...invalidProps}
    />
  );
}

/** The props of `OptionTicks`. */
interface OptionTicksProps {
  readonly field: FilterBuilderField;
  readonly values: readonly string[];
  readonly onChange: (values: readonly string[]) => void;
  readonly labels: FilterBuilderLabels;
  readonly "aria-invalid": boolean | undefined;
  readonly "aria-describedby": string | undefined;
}

/** A tick per option of an enum or multi-select column. */
function OptionTicks({ field, values, onChange, labels, ...aria }: OptionTicksProps): React.JSX.Element {
  const baseId = React.useId();
  return (
    <div role="group" aria-label={labels.value} {...aria} className="flex flex-wrap items-center gap-x-4 gap-y-2">
      {field.options.map((option: GridFieldOption, index: number): React.JSX.Element => {
        const text = String(option.value);
        const id = `${baseId}-${String(index)}`;
        const checked = values.includes(text);
        return (
          <div key={text} className="flex items-center gap-2">
            <Checkbox
              id={id}
              checked={checked}
              onCheckedChange={(next: boolean): void =>
                onChange(next ? [...values, text] : values.filter((value: string): boolean => value !== text))
              }
            />
            <Label htmlFor={id}>{option.label}</Label>
          </div>
        );
      })}
    </div>
  );
}
