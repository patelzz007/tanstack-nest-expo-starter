import { columnSizing } from "@repo/ui/internal/data-grid/features/column-sizing/column-sizing";
import { rowSelection } from "@repo/ui/internal/data-grid/features/row-selection/row-selection";
import { act, render, renderHook } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vite-plus/test";

import { ServedDataTable } from "../../../../../test/served-data-table";
import { useSpareWidth, widthsWithSpare } from "../spare-width";

interface Person {
  readonly id: string;
  readonly name: string;
  readonly city: string;
}

/** The callbacks of every ResizeObserver made, to report a box's new size. */
const reports: (() => void)[] = [];

/** A ResizeObserver that reports when the test says the box changed. */
class ReportingObserver {
  public constructor(report: () => void) {
    reports.push(report);
  }

  public observe(): void {
    return;
  }

  public disconnect(): void {
    return;
  }
}

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  reports.length = 0;
});

describe("the spare width of a sized table", () => {
  it("is nought with no box to measure, or nothing to measure it with", () => {
    expect(renderHook(() => useSpareWidth(undefined, 100)).result.current).toBe(0);
    vi.stubGlobal("ResizeObserver", undefined);
    const box = { current: document.createElement("div") };
    expect(renderHook(() => useSpareWidth(box, 100)).result.current).toBe(0);
  });

  it("goes to the flexible columns in proportion to their widths, the last taking what rounding leaves", () => {
    const columns = [
      { id: "select", size: 40, flexible: false },
      { id: "name", size: 200, flexible: true },
      { id: "city", size: 100, flexible: true },
    ];
    const widths = (spare: number): number[] => widthsWithSpare(columns, spare).map(({ width }) => width);
    expect(widths(100)).toEqual([40, 266, 134]);
    expect(widths(0)).toEqual([40, 200, 100]);
    expect(widths(-20)).toEqual([40, 200, 100]);
    expect(widthsWithSpare([{ id: "select", size: 40, flexible: false }], 50)).toEqual([
      { id: "select", size: 40, flexible: false, width: 40 },
    ]);
  });

  it("widens the resizable columns of a table narrower than its box, and keeps the checkbox column's width", () => {
    vi.stubGlobal("ResizeObserver", ReportingObserver);
    vi.spyOn(HTMLElement.prototype, "clientWidth", "get").mockImplementation(function clientWidth(this: HTMLElement): number {
      return this.dataset.slot === "data-table-viewport" ? 1000 : 0;
    });
    const { container } = render(
      <ServedDataTable<Person>
        rows={[{ id: "1", name: "Ana", city: "Ipoh" }]}
        columns={[
          { accessorKey: "name", header: "Name", size: 300 },
          { accessorKey: "city", header: "City", size: 100 },
        ]}
        getRowId={(person: Person): string => person.id}
        aria-label="People"
        features={[rowSelection(), columnSizing()]}
      />,
    );
    const widths = (): string[] => [...container.querySelectorAll("col")].map((col) => col.style.width);
    const before = widths();
    act(() => {
      for (const report of reports) report();
    });

    const after = widths();
    expect(after.at(0)).toBe(before.at(0));
    expect(after.slice(1)).not.toEqual(before.slice(1));
    const total = after.reduce((sum, width) => sum + Number.parseFloat(width), 0);
    expect(total).toBe(1000);
  });
});
