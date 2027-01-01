"use client";

// The pivot settings: which fields are rows and columns and in what order, how each orders its groups, which values
// are aggregated and how, which totals show, and the value filters. Every step is a control a keyboard and a screen
// reader already know (the kit's Select, never the browser's; a checkbox; a button), so they can do all of it. The panel proposes a configuration; the
// pivot computes it.

import {
  GridDecimal,
  itemAt,
  mapValue,
  PIVOT_LIMITS,
  type GroupComparisonOperator,
  type PivotConfig,
  type PivotDimension,
  type PivotValue,
  type PivotValueFilter,
} from "@repo/ui-kit-logic";
import { Button } from "@repo/ui/components/button";
import { Checkbox } from "@repo/ui/components/checkbox";
import { Input } from "@repo/ui/components/input";
import { Popover, PopoverContent, PopoverTitle, PopoverTrigger } from "@repo/ui/components/popover";
import type { PivotLabels } from "@repo/ui/internal/data-grid/features/pivoting/pivot-labels";
import type { PivotFieldOption } from "@repo/ui/internal/data-grid/features/pivoting/use-pivot-model";
import { ArrowDown, ArrowUp, Settings2, X } from "lucide-react";
import * as React from "react";
import { z } from "zod";

import { DataTableChoice, type DataTableChoiceOption } from "../choice/data-table-choice";

/** The props of {@link DataTablePivotPanel}. */
export interface DataTablePivotPanelProps {
  readonly pivot: PivotConfig;
  readonly onPivotChange: (pivot: PivotConfig) => void;
  readonly dimensions: readonly PivotFieldOption[];
  readonly values: readonly PivotFieldOption[];
  readonly aggregators: readonly string[];
  /** An aggregator's name, such as "Sum". */
  readonly aggregatorLabel: (aggregator: string) => string;
  /** An aggregate's name, such as "Sum of Amount". */
  readonly aggregateLabel: (valueId: string, aggregator: string) => string;
  readonly labels: PivotLabels;
}

/** One aggregate a sort or a value filter can use. */
interface AggregateChoice {
  readonly value: string;
  readonly aggregator: string;
}

const OPERATORS: readonly GroupComparisonOperator[] = ["gt", "gte", "lt", "lte", "eq", "ne"];
const IndexSchema = z.coerce.number().int().min(0);

/** A dimension's order, as a choice. */
interface OrderOption extends DataTableChoiceOption {
  readonly sort: PivotDimension["sort"];
}

/** A comparison, as a choice. */
interface OperatorOption extends DataTableChoiceOption {
  readonly operator: GroupComparisonOperator;
}

/** What stands in for the first field when there is none. */
const NO_FIELD: PivotFieldOption = { id: "", label: "" };

/** The name of a field among `options`, or its id. */
function nameOf(options: readonly PivotFieldOption[], id: string): string {
  return mapValue(new Map(options.map((option) => [option.id, option.label])), id, id);
}

/** The choice at the index a select value holds, if there is one. */
function choiceAt(choices: readonly AggregateChoice[], text: string): AggregateChoice | undefined {
  return choices.at(IndexSchema.catch(choices.length).parse(text));
}

/** `items` with the item at `from` moved to `to`. */
function moved<TItem>(items: readonly TItem[], from: number, to: number): TItem[] {
  const without = items.filter((_, index) => index !== from);
  return [...without.slice(0, to), ...items.slice(from, from + 1), ...without.slice(to)];
}

/** The select value of a dimension's order. */
function orderValue(dimension: PivotDimension, choices: readonly AggregateChoice[]): string {
  const { sort } = dimension;
  if (sort.by !== "value") {
    return sort.by === "key" && sort.direction === "desc" ? "key-desc" : "key-asc";
  }
  const index = choices.findIndex((choice) => choice.value === sort.value && choice.aggregator === sort.aggregator);
  return index < 0 ? "key-asc" : `value-${String(index)}-${sort.direction}`;
}

