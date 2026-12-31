"use client";

// The group-by control (spec §5.5): a button that opens a panel where a person chooses the grouping levels, their
// order and how each orders its groups, and the group filters (`having`). It works by menu, not by drag, so every
// step is a native control a keyboard and a screen reader already know: selects to add a level and pick an order,
// buttons to move a level up or down and to remove it. The panel only proposes state; the table computes.

import { GridDecimal, GROUPING_LIMITS, type GroupComparisonOperator } from "@repo/ui-kit-logic";
import { Button } from "@repo/ui/components/button";
import { Input } from "@repo/ui/components/input";
import { NativeSelect, NativeSelectOption } from "@repo/ui/components/native-select";
import { Popover, PopoverContent, PopoverTitle, PopoverTrigger } from "@repo/ui/components/popover";
import type {
  GroupFilterState,
  GroupingLevelState,
  GroupLevelSort,
} from "@repo/ui/internal/data-grid/features/analytics/analytics-state";
import { MAX_GROUP_FILTERS } from "@repo/ui/internal/data-grid/features/analytics/analytics-state";
import type { GroupingLabels } from "@repo/ui/internal/data-grid/features/grouping/grouping-labels";
import { ArrowDown, ArrowUp, ListTree, X } from "lucide-react";
import * as React from "react";
import { z } from "zod";

/** A column a person may group by. */
export interface GroupByColumn {
  readonly id: string;
  readonly label: string;
}

/** An aggregate a level can be ordered by, or a group filter can compare. */
export interface GroupByAggregate {
  readonly column: string;
  readonly aggregator: string;
  /** Its name, such as "Sum of Amount". */
  readonly label: string;
}

/** The props of {@link DataTableGroupBy}. */
export interface DataTableGroupByProps {
  readonly columns: readonly GroupByColumn[];
  readonly aggregates: readonly GroupByAggregate[];
  readonly levels: readonly GroupingLevelState[];
  readonly onLevelsChange: (levels: readonly GroupingLevelState[]) => void;
  readonly filters: readonly GroupFilterState[];
  readonly onFiltersChange: (filters: readonly GroupFilterState[]) => void;
  readonly labels: GroupingLabels;
}

const OPERATORS: readonly GroupComparisonOperator[] = ["gt", "gte", "lt", "lte", "eq", "ne"];

const OperatorSchema = z.enum(["eq", "ne", "gt", "gte", "lt", "lte"]);

/** A whole number written in a select's value. */
const IndexSchema = z.coerce.number().int().min(0);

/** The aggregate whose index a select value holds, if there is one. */
function aggregateAt(aggregates: readonly GroupByAggregate[], text: string): GroupByAggregate | undefined {
  return aggregates.at(IndexSchema.catch(aggregates.length).parse(text));
}

/** The name of the column `id` among `columns`, or the id itself when it is not one of them. */
export function columnName(columns: readonly GroupByColumn[], id: string): string {
  return columns.find((column: GroupByColumn): boolean => column.id === id)?.label ?? id;
}

/** The select value of a level's order. */
function orderValue(sort: GroupLevelSort | undefined, aggregates: readonly GroupByAggregate[]): string {
  if (sort === undefined || sort.by === "key") {
    return `key-${sort?.direction ?? "asc"}`;
  }
  const index = aggregates.findIndex((aggregate) => aggregate.column === sort.column && aggregate.aggregator === sort.aggregator);
  return index < 0 ? "key-asc" : `aggregate-${String(index)}-${sort.direction}`;
}

/** The order a select value stands for. */
function orderOf(value: string, aggregates: readonly GroupByAggregate[]): GroupLevelSort {
  const [kind = "key", first = "asc", second = "asc"] = value.split("-");
  if (kind === "key") {
    return { by: "key", direction: first === "desc" ? "desc" : "asc" };
  }
  const aggregate = aggregateAt(aggregates, first);
  return aggregate === undefined
    ? { by: "key", direction: "asc" }
    : {
        by: "aggregate",
        column: aggregate.column,
        aggregator: aggregate.aggregator,
        direction: second === "desc" ? "desc" : "asc",
      };
}

/** `items` with the item at `from` moved to `to` (the buttons that call it are disabled at either end). */
function moved<TItem>(items: readonly TItem[], from: number, to: number): readonly TItem[] {
  const without = items.filter((_, index) => index !== from);
  return [...without.slice(0, to), ...items.slice(from, from + 1), ...without.slice(to)];
}

/** The text of one group filter, such as "Sum of Amount > 100". */
function filterText(filter: GroupFilterState, aggregates: readonly GroupByAggregate[], labels: GroupingLabels): string {
  const aggregate = aggregates.find((item) => item.column === filter.column && item.aggregator === filter.aggregator);
  return `${aggregate?.label ?? `${filter.aggregator} ${filter.column}`} ${labels.operators[filter.operator]} ${filter.value}`;
}

