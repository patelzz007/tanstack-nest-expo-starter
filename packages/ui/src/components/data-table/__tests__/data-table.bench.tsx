// Benchmarks of the DataTable in jsdom (answer 46, spec §5.11): mounting, re-rendering with changed rows, and
// unmounting. The DataTable has no virtualisation yet (Phase 4), so every row is in the DOM: these numbers are the cost
// of React, TanStack Table and jsdom for that many rows, not a frame rate. Scroll rendering and frame rates are measured
// in a browser (docs/data-grid/PERFORMANCE.md).

import { createMemoryGridWarnings } from "@repo/ui-kit-logic";
import { DataTable, type DataTableColumnDef } from "@repo/ui/components/data-table";
import { render, type RenderResult } from "@testing-library/react";
import { describe } from "vite-plus/test";

import { benchmark } from "../../../../test/bench";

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
        <DataTable data={first} columns={columns} getRowId={idOf} aria-label="Records" warnings={warnings} />,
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
          <DataTable data={flip ? next : first} columns={columns} getRowId={idOf} aria-label="Records" warnings={warnings} />,
        );
      },
      {
        beforeEach: (): void => {
          mounted ??= render(
            <DataTable data={first} columns={columns} getRowId={idOf} aria-label="Records" warnings={warnings} />,
          );
        },
      },
    );
  });
}
