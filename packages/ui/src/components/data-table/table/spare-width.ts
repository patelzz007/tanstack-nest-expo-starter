"use client";

// The spare width of a sized table (#51): a table whose columns are narrower than its box. A fixed table layout would
// spread the spare over every column, the checkbox and the actions columns too; the grid gives it instead to the
// columns a person may resize, in proportion to their widths, and the columns of a fixed size keep theirs.

import * as React from "react";

/** A column, as the spare width is shared out: its width, and whether it may take more. */
export interface SpareWidthColumn {
  readonly size: number;
  readonly flexible: boolean;
}

/**
 * Each column with its width once `spare` pixels are shared out over the flexible columns, in proportion to their
 * widths, in whole pixels (the last flexible column takes what rounding leaves), in the columns' order. With no spare,
 * or no flexible column, each column keeps its own width.
 */
export function widthsWithSpare<TColumn extends SpareWidthColumn>(
  columns: readonly TColumn[],
  spare: number,
): readonly (TColumn & { readonly width: number })[] {
  const flexible = columns.filter((column: TColumn): boolean => column.flexible && column.size > 0);
  const base = flexible.reduce((total: number, column: TColumn): number => total + column.size, 0);
  const last = flexible.at(-1);
  let left = Math.max(0, Math.floor(spare));
  return columns.map((column: TColumn): TColumn & { readonly width: number } => {
    if (base === 0 || !flexible.includes(column)) return { ...column, width: column.size };
    const share = column === last ? left : Math.floor((Math.max(0, spare) * column.size) / base);
    left -= share;
    return { ...column, width: column.size + share };
  });
}

/**
 * The width of `viewport`'s box left over by a table `total` pixels wide, followed as the box changes size; 0 until
 * it is measured (on the server, and where there is no ResizeObserver).
 */
export function useSpareWidth(viewport: React.RefObject<HTMLDivElement | null> | undefined, total: number): number {
  const [width, setWidth] = React.useState(0);
  // After the commit, not in a layout effect: the box is the table's parent, whose ref is set after its children's.
  React.useEffect((): (() => void) | undefined => {
    const box = viewport?.current ?? null;
    if (box === null || globalThis.ResizeObserver === undefined) return undefined;
    const observer = new ResizeObserver((): void => setWidth(box.clientWidth));
    observer.observe(box);
    return (): void => observer.disconnect();
  }, [viewport]);
  return Math.max(0, Math.floor(width - total));
}