/** The orders a dimension offers: by name either way, then by each aggregate, largest first, then smallest first. */
function orderOptions(
  choices: readonly AggregateChoice[],
  labels: PivotLabels,
  aggregateLabel: (valueId: string, aggregator: string) => string,
): readonly OrderOption[] {
  return [
    { value: "key-asc", label: labels.keyAscending, sort: { by: "key", direction: "asc", nulls: "last" } },
    { value: "key-desc", label: labels.keyDescending, sort: { by: "key", direction: "desc", nulls: "last" } },
    ...choices.flatMap((choice: AggregateChoice, at: number): readonly OrderOption[] => {
      const aggregate = aggregateLabel(choice.value, choice.aggregator);
      return [
        {
          value: `value-${String(at)}-desc`,
          label: labels.valueDescending(aggregate),
          sort: { by: "value", value: choice.value, aggregator: choice.aggregator, direction: "desc" },
        },
        {
          value: `value-${String(at)}-asc`,
          label: labels.valueAscending(aggregate),
          sort: { by: "value", value: choice.value, aggregator: choice.aggregator, direction: "asc" },
        },
      ];
    }),
  ];
}

/** One axis's dimension list: the fields in order, each with its order, and a select to add one. */
function DimensionList({
  axis,
  props,
  choices,
}: {
  readonly axis: "rows" | "columns";
  readonly props: DataTablePivotPanelProps;
  readonly choices: readonly AggregateChoice[];
}): React.JSX.Element {
  const { pivot, onPivotChange, dimensions, labels, aggregateLabel } = props;
  const list = pivot[axis];
  const addId = React.useId();
  const orderId = React.useId();
  const used = new Set([...pivot.rows, ...pivot.columns].map((dimension) => dimension.field));
  const available = dimensions.filter((option) => !used.has(option.id));
  const full = pivot.rows.length + pivot.columns.length >= PIVOT_LIMITS.maxDimensions;
  /** The pivot with this axis's list replaced; collapsed groups of the axis are opened, as their ids change. */
  const change = (next: readonly PivotDimension[]): void =>
    onPivotChange({ ...pivot, [axis]: next, collapsed: { ...pivot.collapsed, [axis]: [] } });
  const title = axis === "rows" ? labels.rows : labels.columns;
  const orders = orderOptions(choices, labels, aggregateLabel);
  return (
    <section className="flex flex-col gap-2" aria-label={title} data-slot={`data-table-pivot-${axis}`}>
      <h3 className="text-sm font-medium">{title}</h3>
      {list.length === 0 ? (
        <p className="text-sm text-muted-foreground">{labels.noDimensions}</p>
      ) : (
        <ol className="flex flex-col gap-2">
          {list.map((dimension, index) => {
            const name = nameOf(dimensions, dimension.field);
            return (
              <li key={dimension.field} className="flex flex-col gap-1">
                <span className="flex items-center gap-1">
                  <span className="min-w-0 flex-1 truncate">{`${String(index + 1)}. ${name}`}</span>
                  <Button
                    variant="ghost"
                    size="icon-xs"
                    aria-label={labels.moveEarlier(name)}
                    disabled={index === 0}
                    onClick={() => change(moved(list, index, index - 1))}
                  >
                    <ArrowUp aria-hidden="true" />
                  </Button>
                  <Button
                    variant="ghost"
                    size="icon-xs"
                    aria-label={labels.moveLater(name)}
                    disabled={index === list.length - 1}
                    onClick={() => change(moved(list, index, index + 1))}
                  >
                    <ArrowDown aria-hidden="true" />
                  </Button>
                  <Button
                    variant="ghost"
                    size="icon-xs"
                    aria-label={labels.remove(name)}
                    onClick={() => change(list.filter((_, other) => other !== index))}
                  >
                    <X aria-hidden="true" />
                  </Button>
                </span>
                <label htmlFor={`${orderId}-${String(index)}`} className="sr-only">
                  {labels.order(name)}
                </label>
                <DataTableChoice<OrderOption>
                  id={`${orderId}-${String(index)}`}
                  className="w-full"
                  value={orderValue(dimension, choices)}
                  options={orders}
                  onPick={(option: OrderOption): void =>
                    change(list.map((other, at) => (at === index ? { ...other, sort: option.sort } : other)))
                  }
                />
              </li>
            );
          })}
        </ol>
      )}
      {available.length > 0 && !full ? (
        <span className="flex flex-col gap-1">
          <label htmlFor={addId} className="text-xs text-muted-foreground">
            {`${labels.addDimension} (${title})`}
          </label>
          <DataTableChoice
            id={addId}
            className="w-full"
            value={null}
            placeholder={labels.choose}
            options={available.map((option): DataTableChoiceOption => ({ value: option.id, label: option.label }))}
            onPick={(option: DataTableChoiceOption): void =>
              change([...list, { field: option.value, sort: { by: "key", direction: "asc", nulls: "last" }, ensureKeys: [] }])
            }
          />
        </span>
      ) : null}
    </section>
  );
}

