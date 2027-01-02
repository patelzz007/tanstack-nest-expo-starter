"use client";

// A column filter that picks ANY NUMBER of options from a searchable list (spec §5.3). Controlled: the grid holds the
// value. Moved from the old DataTable's toolbar filter (removed in plan 13.6) with its look
// kept: the trigger names up to two choices and counts beyond that, and each option is a pressed toggle.

import { Badge } from "@repo/ui/components/badge";
import { Button } from "@repo/ui/components/button";
import { Input } from "@repo/ui/components/input";
import { Popover, PopoverContent, PopoverTrigger } from "@repo/ui/components/popover";
import { Separator } from "@repo/ui/components/separator";
import type { GridFilterOption } from "@repo/ui/internal/data-grid/features/filtering/filtering";
import { DEFAULT_FILTERING_LABELS } from "@repo/ui/internal/data-grid/features/filtering/filtering-labels";
import { cn } from "@repo/ui/lib/utils";
import { cva } from "class-variance-authority";
import { CheckIcon, CirclePlusIcon } from "lucide-react";
import * as React from "react";

/** Up to this many chosen options are named on the trigger; more collapse into a count. */
const MAX_NAMED_CHOICES = 2;

/** The options whose label contains the search text, ignoring case. */
export function searchGridFilterOptions(options: readonly GridFilterOption[], query: string): readonly GridFilterOption[] {
  const needle = query.toLowerCase();
  return options.filter((option: GridFilterOption): boolean => option.label.toLowerCase().includes(needle));
}

/** The choices after one option is toggled. */
export function toggleGridFilterChoice(chosen: readonly string[], value: string): readonly string[] {
  return chosen.includes(value) ? chosen.filter((choice: string): boolean => choice !== value) : [...chosen, value];
}

const optionRowVariants = cva(
  "relative flex w-full cursor-pointer items-center gap-2 rounded-sm px-2 py-1.5 text-start text-sm outline-hidden select-none hover:bg-foreground/10 focus-visible:bg-foreground/10",
  {
    variants: { state: { default: "", selected: "font-medium" } },
    defaultVariants: { state: "default" },
  },
);

const optionCheckVariants = cva("flex size-4 shrink-0 items-center justify-center rounded-sm border border-primary", {
  variants: { state: { default: "opacity-50 [&_svg]:invisible", selected: "bg-primary text-primary-foreground" } },
  defaultVariants: { state: "default" },
});

/** The copy of `DataTableMultiSelectFilter`. */
export interface DataTableMultiSelectFilterLabels {
  /** The trigger's badge when more choices are picked than it names. */
  readonly selected: (count: number) => string;
  /** The list when the search matches no option. */
  readonly noOptions: string;
  /** The button that removes every choice. */
  readonly clear: string;
  /**
   * The name of an option beside its count, when `faceting()` counts: "Ready (3)". Defaults to the filtering label
   * pack's `optionCount`, the wording the one-choice select uses.
   */
  readonly optionCount?: (label: string, count: number) => string;
}

/** The props of `DataTableMultiSelectFilter`. */
export interface DataTableMultiSelectFilterProps {
  readonly columnId: string;
  /** The filter's name: the trigger's text, and the search field's name. */
  readonly label: string;
  readonly options: readonly GridFilterOption[];
  /** The chosen option values. */
  readonly value: readonly string[];
  readonly labels: DataTableMultiSelectFilterLabels;
  /** How many rows have each option, by value, when `faceting()` counts them; `null` or left out shows no counts. */
  readonly counts?: ReadonlyMap<string, number> | null;
  /** Sets the column's choices; an empty list removes the filter. */
  readonly onChange: (columnId: string, value: readonly string[]) => void;
}

/** One option of the list, a toggle. */
function OptionRow(props: {
  readonly option: GridFilterOption;
  readonly selected: boolean;
  readonly count: number | undefined;
  readonly optionCount: (label: string, count: number) => string;
  readonly onToggle: (value: string) => void;
}): React.JSX.Element {
  const { option, selected, count, optionCount, onToggle } = props;
  const state = selected ? "selected" : "default";
  return (
    <button
      type="button"
      aria-pressed={selected}
      aria-label={count === undefined ? undefined : optionCount(option.label, count)}
      data-slot="data-table-filter-option"
      className={optionRowVariants({ state })}
      onClick={(): void => onToggle(option.value)}
    >
      <span aria-hidden="true" className={optionCheckVariants({ state })}>
        <CheckIcon className="size-4" />
      </span>
      {option.icon === undefined ? null : (
        <span aria-hidden="true" className="flex shrink-0 text-muted-foreground [&_svg]:size-4">
          {option.icon}
        </span>
      )}
      <span className="truncate">{option.label}</span>
      {/* The count is a word of its own, so the name holds the visible words in order (WCAG 2.5.3), not "Ready3". */}
      {count === undefined ? null : (
        <>
          {" "}
          <span className="ms-auto font-mono text-xs text-muted-foreground">{count}</span>
        </>
      )}
    </button>
  );
}

/** Any number of the options, picked from a searchable list in a popover. */
export function DataTableMultiSelectFilter(props: DataTableMultiSelectFilterProps): React.JSX.Element {
  const { columnId, label, options, value, labels, counts = null, onChange } = props;
  const [query, setQuery] = React.useState("");
  const shown = searchGridFilterOptions(options, query);
  const chosen = options.filter((option: GridFilterOption): boolean => value.includes(option.value));

  return (
    <Popover>
      <PopoverTrigger
        render={
          <Button variant="outline" size="sm" className="h-9 justify-start">
            <CirclePlusIcon aria-hidden="true" className="size-4" />
            {label}
            {value.length > 0 ? (
              <>
                <Separator orientation="vertical" className="mx-2 h-4" />
                {value.length > MAX_NAMED_CHOICES ? (
                  <Badge variant="secondary" className="px-1 font-normal">
                    {labels.selected(value.length)}
                  </Badge>
                ) : (
                  chosen.map((option: GridFilterOption): React.JSX.Element => (
                    <Badge variant="secondary" key={option.value} className="px-1 font-normal">
                      {option.label}
                    </Badge>
                  ))
                )}
              </>
            ) : null}
          </Button>
        }
      />
      <PopoverContent className="w-56 gap-0 p-0" align="start" aria-label={label}>
        <div className="p-2">
          <Input
            placeholder={label}
            aria-label={label}
            value={query}
            onChange={(event: React.ChangeEvent<HTMLInputElement>): void => setQuery(event.target.value)}
            className="h-8"
          />
        </div>
        <div className="max-h-72 overflow-y-auto">
          {shown.length === 0 ? (
            <div className="py-6 text-center text-sm text-muted-foreground">{labels.noOptions}</div>
          ) : (
            <div className="p-1">
              {shown.map((option: GridFilterOption): React.JSX.Element => (
                <OptionRow
                  key={option.value}
                  option={option}
                  selected={value.includes(option.value)}
                  count={counts?.get(option.value)}
                  optionCount={labels.optionCount ?? DEFAULT_FILTERING_LABELS.optionCount}
                  onToggle={(toggled: string): void => onChange(columnId, toggleGridFilterChoice(value, toggled))}
                />
              ))}
            </div>
          )}
          {value.length > 0 ? (
            <>
              <Separator />
              <div className="p-1">
                <button
                  type="button"
                  className={cn(optionRowVariants(), "justify-center")}
                  onClick={(): void => onChange(columnId, [])}
                >
                  {labels.clear}
                </button>
              </div>
            </>
          ) : null}
        </div>
      </PopoverContent>
    </Popover>
  );
}
