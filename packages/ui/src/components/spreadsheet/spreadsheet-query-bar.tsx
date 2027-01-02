"use client";

// The sort, filter and search of a sheet the server fills (`source`). The server does the work: each choice goes out
// in the grid query, and the sheet shows the rows that come back. The controls are the kit's own (Select, InputGroup,
// Button), never the browser's, and each is named for a screen reader. The row count says how many rows match, and
// whether the sheet holds only the first of them.

import { Button } from "@repo/ui/components/button";
import { Input } from "@repo/ui/components/input";
import { InputGroup, InputGroupAddon, InputGroupInput } from "@repo/ui/components/input-group";
import { Select, SelectContent, SelectItem, type SelectOption, SelectTrigger, SelectValue } from "@repo/ui/components/select";
import { SearchIcon } from "lucide-react";
import * as React from "react";

import type { SpreadsheetLabels } from "../../internal/data-grid/features/spreadsheet/spreadsheet-labels";
import {
  EMPTY_SPREADSHEET_QUERY,
  SPREADSHEET_NO_CHOICE,
  spreadsheetFilterColumn,
  spreadsheetFilterNeedsNumber,
  spreadsheetFilterOperators,
  spreadsheetSortValue,
  spreadsheetWithFilterColumn,
  spreadsheetWithOperator,
  spreadsheetWithSort,
  type SpreadsheetFilter,
  type SpreadsheetFilterOperator,
  type SpreadsheetQuery,
  type SpreadsheetQueryColumn,
  type SpreadsheetQueryOptions,
} from "../../internal/data-grid/features/spreadsheet/spreadsheet-query";
import type { GridSourceResult } from "../../internal/data-grid/source/use-grid-source";

/** What the bar needs. */
export interface SpreadsheetQueryBarProps {
  readonly id: string;
  readonly query: SpreadsheetQuery;
  readonly options: SpreadsheetQueryOptions;
  readonly onQueryChange: (query: SpreadsheetQuery) => void;
  /** How the rows came: loading, updating, failed or shown. */
  readonly page: Pick<GridSourceResult<string>, "status" | "error" | "total" | "retry">;
  readonly shown: number;
  readonly labels: SpreadsheetLabels;
}

const DIRECTIONS: readonly ("asc" | "desc")[] = ["asc", "desc"];

/** The sort menu's choices: the sheet's order, then each column both ways. */
function sortItems(columns: readonly SpreadsheetQueryColumn[], labels: SpreadsheetLabels): readonly SelectOption<string>[] {
  return [
    { value: SPREADSHEET_NO_CHOICE, label: labels.sheetOrder },
    ...columns.flatMap((column: SpreadsheetQueryColumn): readonly SelectOption<string>[] =>
      DIRECTIONS.map((direction: "asc" | "desc"): SelectOption<string> => ({
        value: spreadsheetSortValue({ columnId: column.columnId, direction }),
        label: labels.sortChoice(column.header, direction, column.kind === "number"),
      })),
    ),
  ];
}