/** One level of the list: its name, its order, and the buttons that move and remove it. */
function LevelItem({
  level,
  index,
  props,
}: {
  readonly level: GroupingLevelState;
  readonly index: number;
  readonly props: DataTableGroupByProps;
}): React.JSX.Element {
  const { columns, aggregates, levels, onLevelsChange, labels } = props;
  const label = columnName(columns, level.column);
  const orderId = React.useId();
  return (
    <li data-slot="data-table-group-level" data-column-id={level.column} className="flex flex-col gap-1.5">
      <span className="flex items-center gap-1">
        <span className="min-w-0 flex-1 truncate font-medium">{`${String(index + 1)}. ${label}`}</span>
        <Button
          variant="ghost"
          size="icon-xs"
          aria-label={labels.moveEarlier(label)}
          disabled={index === 0}
          onClick={() => onLevelsChange(moved(levels, index, index - 1))}
        >
          <ArrowUp aria-hidden="true" />
        </Button>
        <Button
          variant="ghost"
          size="icon-xs"
          aria-label={labels.moveLater(label)}
          disabled={index === levels.length - 1}
          onClick={() => onLevelsChange(moved(levels, index, index + 1))}
        >
          <ArrowDown aria-hidden="true" />
        </Button>
        <Button
          variant="ghost"
          size="icon-xs"
          aria-label={labels.removeLevel(label)}
          onClick={() => onLevelsChange(levels.filter((_, other) => other !== index))}
        >
          <X aria-hidden="true" />
        </Button>
      </span>
      <label htmlFor={orderId} className="sr-only">
        {labels.levelOrder(label)}
      </label>
      <NativeSelect
        id={orderId}
        size="sm"
        className="w-full"
        value={orderValue(level.sort, aggregates)}
        onChange={(event: React.ChangeEvent<HTMLSelectElement>) =>
          onLevelsChange(
            levels.map((other, at) =>
              at === index ? { column: other.column, sort: orderOf(event.target.value, aggregates) } : other,
            ),
          )
        }
      >
        <NativeSelectOption value="key-asc">{labels.keyAscending}</NativeSelectOption>
        <NativeSelectOption value="key-desc">{labels.keyDescending}</NativeSelectOption>
        {aggregates.flatMap((aggregate, at) => [
          <NativeSelectOption key={`${String(at)}-desc`} value={`aggregate-${String(at)}-desc`}>
            {labels.aggregateDescending(aggregate.label)}
          </NativeSelectOption>,
          <NativeSelectOption key={`${String(at)}-asc`} value={`aggregate-${String(at)}-asc`}>
            {labels.aggregateAscending(aggregate.label)}
          </NativeSelectOption>,
        ])}
      </NativeSelect>
    </li>
  );
}

/** The form that adds a group filter: an aggregate, a comparison, a number and, with several levels, the level. */
function FilterForm({ props }: { readonly props: DataTableGroupByProps }): React.JSX.Element {
  const { aggregates, levels, filters, onFiltersChange, labels, columns } = props;
  const [aggregate, setAggregate] = React.useState("0");
  const [operator, setOperator] = React.useState<GroupComparisonOperator>("gt");
  const [value, setValue] = React.useState("");
  // Empty means the deepest level, whatever the levels become while the panel is open.
  const [depth, setDepth] = React.useState("");
  const [invalid, setInvalid] = React.useState(false);
  const ids = {
    aggregate: React.useId(),
    operator: React.useId(),
    value: React.useId(),
    level: React.useId(),
    error: React.useId(),
  };

  /** Adds the filter when the value is a number; says why not otherwise. */
  const add = (event: React.FormEvent<HTMLFormElement>): void => {
    event.preventDefault();
    const chosen = aggregateAt(aggregates, aggregate);
    // A level chosen before the levels shrank filters the deepest level instead.
    const level = depth === "" ? undefined : Number(depth);
    if (chosen === undefined || !GridDecimal.parse(value.trim()).ok) {
      setInvalid(true);
      return;
    }
    setInvalid(false);
    setValue("");
    const filter: GroupFilterState = {
      id: `filter-${String(Date.now())}-${String(filters.length)}`,
      column: chosen.column,
      aggregator: chosen.aggregator,
      operator,
      value: value.trim(),
      depth: level !== undefined && level < levels.length ? level : undefined,
    };
    onFiltersChange([...filters, filter].slice(-MAX_GROUP_FILTERS));
  };

  return (
    <form className="flex flex-col gap-2" onSubmit={add} data-slot="data-table-group-filter-form">
      <label htmlFor={ids.aggregate} className="text-xs text-muted-foreground">
        {labels.filterAggregate}
      </label>
      <NativeSelect
        id={ids.aggregate}
        size="sm"
        className="w-full"
        value={aggregate}
        onChange={(event) => setAggregate(event.target.value)}
      >
        {aggregates.map((item, index) => (
          <NativeSelectOption key={`${item.column}-${item.aggregator}`} value={String(index)}>
            {item.label}
          </NativeSelectOption>
        ))}
      </NativeSelect>
      <span className="flex gap-2">
        <span className="flex w-20 flex-col gap-1">
          <label htmlFor={ids.operator} className="text-xs text-muted-foreground">
            {labels.filterOperator}
          </label>
          <NativeSelect
            id={ids.operator}
            size="sm"
            className="w-full"
            value={operator}
            onChange={(event) => setOperator(OperatorSchema.catch("gt").parse(event.target.value))}
          >
            {OPERATORS.map((item) => (
              <NativeSelectOption key={item} value={item}>
                {labels.operators[item]}
              </NativeSelectOption>
            ))}
          </NativeSelect>
        </span>
        <span className="flex min-w-0 flex-1 flex-col gap-1">
          <label htmlFor={ids.value} className="text-xs text-muted-foreground">
            {labels.filterValue}
          </label>
          <Input
            id={ids.value}
            inputMode="decimal"
            value={value}
            aria-invalid={invalid ? true : undefined}
            aria-describedby={invalid ? ids.error : undefined}
            onChange={(event: React.ChangeEvent<HTMLInputElement>) => setValue(event.target.value)}
          />
        </span>
      </span>
      {levels.length > 1 ? (
        <>
          <label htmlFor={ids.level} className="text-xs text-muted-foreground">
            {labels.filterLevel}
          </label>
          <NativeSelect
            id={ids.level}
            size="sm"
            className="w-full"
            value={depth === "" ? String(levels.length - 1) : depth}
            onChange={(event) => setDepth(event.target.value)}
          >
            {levels.map((level, index) => (
              <NativeSelectOption key={level.column} value={String(index)}>
                {columnName(columns, level.column)}
              </NativeSelectOption>
            ))}
          </NativeSelect>
        </>
      ) : null}
      {invalid ? (
        <p id={ids.error} className="text-xs text-destructive-foreground">
          {labels.invalidFilterValue}
        </p>
      ) : null}
      <Button type="submit" size="sm" variant="outline">
        {labels.addFilter}
      </Button>
    </form>
  );
}

