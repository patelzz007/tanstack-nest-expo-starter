// Right to left (#51, plan 12.3; spec §11.6), in the test-only right-to-left locale (Phase 0 answer 54): pinned
// columns stick to the inline start and end, the resize handle grows a column toward its inline end, the arrow keys
// swap, the Spreadsheet's row numbers stay at the inline start and its arrows swap, and axe passes. The column window
// counting from the right is in virtual/__tests__/data-table-virtualization.test.tsx, under a `dir="rtl"` page too.
import { staticGridPlatform } from "@repo/ui-kit-logic";
import {
  columnPinning,
  columnSizing,
  type DataTableColumnDef,
  keyboardNavigation,
  recordsPreset,
} from "@repo/ui/components/data-table";
import type { SpreadsheetColumn } from "@repo/ui/components/spreadsheet";
import { act, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";

import { accessibilityViolations } from "../../../../../test/axe";
import { InTestRtlLocale } from "../../../../../test/rtl-locale";
import { ServedDataTable } from "../../../../../test/served-data-table";
import { ServedSpreadsheet } from "../../../../../test/served-spreadsheet";

interface Person {
  readonly id: string;
  readonly name: string;
  readonly team: string;
  readonly age: number;
}

const people: readonly Person[] = Array.from({ length: 6 }, (_, index): Person => ({
  id: `p${String(index)}`,
  name: `Person ${String(index)}`,
  team: index % 2 === 0 ? "Ops" : "Sales",
  age: 20 + index,
}));
const columns: readonly DataTableColumnDef<Person>[] = [
  { accessorKey: "name", header: "Name" },
  { accessorKey: "team", header: "Team" },
  { accessorKey: "age", header: "Age" },
];
/** A person's id. */
const idOf = (person: Person): string => person.id;

/** The body cell of `rowId` in the column at `columnIndex` (1-based, as `aria-colindex`). */
function cellAt(rowId: string, columnIndex: number): HTMLElement {
  const cell = document.querySelector<HTMLElement>(`tr[data-row-id="${rowId}"] [aria-colindex="${String(columnIndex)}"]`);
  if (cell === null) throw new Error(`no cell ${rowId}:${String(columnIndex)}`);
  return cell;
}

describe("the DataTable right to left", () => {
  it("sticks pinned columns to the inline start and end, and mirrors the pinned block's edge", () => {
    render(
      <InTestRtlLocale>
        <ServedDataTable
          rows={people}
          columns={columns}
          getRowId={idOf}
          aria-label="People"
          features={[columnPinning()]}
          initialState={{ columnPinning: { start: ["name"], end: ["age"] } }}
        />
      </InTestRtlLocale>,
    );
    const start = screen.getByRole("cell", { name: "Person 0" });
    const end = screen.getByRole("cell", { name: "20" });
    expect(start.style.insetInlineStart).toBe("0px");
    expect(start.style.left).toBe("");
    expect(end.style.insetInlineEnd).toBe("0px");
    expect(start.className).toContain("rtl:shadow-[inset_1px_0_0_var(--border),-4px_0_6px_-4px_var(--shadow-key)]");
    expect(start).toHaveClass("forced-colors:border-e");
    expect(end).toHaveClass("forced-colors:border-s");
  });

  it("grows a column toward its inline end from the keyboard: ArrowLeft widens, ArrowRight narrows", async () => {
    const user = userEvent.setup();
    render(
      <InTestRtlLocale>
        <ServedDataTable
          rows={people}
          columns={columns}
          getRowId={idOf}
          aria-label="People"
          features={[columnSizing({ step: 5 })]}
        />
      </InTestRtlLocale>,
    );
    const handle = screen.getByRole("separator", { name: "Resize Name" });
    const before = Number(handle.getAttribute("aria-valuenow"));
    act((): void => handle.focus());
    await user.keyboard("{ArrowLeft}");
    expect(Number(handle.getAttribute("aria-valuenow"))).toBe(before + 5);
    await user.keyboard("{ArrowRight}{ArrowRight}");
    expect(Number(handle.getAttribute("aria-valuenow"))).toBe(before - 5);
  });

  it("moves to the inline end with ArrowLeft and back with ArrowRight", async () => {
    const user = userEvent.setup();
    render(
      <InTestRtlLocale>
        <ServedDataTable rows={people} columns={columns} getRowId={idOf} aria-label="People" features={[keyboardNavigation()]} />
      </InTestRtlLocale>,
    );
    act((): void => cellAt("p0", 1).focus());
    await user.keyboard("{ArrowLeft}");
    expect(cellAt("p0", 2)).toHaveFocus();
    await user.keyboard("{ArrowRight}");
    expect(cellAt("p0", 1)).toHaveFocus();
  });

  it("passes axe with the records preset", async () => {
    const { container } = render(
      <InTestRtlLocale>
        <ServedDataTable
          rows={people}
          columns={columns}
          getRowId={idOf}
          aria-label="People"
          features={recordsPreset({ mobileCards: false, rowSelection: { rowLabel: (row) => row.getValue<string>("name") } })}
        />
      </InTestRtlLocale>,
    );
    expect(await accessibilityViolations(container)).toEqual([]);
  });
});

interface Line {
  readonly id: string;
  readonly item: string;
  readonly amount: number;
}

describe("the Spreadsheet right to left", () => {
  beforeEach((): void => {
    // jsdom lays nothing out: the grid is 420 by 1024, as a browser would draw it, so its row window has rows.
    vi.spyOn(HTMLElement.prototype, "clientHeight", "get").mockReturnValue(420);
    vi.spyOn(HTMLElement.prototype, "clientWidth", "get").mockReturnValue(1024);
  });
  afterEach((): void => {
    vi.restoreAllMocks();
  });

  it("keeps its row numbers at the inline start, swaps its arrows from the page, and passes axe", async () => {
    const lines: readonly Line[] = [
      { id: "a", item: "Rent", amount: 1200 },
      { id: "b", item: "Food", amount: 400 },
    ];
    const sheetColumns: readonly SpreadsheetColumn<Line>[] = [
      { id: "item", header: "Item", accessor: (line) => line.item },
      { id: "amount", header: "Amount", accessor: (line) => line.amount, type: "number" },
    ];
    const user = userEvent.setup();
    const { container } = render(
      <InTestRtlLocale>
        <ServedSpreadsheet<Line>
          rows={lines}
          columns={sheetColumns}
          getRowId={(line) => line.id}
          platform={staticGridPlatform("other")}
        />
      </InTestRtlLocale>,
    );
    const grid = screen.getByRole("grid");
    const rowNumber = container.querySelector('[data-spreadsheet-part="row-header"]');
    expect(rowNumber).toHaveClass("sticky", "start-0");
    expect(rowNumber?.className).not.toMatch(/(?:^|\s)(?:left|right)-0/u);
    act((): void => grid.focus());
    await user.keyboard("{ArrowLeft}");
    expect(grid.getAttribute("aria-activedescendant")).toMatch(/-r0-c1$/u);
    expect(await accessibilityViolations(container)).toEqual([]);
  });
});