/** One of the kit's selects with a visible name in front of its choice. */
function NamedSelect(props: {
  readonly id: string;
  readonly name: string;
  readonly value: string;
  readonly items: readonly SelectOption<string>[];
  readonly onValueChange: (value: string | null) => void;
}): React.JSX.Element {
  const { id, name, value, items, onValueChange } = props;
  return (
    // No live region of its own: the row count says what the choice changed.
    <Select<string> value={value} items={items} announce={false} onValueChange={onValueChange}>
      <SelectTrigger size="sm" fullWidth={false} className="min-w-40" aria-labelledby={id}>
        <span id={id} className="flex min-w-0 items-center gap-1.5">
          <span className="shrink-0 text-muted-foreground">{name}:</span>
          <SelectValue className="truncate font-medium" />
        </span>
      </SelectTrigger>
      <SelectContent>
        {items.map((item: SelectOption<string>): React.JSX.Element => (
          <SelectItem key={item.value} value={item.value}>
            {item.label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}

/** What the row count says while the rows come, fail or show. */
function RowCount(props: Pick<SpreadsheetQueryBarProps, "page" | "shown" | "labels">): React.JSX.Element {
  const { page, shown, labels } = props;
  if (page.status === "error") {
    return (
      <span className="flex items-center gap-2 text-destructive">
        {labels.rowsFailed(page.error)}
        <Button variant="outline" size="xs" onClick={page.retry}>
          {labels.retry}
        </Button>
      </span>
    );
  }
  if (page.status === "ready") return <span>{labels.rowsShown(shown, page.total)}</span>;
  // Idle never shows here: every sheet has a source, which is asked at once.
  return <span>{page.status === "refreshing" ? labels.rowsUpdating : labels.rowsLoading}</span>;
}

/** The filter's test and the words it tests for, once a column is picked. */
function FilterTest(props: {
  readonly id: string;
  readonly query: SpreadsheetQuery;
  readonly filter: SpreadsheetFilter;
  readonly column: SpreadsheetQueryColumn;
  readonly options: SpreadsheetQueryOptions;
  readonly onQueryChange: (query: SpreadsheetQuery) => void;
  readonly labels: SpreadsheetLabels;
}): React.JSX.Element {
  const { id, query, filter, column, options, onQueryChange, labels } = props;
  const needsNumber = spreadsheetFilterNeedsNumber(query, options.filterable);
  const hint = `${id}-needs-number`;
  return (
    <>
      <NamedSelect
        id={`${id}-operator`}
        name={labels.filterOperator}
        value={filter.operator}
        items={spreadsheetFilterOperators(column.kind).map((operator: SpreadsheetFilterOperator): SelectOption<string> => ({
          value: operator,
          label: labels.operatorLabel(operator),
        }))}
        onValueChange={(value: string | null): void => onQueryChange(spreadsheetWithOperator(query, options.filterable, value))}
      />
      <Input
        aria-label={labels.filterValue}
        aria-invalid={needsNumber}
        aria-describedby={needsNumber ? hint : undefined}
        inputMode={column.kind === "number" ? "decimal" : "text"}
        autoComplete="off"
        className="h-8 w-40"
        value={filter.value}
        onChange={(event: React.ChangeEvent<HTMLInputElement>): void => {
          const { value } = event.currentTarget;
          onQueryChange({ ...query, filter: { ...filter, value } });
        }}
      />
      {needsNumber ? (
        <span id={hint} className="text-xs text-destructive">
          {labels.filterNeedsNumber}
        </span>
      ) : null}
    </>
  );
}

/** The sheet's sort, filter and search, with the count of the rows the server answered. */
export function SpreadsheetQueryBar(props: SpreadsheetQueryBarProps): React.JSX.Element {
  const { id, query, options, onQueryChange, labels } = props;
  const filterColumn = spreadsheetFilterColumn(query, options.filterable);
  const asked = query.sort !== null || query.filter !== null || query.search !== "";
  return (
    <div role="group" aria-label={labels.queryBar} className="flex flex-wrap items-center gap-2 text-sm">
      {options.search ? (
        <InputGroup role="search" aria-label={labels.search} className="w-full sm:w-56">
          <InputGroupInput
            type="search"
            aria-label={labels.search}
            placeholder={labels.search}
            autoComplete="off"
            value={query.search}
            onChange={(event: React.ChangeEvent<HTMLInputElement>): void =>
              onQueryChange({ ...query, search: event.currentTarget.value })
            }
            className="[&::-webkit-search-cancel-button]:appearance-none"
          />
          <InputGroupAddon align="inline-start">
            <SearchIcon aria-hidden />
          </InputGroupAddon>
        </InputGroup>
      ) : null}
      {options.sortable.length === 0 ? null : (
        <NamedSelect
          id={`${id}-sort`}
          name={labels.sortBy}
          value={spreadsheetSortValue(query.sort)}
          items={sortItems(options.sortable, labels)}
          onValueChange={(value: string | null): void => onQueryChange(spreadsheetWithSort(query, options.sortable, value))}
        />
      )}
      {options.filterable.length === 0 ? null : (
        <NamedSelect
          id={`${id}-filter`}
          name={labels.filterColumn}
          value={filterColumn?.columnId ?? SPREADSHEET_NO_CHOICE}
          items={[
            { value: SPREADSHEET_NO_CHOICE, label: labels.noFilter },
            ...options.filterable.map((column: SpreadsheetQueryColumn): SelectOption<string> => ({
              value: column.columnId,
              label: column.header,
            })),
          ]}
          onValueChange={(value: string | null): void =>
            onQueryChange(spreadsheetWithFilterColumn(query, options.filterable, value))
          }
        />
      )}
      {query.filter === null || filterColumn === undefined ? null : (
        <FilterTest
          id={id}
          query={query}
          filter={query.filter}
          column={filterColumn}
          options={options}
          onQueryChange={onQueryChange}
          labels={labels}
        />
      )}
      {asked ? (
        <Button variant="ghost" size="sm" onClick={(): void => onQueryChange(EMPTY_SPREADSHEET_QUERY)}>
          {labels.clearQuery}
        </Button>
      ) : null}
      <p aria-live="polite" className="ms-auto text-xs text-muted-foreground">
        <RowCount page={props.page} shown={props.shown} labels={labels} />
      </p>
    </div>
  );
}