/** The group-by control: the grouping levels, their order and the group filters, in a panel. */
export function DataTableGroupBy(props: DataTableGroupByProps): React.JSX.Element {
  const { columns, aggregates, levels, onLevelsChange, filters, onFiltersChange, labels } = props;
  const addId = React.useId();
  const used = new Set(levels.map((level) => level.column));
  const available = columns.filter((column) => !used.has(column.id));
  const names = levels.map((level) => columnName(columns, level.column));
  return (
    <Popover>
      <PopoverTrigger
        render={
          <Button variant="outline" size="sm" data-slot="data-table-group-by">
            <ListTree aria-hidden="true" />
            {levels.length === 0 ? labels.groupBy : labels.groupedBy(names)}
          </Button>
        }
      />
      <PopoverContent align="start" className="w-80">
        <PopoverTitle className="text-sm font-medium">{labels.levels}</PopoverTitle>
        {levels.length === 0 ? (
          <p className="text-sm text-muted-foreground">{labels.noLevels}</p>
        ) : (
          <ol className="flex flex-col gap-3" aria-label={labels.levels}>
            {levels.map((level, index) => (
              <LevelItem key={level.column} level={level} index={index} props={props} />
            ))}
          </ol>
        )}
        {available.length > 0 && levels.length < GROUPING_LIMITS.maxLevels ? (
          <span className="flex flex-col gap-1">
            <label htmlFor={addId} className="text-xs text-muted-foreground">
              {labels.addLevel}
            </label>
            <NativeSelect
              id={addId}
              size="sm"
              className="w-full"
              value=""
              onChange={(event: React.ChangeEvent<HTMLSelectElement>) =>
                onLevelsChange([...levels, { column: event.target.value }])
              }
            >
              <NativeSelectOption value="" disabled>
                {labels.choose}
              </NativeSelectOption>
              {available.map((column) => (
                <NativeSelectOption key={column.id} value={column.id}>
                  {column.label}
                </NativeSelectOption>
              ))}
            </NativeSelect>
          </span>
        ) : null}
        {aggregates.length > 0 && levels.length > 0 ? (
          <section className="flex flex-col gap-2 border-t pt-3" aria-label={labels.groupFilters}>
            <h3 className="text-sm font-medium">{labels.groupFilters}</h3>
            {filters.length === 0 ? (
              <p className="text-sm text-muted-foreground">{labels.noGroupFilters}</p>
            ) : (
              <ul className="flex flex-col gap-1">
                {filters.map((filter) => {
                  const text = filterText(filter, aggregates, labels);
                  return (
                    <li
                      key={filter.id}
                      className="flex items-center justify-between gap-2 text-sm"
                      data-slot="data-table-group-filter"
                    >
                      <span>{text}</span>
                      <Button
                        variant="ghost"
                        size="icon-xs"
                        aria-label={labels.removeFilter(text)}
                        onClick={() => onFiltersChange(filters.filter((other) => other.id !== filter.id))}
                      >
                        <X aria-hidden="true" />
                      </Button>
                    </li>
                  );
                })}
              </ul>
            )}
            <FilterForm props={props} />
          </section>
        ) : null}
      </PopoverContent>
    </Popover>
  );
}
