"use client";

// One measure's aggregates in a group row, a subtotal row or the grand-total row, written by the formatting domain
// (money from minor units in its currency, decimals as exact text). An aggregate that is not a number reads as what
// it is: a dash named "No value" for an empty group, "n/a" named for a zero base, "Error" with its reason as the
// title. One aggregation is the value alone, named for screen readers ("Sum of Amount"); several are labelled lines.

import {
  findAggregate,
  formatAggregateValue,
  type AggregateDisplay,
  type AggregateValue,
  type ColumnFormat,
  type ServerAggregateEntry,
} from "@repo/ui-kit-logic";
import { TONE_TEXT_CLASS } from "@repo/ui/components/data-table-cells/shared/cell-style";
import type { AggregationLabels } from "@repo/ui/internal/data-grid/features/aggregation/aggregation-labels";
import type { AppliedMeasure } from "@repo/ui/internal/data-grid/features/analytics/use-grouped-model";
import { cn } from "cn";
import * as React from "react";

/** The props of {@link AggregateValues}. */
export interface AggregateValuesProps {
  readonly measure: AppliedMeasure;
  /** The group's or the total's aggregates. */
  readonly entries: readonly ServerAggregateEntry[];
  readonly labels: AggregationLabels;
  readonly locale: string;
}

/** What an aggregate not computed for this measure reads as. */
const NOT_COMPUTED: AggregateValue = { kind: "empty" };

/** The visible text and the screen-reader text of one display. */
function displayText(display: AggregateDisplay, labels: AggregationLabels): { readonly shown: string; readonly spoken: string } {
  switch (display.kind) {
    case "formatted":
      return { shown: display.text, spoken: display.text };
    case "empty":
      return { shown: labels.empty, spoken: labels.emptyName };
    case "division-by-zero":
      return { shown: labels.divisionByZero, spoken: labels.divisionByZeroName };
    case "error":
      return { shown: labels.error, spoken: `${labels.error}: ${display.message}` };
    case "invalid":
      return { shown: labels.invalid, spoken: labels.invalid };
  }
}

/** The classes of one display: its tone, muted when it is not a number, the danger tone for an error. */
function displayClass(display: AggregateDisplay): string | null {
  switch (display.kind) {
    case "formatted":
      return display.tone === null ? null : TONE_TEXT_CLASS[display.tone];
    case "error":
    case "invalid":
      return TONE_TEXT_CLASS.danger;
    case "empty":
    case "division-by-zero":
      return TONE_TEXT_CLASS.muted;
  }
}

/** The props of {@link AggregateValueText}. */
export interface AggregateValueTextProps {
  readonly value: AggregateValue;
  readonly aggregator: string;
  readonly format: ColumnFormat | undefined;
  readonly labels: AggregationLabels;
  readonly locale: string;
}

/** One aggregate alone, written exactly; what is not a number is named for screen readers. For a pivot cell. */
export function AggregateValueText({ value, aggregator, format, labels, locale }: AggregateValueTextProps): React.JSX.Element {
  const display = formatAggregateValue(value, { aggregator, format, locale });
  const { shown, spoken } = displayText(display, labels);
  return (
    <span
      data-slot="aggregate-value"
      data-aggregator={aggregator}
      data-kind={display.kind}
      title={display.kind === "error" ? display.message : undefined}
      className={cn("tabular-nums", displayClass(display))}
    >
      <span aria-hidden={shown === spoken ? undefined : true}>{shown}</span>
      {shown === spoken ? null : <span className="sr-only">{spoken}</span>}
    </span>
  );
}

/** A measure's aggregates, each written exactly and named. */
export function AggregateValues({ measure, entries, labels, locale }: AggregateValuesProps): React.JSX.Element {
  const single = measure.aggregations.length === 1;
  return (
    <span data-slot="aggregate-values" className="inline-flex flex-col items-end gap-0.5 tabular-nums">
      {measure.aggregations.map((aggregation): React.JSX.Element => {
        const aggregator = aggregation.request.aggregator;
        const value = findAggregate(entries, measure.columnId, aggregator) ?? NOT_COMPUTED;
        const display = formatAggregateValue(value, { aggregator, format: measure.format, locale });
        const { shown, spoken } = displayText(display, labels);
        const name = labels.aggregateOf(aggregation.label, measure.label);
        return (
          <span
            key={aggregator}
            data-slot="aggregate-value"
            data-aggregator={aggregator}
            data-kind={display.kind}
            title={display.kind === "error" ? display.message : undefined}
            className={cn("inline-flex items-baseline gap-1.5", displayClass(display))}
          >
            {single ? (
              <span className="sr-only">{`${name}: `}</span>
            ) : (
              <span className="text-xs font-normal text-muted-foreground">{aggregation.label}</span>
            )}
            <span aria-hidden={shown === spoken ? undefined : true}>{shown}</span>
            {shown === spoken ? null : <span className="sr-only">{spoken}</span>}
          </span>
        );
      })}
    </span>
  );
}
