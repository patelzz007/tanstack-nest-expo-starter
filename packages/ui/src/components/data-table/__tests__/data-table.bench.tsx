// Benchmarks of the DataTable in jsdom (answer 46, spec §5.11): mounting, re-rendering with changed rows, and
// unmounting. Without `virtualization()` every row is in the DOM, so those numbers are the cost of React, TanStack
// Table and jsdom for that many rows. With it, only the window is mounted; jsdom lays nothing out, so the viewport's
// size is stubbed, as the virtualisation tests do. None of these is a frame rate: scrolling and frame rates are
// measured in a browser, separately (docs/data-grid/PERFORMANCE.md).

import { createMemoryGridWarnings } from "@repo/ui-kit-logic";
import { type DataTableColumnDef, virtualization } from "@repo/ui/components/data-table";
import { render, type RenderResult } from "@testing-library/react";
import { afterAll, beforeAll, describe, vi } from "vite-plus/test";

import { benchmark } from "../../../../test/bench";
import { ServedDataTable } from "../../../../test/served-data-table";

/** A record of `width` numbers. */
interface Record {
  readonly id: string;
  readonly values: readonly number[];
}

/** `count` records of `width` numbers; `shift` changes every value, as a refresh would. */
function records(count: number, width: number, shift = 0): Record[] {
  return Array.from({ length: count }, (_, index: number): Record => ({
    id: `r${String(index)}`,
    values: Array.from({ length: width }, (_value, column: number): number => (index * 31 + column * 7 + shift) % 1000),
  }));
}

/** `width` columns, each showing one number of the record. */
function columnsOf(width: number): DataTableColumnDef<Record>[] {
  return Array.from({ length: width }, (_, column: number): DataTableColumnDef<Record> => ({
    id: `c${String(column)}`,
    header: `Column ${String(column)}`,
    accessorFn: (record: Record): number => record.values.at(column) ?? 0,
    meta: { align: "end" },
  }));
}

/** The record's id. */
const idOf = (record: Record): string => record.id;

for (const [count, width] of [
  [1000, 10],
  [100, 100],
] satisfies [number, number][]) {
  const columns = columnsOf(width);
  const first = records(count, width);
  const next = records(count, width, 1);
  const warnings = createMemoryGridWarnings();

  describe(`DataTable in jsdom, ${String(count)} rows × ${String(width)} columns, every row in the DOM`, () => {
    benchmark("mount, then unmount", () => {
      const { unmount } = render(
        <ServedDataTable rows={first} columns={columns} getRowId={idOf} aria-label="Records" warnings={warnings} />,
      );
      unmount();
    });
    // One table stays mounted; each run swaps every row for a changed one, which is the update a refresh makes.
    let mounted: RenderResult | null = null;
    let flip = false;
    benchmark(
      "re-render with every value changed",
      () => {
        flip = !flip;
        mounted?.rerender(
          <ServedDataTable
            rows={flip ? next : first}
            columns={columns}
            getRowId={idOf}
            aria-label="Records"
            warnings={warnings}
          />,
        );
      },
      {
        beforeEach: (): void => {
          mounted ??= render(
            <ServedDataTable rows={first} columns={columns} getRowId={idOf} aria-label="Records" warnings={warnings} />,
          );
        },
      },
    );
  });
}

/** Gives jsdom a 480 by 1024 viewport with 36-pixel rows, so the virtualiser has a window to fill. */
function stubLayout(rows: number, width: number): void {
  vi.spyOn(Element.prototype, "clientHeight", "get").mockReturnValue(480);
  vi.spyOn(Element.prototype, "clientWidth", "get").mockReturnValue(1024);
  vi.spyOn(HTMLElement.prototype, "offsetHeight", "get").mockReturnValue(36);
  vi.spyOn(Element.prototype, "scrollHeight", "get").mockReturnValue(36 * (rows + 1));
  vi.spyOn(Element.prototype, "scrollWidth", "get").mockReturnValue(150 * width);
  vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockReturnValue(new DOMRect(0, 0, 150, 36));
}

for (const [count, width, columnWindow] of [
  [100_000, 10, false],
  [10_000, 100, true],
] satisfies [number, number, boolean][]) {
  const columns = columnsOf(width);
  const rows = records(count, width);
  const warnings = createMemoryGridWarnings();
  const features = [virtualization({ columns: columnWindow })];
  const shape = `${String(count)} rows × ${String(width)} columns`;

  describe(`DataTable in jsdom, ${shape}, virtualised${columnWindow ? " rows and columns" : ""}`, () => {
    beforeAll((): void => stubLayout(count, width));
    afterAll((): void => {
      vi.restoreAllMocks();
    });
    benchmark("mount the window, then unmount", () => {
      const { unmount } = render(
        <ServedDataTable
          rows={rows}
          columns={columns}
          getRowId={idOf}
          aria-label="Records"
          warnings={warnings}
          features={features}
        />,
      );
      unmount();
    });
  });
}