/** The values: each aggregate with a remove button, and a field and an aggregation to add one. */
function ValueList({ props }: { readonly props: DataTablePivotPanelProps }): React.JSX.Element {
  const { pivot, onPivotChange, values, aggregators, aggregatorLabel, aggregateLabel, labels } = props;
  const [field, setField] = React.useState("");
  const [aggregator, setAggregator] = React.useState("");
  const ids = { field: React.useId(), aggregator: React.useId() };
  const chosenField = field === "" ? itemAt(values, 0, NO_FIELD).id : field;
  const chosenAggregator = aggregator === "" ? itemAt(aggregators, 0, "") : aggregator;

  /** Adds the aggregation to the field's value, or a value for the field. */
  const add = (): void => {
    const existing = pivot.values.find((value) => value.id === chosenField);
    const next: PivotValue[] =
      existing === undefined
        ? [...pivot.values, { id: chosenField, field: chosenField, aggregations: [chosenAggregator], percentOf: "grand" }]
        : pivot.values.map((value) =>
            value.id === chosenField && !value.aggregations.includes(chosenAggregator)
              ? { ...value, aggregations: [...value.aggregations, chosenAggregator] }
              : value,
          );
    onPivotChange({ ...pivot, values: next.slice(0, PIVOT_LIMITS.maxValues) });
  };
  /** Removes one aggregation, and the value with its last; sorts and filters on it go too. */
  const remove = (valueId: string, removed: string): void => {
    const next = pivot.values.flatMap((value): PivotValue[] => {
      if (value.id !== valueId) {
        return [value];
      }
      const aggregations = value.aggregations.filter((item) => item !== removed);
      return aggregations.length === 0 ? [] : [{ ...value, aggregations }];
    });
    const uses = (value: string, aggregatorId: string): boolean => value === valueId && aggregatorId === removed;
    const keyed = (dimension: PivotDimension): PivotDimension =>
      dimension.sort.by === "value" && uses(dimension.sort.value, dimension.sort.aggregator)
        ? { ...dimension, sort: { by: "key", direction: "asc", nulls: "last" } }
        : dimension;
    onPivotChange({
      ...pivot,
      values: next,
      rows: pivot.rows.map(keyed),
      columns: pivot.columns.map(keyed),
      valueFilters: pivot.valueFilters.filter((filter) => !uses(filter.value, filter.aggregator)),
    });
  };

  return (
    <section className="flex flex-col gap-2" aria-label={labels.values} data-slot="data-table-pivot-values">
      <h3 className="text-sm font-medium">{labels.values}</h3>
      {pivot.values.length === 0 ? (
        <p className="text-sm text-muted-foreground">{labels.noValues}</p>
      ) : (
        <ul className="flex flex-col gap-1">
          {pivot.values.flatMap((value) =>
            value.aggregations.map((item) => {
              const name = aggregateLabel(value.id, item);
              return (
                <li key={`${value.id}-${item}`} className="flex items-center justify-between gap-2 text-sm">
                  <span>{name}</span>
                  <Button variant="ghost" size="icon-xs" aria-label={labels.remove(name)} onClick={() => remove(value.id, item)}>
                    <X aria-hidden="true" />
                  </Button>
                </li>
              );
            }),
          )}
        </ul>
      )}
      <span className="flex gap-2">
        <span className="flex min-w-0 flex-1 flex-col gap-1">
          <label htmlFor={ids.field} className="text-xs text-muted-foreground">
            {labels.valueField}
          </label>
          <DataTableChoice
            id={ids.field}
            className="w-full"
            value={chosenField}
            options={values.map((option): DataTableChoiceOption => ({ value: option.id, label: option.label }))}
            onPick={(option: DataTableChoiceOption): void => setField(option.value)}
          />
        </span>
        <span className="flex min-w-0 flex-1 flex-col gap-1">
          <label htmlFor={ids.aggregator} className="text-xs text-muted-foreground">
            {labels.valueAggregator}
          </label>
          <DataTableChoice
            id={ids.aggregator}
            className="w-full"
            value={chosenAggregator}
            options={aggregators.map((item): DataTableChoiceOption => ({ value: item, label: aggregatorLabel(item) }))}
            onPick={(option: DataTableChoiceOption): void => setAggregator(option.value)}
          />
        </span>
      </span>
      <Button size="sm" variant="outline" onClick={add} disabled={chosenField === "" || chosenAggregator === ""}>
        {labels.addValue}
      </Button>
    </section>
  );
}

