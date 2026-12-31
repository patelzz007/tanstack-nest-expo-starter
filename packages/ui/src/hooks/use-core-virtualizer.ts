"use client";

// TanStack Virtual's core `Virtualizer` class driven by React (ADR-0048). `useVirtualizer` returns functions the React
// Compiler cannot memoise safely, which the repo's lint gate rejects, so the kit drives the core class itself: the
// options of this render are applied before anything reads the window, and every change of the window re-renders.
// Moved from the table engine (`internal/table-engine/table-engine-table-virtual.tsx`) so the DataTable shares it.

import {
  elementScroll,
  observeElementOffset,
  observeElementRect,
  Virtualizer,
  type VirtualItem,
  type VirtualizerOptions,
} from "@tanstack/react-virtual";
import * as React from "react";

/** Everything the core `Virtualizer` needs, with the DOM wiring defaulted. */
export type CoreVirtualizerInput<TItem extends Element> = Omit<
  VirtualizerOptions<HTMLElement, TItem>,
  "scrollToFn" | "observeElementRect" | "observeElementOffset" | "onChange"
> &
  Partial<Pick<VirtualizerOptions<HTMLElement, TItem>, "scrollToFn" | "observeElementRect" | "observeElementOffset">>;

/** The spacer sizes standing in for the items before and after the rendered window. */
export interface VirtualSpacers {
  readonly leading: number;
  readonly trailing: number;
}

/** The spacer sizes before and after the rendered window of a virtualised list. */
export function virtualSpacers(virtualItems: readonly VirtualItem[], totalSize: number): VirtualSpacers {
  const first = virtualItems.at(0);
  const last = virtualItems.at(-1);
  if (first === undefined || last === undefined) {
    return { leading: 0, trailing: 0 };
  }
  return { leading: first.start, trailing: Math.max(0, totalSize - last.end) };
}

/** Counts renders forced by the virtualizer. */
function bumpVersion(version: number): number {
  return version + 1;
}

/** TanStack's core `Virtualizer` driven by React: options of THIS render applied before anything reads the window. */
export function useCoreVirtualizer<TItem extends Element>(input: CoreVirtualizerInput<TItem>): Virtualizer<HTMLElement, TItem> {
  const [, rerender] = React.useReducer(bumpVersion, 0);
  const options = React.useMemo(
    (): VirtualizerOptions<HTMLElement, TItem> => ({
      observeElementRect,
      observeElementOffset,
      scrollToFn: elementScroll,
      ...input,
      onChange: (): void => {
        rerender();
      },
    }),
    [input],
  );
  const [virtualizer] = React.useState((): Virtualizer<HTMLElement, TItem> => new Virtualizer(options));
  virtualizer.setOptions(options);

  // The library's own lifecycle hooks (arrow properties, so they keep their `this` when read off the instance).
  const { _didMount: didMount, _willUpdate: willUpdate } = virtualizer;
  React.useLayoutEffect((): (() => void) => didMount(), [didMount]);
  React.useLayoutEffect((): void => {
    willUpdate();
  });

  return virtualizer;
}
