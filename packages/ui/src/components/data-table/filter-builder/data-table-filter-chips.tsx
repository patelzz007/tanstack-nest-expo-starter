"use client";

// The row of filter chips (#51, FIL-015): what the grid is filtered by, one chip per condition and one for the
// search, each with a button that removes just it, and Clear all once there are two or more. Values read in the
// viewer's locale; days and instants in the viewer's zone. Removing a chip moves focus to the next one (or the one
// before, or Clear all's place), so a keyboard user is not dropped at the top of the page.

import type { GridFilterGroup } from "@repo/contracts";
import { LocalDateSchema, startOfLocalDateInTimeZone } from "@repo/ui-kit-logic";
import { Button } from "@repo/ui/components/button";
import {
  type FilterChip,
  type FilterChipValue,
  type FilterConditionChip,
  filterChipsOf,
  filterWithoutChip,
} from "@repo/ui/internal/data-grid/features/filter-builder/filter-chips";
import {
  type FilterChipsLabels,
  resolveFilterChipsLabels,
} from "@repo/ui/internal/data-grid/features/filter-builder/filter-chips-labels";
import type { FilterBuilderField } from "@repo/ui/internal/data-grid/features/filter-builder/filter-draft";
import { cn } from "@repo/ui/lib/utils";
import { XIcon } from "lucide-react";
import * as React from "react";

import { ENTRANCE_POP, useEntrance } from "../motion/use-entrance";

/** The props of `DataTableFilterChips`. */
export interface DataTableFilterChipsProps {
  readonly fields: readonly FilterBuilderField[];
  readonly filter: GridFilterGroup | null;
  readonly search: string;
  /** The viewer's locale, for numbers and days. */
  readonly locale: string;
  /** The viewer's IANA zone, for day filters and instants. */
  readonly timeZone: string;
  /** Called with the filter less a removed condition, or `null` on Clear all; leave it out when `onRemoveCondition` and `onClearAll` are given. */
  readonly onFilterChange?: ((filter: GridFilterGroup | null) => void) | undefined;
  readonly onSearchChange: (search: string) => void;
  /** Removes one condition's chip, in place of `onFilterChange` with the filter without it; for chips over several sources. */
  readonly onRemoveCondition?: ((chip: FilterConditionChip) => void) | undefined;
  /** Clears everything, in place of `onFilterChange(null)` and `onSearchChange("")`. */
  readonly onClearAll?: (() => void) | undefined;
  readonly labels?: Partial<FilterChipsLabels> | undefined;
}

/** One chip's item, which fades in when the chip is added (never when it is drawn with the page). */
function ChipItem({ children }: { readonly children: React.ReactNode }): React.JSX.Element {
  const entrance = useEntrance(ENTRANCE_POP);
  return (
    <li
      data-slot="filter-chip"
      className={cn(
        "inline-flex h-7 max-w-full items-center gap-1 rounded-full border border-border bg-muted ps-3 pe-1 text-xs text-foreground",
        entrance,
      )}
    >
      {children}
    </li>
  );
}

/** The formatters of one locale and zone. */
interface Formats {
  readonly number: Intl.NumberFormat;
  readonly day: Intl.DateTimeFormat;
  readonly instant: Intl.DateTimeFormat;
}

/** A chip value as text. */
function valueText(value: FilterChipValue, formats: Formats, labels: FilterChipsLabels): string {
  switch (value.kind) {
    case "text":
      return labels.text(value.text);
    case "number":
      return formats.number.format(value.value);
    case "boolean":
      return value.value ? labels.yes : labels.no;
    case "day": {
      const parsed = LocalDateSchema.safeParse(value.day);
      return parsed.success ? formats.day.format(startOfLocalDateInTimeZone(parsed.data, "UTC")) : value.day;
    }
    case "instant":
      return formats.instant.format(value.value);
    case "option":
      return value.label;
  }
}

/** A condition chip as one line of text, such as "Estimate is between 1 and 5". */
function conditionText(chip: FilterConditionChip, formats: Formats, labels: FilterChipsLabels): string {
  const texts = chip.values.map((value: FilterChipValue): string => valueText(value, formats, labels));
  const operator = labels.operatorName(chip.operator, chip.fieldKind ?? "text");
  const [from = "", to = ""] = texts;
  const operands =
    chip.operator === "between" || chip.operator === "days"
      ? labels.range(from, to)
      : chip.operator === "in" || chip.operator === "notIn"
        ? labels.list(texts)
        : texts.join(" ");
  return [chip.fieldLabel, operator, operands].filter((part: string): boolean => part !== "").join(" ");
}

/** The row of chips; nothing when nothing is filtered. */
export function DataTableFilterChips({
  fields,
  filter,
  search,
  locale,
  timeZone,
  onFilterChange,
  onSearchChange,
  onRemoveCondition,
  onClearAll,
  labels: labelsProp,
}: DataTableFilterChipsProps): React.JSX.Element | null {
  const labels = resolveFilterChipsLabels(labelsProp);
  const chips = filterChipsOf(filter, search, fields, timeZone);
  const formats = React.useMemo(
    (): Formats => ({
      number: new Intl.NumberFormat(locale),
      day: new Intl.DateTimeFormat(locale, { dateStyle: "medium", timeZone: "UTC" }),
      instant: new Intl.DateTimeFormat(locale, { dateStyle: "medium", timeStyle: "short", timeZone }),
    }),
    [locale, timeZone],
  );
  const buttons = React.useRef(new Map<string, HTMLButtonElement>());
  /** The place of the chip just removed, so the chip now there takes focus once the grid has the new filter. */
  const focusAt = React.useRef<number | null>(null);
  const keys = chips.map((chip: FilterChip): string => chip.key);

  React.useEffect((): void => {
    if (focusAt.current === null) return;
    const key = keys.at(Math.min(focusAt.current, keys.length - 1));
    focusAt.current = null;
    if (key !== undefined) buttons.current.get(key)?.focus();
  });

  if (chips.length === 0) return null;

  /** Removes the chip at `index` and focuses the one now in its place. */
  const remove = (chip: FilterChip, index: number): void => {
    focusAt.current = index;
    if (chip.kind === "search") onSearchChange("");
    else if (onRemoveCondition === undefined) onFilterChange?.(filterWithoutChip(filter, chip));
    else onRemoveCondition(chip);
  };

  return (
    <div role="group" aria-label={labels.region} data-slot="filter-chips" className="flex flex-wrap items-center gap-2">
      <ul className="flex flex-wrap items-center gap-2">
        {chips.map((chip: FilterChip, index: number): React.JSX.Element => {
          const text = chip.kind === "search" ? labels.search(chip.search) : conditionText(chip, formats, labels);
          return (
            <ChipItem key={chip.key}>
              <span className="truncate">{text}</span>
              <Button
                ref={(element: HTMLButtonElement | null): void => {
                  if (element === null) buttons.current.delete(chip.key);
                  else buttons.current.set(chip.key, element);
                }}
                type="button"
                variant="ghost"
                size="icon-xs"
                className="rounded-full"
                aria-label={labels.remove(text)}
                onClick={(): void => remove(chip, index)}
              >
                <XIcon aria-hidden="true" />
              </Button>
            </ChipItem>
          );
        })}
      </ul>
      {chips.length > 1 ? (
        <Button
          type="button"
          variant="ghost"
          size="xs"
          onClick={(): void => {
            if (onClearAll !== undefined) {
              onClearAll();
              return;
            }
            onFilterChange?.(null);
            onSearchChange("");
          }}
        >
          {labels.clearAll}
        </Button>
      ) : null}
    </div>
  );
}
