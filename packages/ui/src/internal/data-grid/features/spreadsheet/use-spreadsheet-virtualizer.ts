"use client";

// The Spreadsheet's row window: TanStack Virtual's core `Virtualizer` driven by React, as the table engine drives it,
// so the options of this render apply before anything reads the window. The active row is always rendered, so
// `aria-activedescendant` always names an element that exists, however far the person scrolls (spec §5.7).

import {
  defaultRangeExtractor,
  elementScroll,
  observeElementOffset,
  observeElementRect,
  Virtualizer,
  type Range,
  type VirtualizerOptions,
} from "@tanstack/react-virtual";
import * as React from "react";

/** What the row window needs. */
export interface SpreadsheetVirtualizerInput {
  readonly count: number;
  readonly rowHeight: number;
  /** The rows above the window's rows: the sticky header. */
  readonly headerHeight: number;
  /** The grid's height before it is measured, so the server and the first client render draw the same rows. */
  readonly viewportHeight: number;
  /** The row to keep rendered, or `null`. */
  readonly keep: number | null;
  readonly getScrollElement: () => HTMLElement | null;
}

/** Counts renders the window asks for. */
function bump(version: number): number {
  return version + 1;
}

/** The window's rows, with `keep` added when it falls outside them. */
export function spreadsheetRowRange(range: Range, keep: number | null): number[] {
  const rows = defaultRangeExtractor(range);
  if (keep === null || keep >= range.count || rows.includes(keep)) {
    return rows;
  }
  return [...rows, keep].toSorted((left, right) => left - right);
}

/** The row virtualizer of a Spreadsheet's grid. */
export function useSpreadsheetVirtualizer(input: SpreadsheetVirtualizerInput): Virtualizer<HTMLElement, HTMLElement> {
  const { count, rowHeight, headerHeight, viewportHeight, keep, getScrollElement } = input;
  const [, rerender] = React.useReducer(bump, 0);
  const options: VirtualizerOptions<HTMLElement, HTMLElement> = {
    count,
    getScrollElement,
    estimateSize: (): number => rowHeight,
    overscan: 8,
    scrollMargin: headerHeight,
    scrollPaddingStart: headerHeight,
    initialRect: { width: 1024, height: viewportHeight },
    rangeExtractor: (range: Range): number[] => spreadsheetRowRange(range, keep),
    observeElementRect,
    observeElementOffset,
    scrollToFn: elementScroll,
    onChange: (): void => {
      rerender();
    },
  };
  const [virtualizer] = React.useState((): Virtualizer<HTMLElement, HTMLElement> => new Virtualizer(options));
  virtualizer.setOptions(options);
  const { _didMount: didMount, _willUpdate: willUpdate } = virtualizer;
  React.useLayoutEffect((): (() => void) => didMount(), [didMount]);
  React.useLayoutEffect((): void => {
    willUpdate();
  });
  return virtualizer;
}