/** The totals: one checkbox each for row totals, column totals and the grand total. */
function TotalsList({ props }: { readonly props: DataTablePivotPanelProps }): React.JSX.Element {
  const { pivot, onPivotChange, labels } = props;
  const items: readonly (readonly ["rows" | "columns" | "grand", string])[] = [
    ["rows", labels.rowTotals],
    ["columns", labels.columnTotals],
    ["grand", labels.grandTotal],
  ];
  return (
    <fieldset className="flex flex-col gap-2" data-slot="data-table-pivot-totals">
      <legend className="mb-1 text-sm font-medium">{labels.totals}</legend>
      {items.map(([key, label]) => (
        <label key={key} className="flex items-center gap-2 text-sm">
          <Checkbox
            checked={pivot.totals[key]}
            onCheckedChange={(checked: boolean) => onPivotChange({ ...pivot, totals: { ...pivot.totals, [key]: checked } })}
          />
          {label}
        </label>
      ))}
    </fieldset>
  );
}

/** The value filters: the list, and a form that adds one with a validated number. */
function ValueFilters({
  props,
  choices,
}: {
  readonly props: DataTablePivotPanelProps;
  readonly choices: readonly AggregateChoice[];
}): React.JSX.Element {
  const { pivot, onPivotChange, labels, aggregateLabel } = props;
  const [choice, setChoice] = React.useState("0");
  const [operator, setOperator] = React.useState<GroupComparisonOperator>("gt");
  const [operand, setOperand] = React.useState("");
  const [invalid, setInvalid] = React.useState(false);
  const ids = { choice: React.useId(), operator: React.useId(), operand: React.useId(), error: React.useId() };
  /** A filter's text, such as "Sum of Amount > 100". */
  const textOf = (filter: PivotValueFilter): string =>
    `${aggregateLabel(filter.value, filter.aggregator)} ${labels.operators[filter.operator]} ${filter.operand.toString()}`;

  /** Adds the filter when the operand is a number. */
  const add = (event: React.FormEvent<HTMLFormElement>): void => {
    event.preventDefault();
    const chosen = choiceAt(choices, choice);
    const parsed = GridDecimal.parse(operand.trim());
    if (chosen === undefined || !parsed.ok) {
      setInvalid(true);
      return;
    }
    setInvalid(false);
    setOperand("");
    const filter: PivotValueFilter = { value: chosen.value, aggregator: chosen.aggregator, operator, operand: parsed.value };
    onPivotChange({ ...pivot, valueFilters: [...pivot.valueFilters, filter].slice(-PIVOT_LIMITS.maxFilters) });
  };

  return (
    <section className="flex flex-col gap-2" aria-label={labels.valueFilters} data-slot="data-table-pivot-value-filters">
      <h3 className="text-sm font-medium">{labels.valueFilters}</h3>
      {pivot.valueFilters.length === 0 ? (
        <p className="text-sm text-muted-foreground">{labels.noValueFilters}</p>
      ) : (
        <ul className="flex flex-col gap-1">
          {pivot.valueFilters.map((filter, index) => {
            const text = textOf(filter);
            return (
              <li key={`${text}-${String(index)}`} className="flex items-center justify-between gap-2 text-sm">
                <span>{text}</span>
                <Button
                  variant="ghost"
                  size="icon-xs"
                  aria-label={labels.removeFilter(text)}
                  onClick={() =>
                    onPivotChange({ ...pivot, valueFilters: pivot.valueFilters.filter((_, other) => other !== index) })
                  }
                >
                  <X aria-hidden="true" />
                </Button>
              </li>
            );
          })}
        </ul>
      )}
      <form className="flex flex-col gap-2" onSubmit={add}>
        <label htmlFor={ids.choice} className="text-xs text-muted-foreground">
          {labels.filterAggregate}
        </label>
        <DataTableChoice
          id={ids.choice}
          className="w-full"
          value={choice}
          options={choices.map((item, index): DataTableChoiceOption => ({
            value: String(index),
            label: aggregateLabel(item.value, item.aggregator),
          }))}
          onPick={(option: DataTableChoiceOption): void => setChoice(option.value)}
        />
        <span className="flex gap-2">
          <span className="flex w-20 flex-col gap-1">
            <label htmlFor={ids.operator} className="text-xs text-muted-foreground">
              {labels.filterOperator}
            </label>
            <DataTableChoice<OperatorOption>
              id={ids.operator}
              className="w-full"
              value={operator}
              options={OPERATORS.map((item: GroupComparisonOperator): OperatorOption => ({
                value: item,
                label: labels.operators[item],
                operator: item,
              }))}
              onPick={(option: OperatorOption): void => setOperator(option.operator)}
            />
          </span>
          <span className="flex min-w-0 flex-1 flex-col gap-1">
            <label htmlFor={ids.operand} className="text-xs text-muted-foreground">
              {labels.filterValue}
            </label>
            <Input
              id={ids.operand}
              inputMode="decimal"
              value={operand}
              aria-invalid={invalid ? true : undefined}
              aria-describedby={invalid ? ids.error : undefined}
              onChange={(event: React.ChangeEvent<HTMLInputElement>) => setOperand(event.target.value)}
            />
          </span>
        </span>
        {invalid ? (
          <p id={ids.error} className="text-xs text-destructive-foreground">
            {labels.invalidFilterValue}
          </p>
        ) : null}
        <Button type="submit" size="sm" variant="outline">
          {labels.addFilter}
        </Button>
      </form>
    </section>
  );
}

/** The pivot settings, in a panel. */
export function DataTablePivotPanel(props: DataTablePivotPanelProps): React.JSX.Element {
  const choices: AggregateChoice[] = props.pivot.values.flatMap((value) =>
    value.aggregations.map((aggregator) => ({ value: value.id, aggregator })),
  );
  return (
    <Popover>
      <PopoverTrigger
        render={
          <Button variant="outline" size="sm" data-slot="data-table-pivot-settings">
            <Settings2 aria-hidden="true" />
            {props.labels.settings}
          </Button>
        }
      />
      <PopoverContent align="start" className="flex max-h-[70vh] w-80 flex-col gap-4 overflow-y-auto">
        <PopoverTitle className="sr-only">{props.labels.settings}</PopoverTitle>
        <DimensionList axis="rows" props={props} choices={choices} />
        <DimensionList axis="columns" props={props} choices={choices} />
        <ValueList props={props} />
        <TotalsList props={props} />
        {choices.length > 0 ? <ValueFilters props={props} choices={choices} /> : null}
      </PopoverContent>
    </Popover>
  );
}
