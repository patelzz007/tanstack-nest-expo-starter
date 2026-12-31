"use client";

// The status bar: the live region every result and refusal is announced in (and shown, so nobody misses it), and the
// selection's count, sum, average, minimum and maximum, worked out exactly in GridDecimal.

import { DEFAULT_GRID_ROUNDING_MODE, itemAt, type GridDecimal, type GridSelectionSummary } from "@repo/ui-kit-logic";
import * as React from "react";

import type { SpreadsheetLabels } from "../../internal/data-grid/features/spreadsheet/spreadsheet-labels";

/** What the status bar needs. */
export interface SpreadsheetStatusBarProps {
  readonly labels: SpreadsheetLabels;
  readonly message: string;
  readonly summary: GridSelectionSummary;
  readonly locale: string;
}

/** The places a figure keeps. */
const PLACES = 10;

/**
 * A figure in the locale's digits from its exact text, never through a float: the whole part grouped as a BigInt, then
 * up to ten places, trailing zeros dropped.
 */
export function formatSpreadsheetFigure(value: GridDecimal, locale: string): string {
  const parts = value.abs().toFixed(PLACES, DEFAULT_GRID_ROUNDING_MODE).split(".");
  const whole = new Intl.NumberFormat(locale).format(BigInt(itemAt(parts, 0, "0")));
  const fraction = itemAt(parts, 1, "").replace(/0+$/u, "");
  const separator = new Intl.NumberFormat(locale, { minimumFractionDigits: 1 }).format(0).charAt(1);
  const sign = value.round(PLACES, DEFAULT_GRID_ROUNDING_MODE).isNegative() ? "-" : "";
  return `${sign}${whole}${fraction === "" ? "" : `${separator}${fraction}`}`;
}

/** One figure. */
function Figure(props: { readonly term: string; readonly value: string }): React.JSX.Element {
  return (
    <div className="flex gap-1">
      <dt className="text-muted-foreground">{props.term}</dt>
      <dd className="font-medium tabular-nums">{props.value}</dd>
    </div>
  );
}

/** The Spreadsheet's status bar. */
export function SpreadsheetStatusBar(props: SpreadsheetStatusBarProps): React.JSX.Element {
  const { labels, message, summary, locale } = props;
  const { sum, average, min, max } = summary;
  return (
    <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
      <p role="status" aria-live="polite" className="min-h-4">
        {message}
      </p>
      {summary.truncated ? (
        <p className="text-muted-foreground">{labels.tooManyCells}</p>
      ) : (
        <dl aria-label={labels.status} className="flex flex-wrap gap-3">
          {summary.count > 1 ? <Figure term={labels.count} value={String(summary.count)} /> : null}
          {sum === null || average === null || min === null || max === null ? null : (
            <>
              <Figure term={labels.sum} value={formatSpreadsheetFigure(sum, locale)} />
              <Figure term={labels.average} value={formatSpreadsheetFigure(average, locale)} />
              <Figure term={labels.minimum} value={formatSpreadsheetFigure(min, locale)} />
              <Figure term={labels.maximum} value={formatSpreadsheetFigure(max, locale)} />
            </>
          )}
        </dl>
      )}
    </div>
  );
}
