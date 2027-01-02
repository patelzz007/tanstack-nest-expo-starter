// Column dividers (#51, the owner's `hasBorder` follow-up): with `hasBorder`, every column of the header and the body
// divides from the next with an inset line in `--data-table-column-border`, which moves with a sticky cell. A pinned
// block's edge keeps its shadow as its line, the column before the end block and the last column draw none (the
// block's edge and the frame do), an end-pinned column divides at its start where its resize handle is, and a group
// header's line spans its leaves. The phone cards do not take it (the analytics views: data-table-analytics-borders).
import { readFileSync } from "node:fs";
import { join } from "node:path";

import {
  columnGroups,
  columnPinning,
  columnSizing,
  type DataTableColumnDef,
  type DataTableFeature,
  type DataTableProps,
  mobileCards,
  rowActions,
  rowSelection,
} from "@repo/ui/components/data-table";
import { render, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vite-plus/test";

import { accessibilityViolations } from "../../../../test/axe";
import { ServedDataTable } from "../../../../test/served-data-table";

interface Person {
  readonly id: string;
  readonly name: string;
  readonly team: string;
  readonly role: string;
  readonly salary: number;
}

const PEOPLE: readonly Person[] = [
  { id: "1", name: "Chen", team: "Ops", role: "Lead", salary: 5200 },
  { id: "2", name: "Aisha", team: "Sales", role: "Rep", salary: 4100 },
];

const NAME: DataTableColumnDef<Person> = { accessorKey: "name", header: "Name" };
const TEAM: DataTableColumnDef<Person> = { accessorKey: "team", header: "Team" };
const ROLE: DataTableColumnDef<Person> = { accessorKey: "role", header: "Role" };
const SALARY: DataTableColumnDef<Person> = { accessorKey: "salary", header: "Salary", meta: { align: "end" } };
const WORK: DataTableColumnDef<Person> = { id: "work", header: "Work", columns: [TEAM, ROLE] };

const FLAT: readonly DataTableColumnDef<Person>[] = [NAME, TEAM, ROLE, SALARY];
const GROUPED: readonly DataTableColumnDef<Person>[] = [NAME, WORK, SALARY];

const END_LINE = "shadow-[inset_-1px_0_0_var(--data-table-column-border)]";
const START_LINE = "shadow-[inset_1px_0_0_var(--data-table-column-border)]";
const FORCED_END = "forced-colors:before:end-0";
const FORCED_START = "forced-colors:before:start-0";

/** The id of a person's row. */
function personId(person: Person): string {
  return person.id;
}

/** Renders the people with `columns` and `features`, bordered unless `hasBorder` says otherwise. */
function renderPeople(
  columns: readonly DataTableColumnDef<Person>[],
  features: readonly DataTableFeature[] = [],
  props: Partial<DataTableProps<Person>> = {},
): HTMLElement {
  render(
    <ServedDataTable
      rows={PEOPLE}
      columns={columns}
      getRowId={personId}
      aria-label="People"
      features={features}
      hasBorder
      {...props}
    />,
  );
  return screen.getByRole("table", { name: "People" });
}

/** The divider side of each cell of a row, in order: `end`, `start` or `-` for none. */
function sidesOf(row: Element | null | undefined): readonly string[] {
  if (row === null || row === undefined) throw new Error("no row");
  return [...row.children].map((cell: Element): string => cell.getAttribute("data-column-border") ?? "-");
}

/** The header rows of `table`. */
function headRows(table: HTMLElement): readonly Element[] {
  return [...table.querySelectorAll("thead tr")];
}

/** The body row of `id`. */
function bodyRow(table: HTMLElement, id: string): Element | null {
  return table.querySelector(`tbody tr[data-row-id="${id}"]`);
}

/** The cell of `columnId` in the body row `id`. */
function bodyCell(table: HTMLElement, id: string, columnId: string): Element {
  const cell = bodyRow(table, id)?.querySelector(`[data-column-id="${columnId}"]`);
  if (cell === null || cell === undefined) throw new Error(`no cell ${id} / ${columnId}`);
  return cell;
}

/** The header cell of `columnId` in the last header row. */
function leafHead(table: HTMLElement, columnId: string): Element {
  const cell = headRows(table).at(-1)?.querySelector(`[data-column-id="${columnId}"]`);
  if (cell === null || cell === undefined) throw new Error(`no header ${columnId}`);
  return cell;
}

describe("DataTable without hasBorder", () => {
  it("draws no column divider, as before", () => {
    const table = renderPeople(GROUPED, [columnPinning()], { hasBorder: false });
    expect(table.querySelectorAll("[data-column-border]")).toHaveLength(0);
    expect(table.innerHTML).not.toContain("--data-table-column-border");
    expect(table.innerHTML).not.toContain("forced-colors:before:");
  });
});

describe("DataTable with hasBorder", () => {
  it("divides every column but the last, in the header and the body, keeping the row dividers", () => {
    const table = renderPeople(FLAT);
    expect(sidesOf(headRows(table).at(0))).toEqual(["end", "end", "end", "-"]);
    expect(sidesOf(bodyRow(table, "1"))).toEqual(["end", "end", "end", "-"]);
    const cell = bodyCell(table, "1", "name");
    expect(cell).toHaveClass(END_LINE, "forced-colors:border-e", "forced-colors:border-[CanvasText]");
    // A header is positioned (its head may stick), so under forced colours it draws a line of its own, not a border.
    expect(leafHead(table, "team")).toHaveClass(END_LINE, FORCED_END);
    expect(bodyCell(table, "1", "salary").className).not.toContain("--data-table-column-border");
    expect(bodyRow(table, "1")).toHaveClass("border-b");
  });

  it("has nothing to divide in a table with no columns", () => {
    const table = renderPeople([]);
    expect(table.querySelectorAll("[data-column-border]")).toHaveLength(0);
  });

  it("spans a group header's line over its leaves", () => {
    const table = renderPeople(GROUPED, [columnGroups()]);
    const [groups, leaves] = headRows(table);
    expect(sidesOf(groups)).toEqual(["end", "end", "-"]);
    expect(within(table).getByRole("columnheader", { name: /Work/u })).toHaveAttribute("data-column-border", "end");
    expect(sidesOf(leaves)).toEqual(["end", "end", "end", "-"]);
  });

  it("leaves the pinned edges to their shadow, divides the end block at its start and never doubles a line", () => {
    const table = renderPeople(
      [...GROUPED],
      [rowSelection(), columnPinning(), rowActions({ actions: [{ id: "edit", label: "Edit" }] })],
      { initialState: { columnPinning: { start: ["__select", "name"], end: ["salary", "__actions"] } } },
    );
    // select | name (start edge) | team, role | salary (end edge), actions
    expect(sidesOf(bodyRow(table, "1"))).toEqual(["end", "-", "end", "-", "-", "start"]);
    expect(sidesOf(headRows(table).at(-1))).toEqual(["end", "-", "end", "-", "-", "start"]);
    // The group ends where the end block starts, whose edge draws the line.
    expect(sidesOf(headRows(table).at(0))).toEqual(["end", "-", "-", "-", "start"]);
    const startEdge = bodyCell(table, "1", "name");
    expect(startEdge.className).toContain("shadow-[inset_-1px_0_0_var(--border),4px_0_6px_-4px_var(--shadow-key)]");
    expect(startEdge.className).not.toContain("--data-table-column-border");
    // Under forced colours the edge's border, which stays behind when the table scrolls, gives way to a moving line.
    expect(startEdge).toHaveClass("forced-colors:border-e-0", FORCED_END);
    expect(bodyCell(table, "1", "salary")).toHaveClass("forced-colors:border-s-0", FORCED_START);
    expect(leafHead(table, "salary")).toHaveClass("forced-colors:border-s-0", FORCED_START);
    const endCell = bodyCell(table, "1", "__actions");
    expect(endCell).toHaveClass(START_LINE, FORCED_START);
    expect(endCell.className).not.toMatch(/forced-colors:border-s\b/u);
    expect(endCell).toHaveAttribute("data-pinned", "end");
    // A divider is part of the sticky cell, so it moves with it.
    expect(bodyCell(table, "1", "__select")).toHaveStyle({ position: "sticky" });
    expect(bodyCell(table, "1", "__select")).toHaveClass(END_LINE, FORCED_END);
    expect(bodyCell(table, "1", "team")).toHaveClass(END_LINE, "forced-colors:border-e");
  });

  it("mirrors every line right to left, through logical borders under forced colours", () => {
    render(
      <div dir="rtl">
        <ServedDataTable
          rows={PEOPLE}
          columns={FLAT}
          getRowId={personId}
          aria-label="People"
          features={[columnPinning()]}
          initialState={{ columnPinning: { start: [], end: ["salary", "role"] } }}
          hasBorder
        />
      </div>,
    );
    const table = screen.getByRole("table", { name: "People" });
    expect(bodyCell(table, "1", "name")).toHaveClass(
      "rtl:shadow-[inset_1px_0_0_var(--data-table-column-border)]",
      "forced-colors:border-e",
    );
    expect(bodyCell(table, "1", "role")).toHaveClass(
      "rtl:shadow-[inset_-1px_0_0_var(--data-table-column-border)]",
      "forced-colors:before:start-0",
    );
    expect(table.innerHTML).not.toMatch(/border-(?:l|r)\b|border-(?:l|r)-/u);
  });

  it("lays each resize handle on its column's line", () => {
    const table = renderPeople(FLAT, [columnSizing(), columnPinning()], {
      initialState: { columnPinning: { start: [], end: ["salary", "role"] } },
    });
    const name = leafHead(table, "name");
    expect(name.querySelector("[data-slot=data-table-resize-handle]")).not.toBeNull();
    expect(name).toHaveClass(
      "**:data-[slot=data-table-resize-handle]:translate-x-[calc(50%_-_1px)]",
      "rtl:**:data-[slot=data-table-resize-handle]:-translate-x-[calc(50%_-_1px)]",
    );
    // An end-pinned column's handle is at its start, where its line is.
    expect(leafHead(table, "role")).toHaveAttribute("data-column-border", "start");
    expect(leafHead(table, "role")).toHaveClass(
      "**:data-[slot=data-table-resize-handle]:-translate-x-1/2",
      "rtl:**:data-[slot=data-table-resize-handle]:translate-x-1/2",
    );
    // A column with no line of its own keeps its handle where it was, so nothing spills past the frame.
    expect(leafHead(table, "team").className).not.toContain("translate-x");
    expect(bodyCell(table, "1", "name").className).not.toContain("translate-x");
  });

  it("lays a pinned edge's handle on the line its shadow draws", () => {
    const table = renderPeople(FLAT, [columnSizing(), columnPinning()], {
      initialState: { columnPinning: { start: ["name"], end: ["salary"] } },
    });
    expect(leafHead(table, "name")).not.toHaveAttribute("data-column-border");
    expect(leafHead(table, "name")).toHaveClass("**:data-[slot=data-table-resize-handle]:translate-x-[calc(50%_-_1px)]");
    expect(leafHead(table, "salary")).toHaveClass("**:data-[slot=data-table-resize-handle]:-translate-x-1/2");
  });

  it("is accessible with pinning, groups, selection and the handles", async () => {
    const { container } = render(
      <ServedDataTable
        rows={PEOPLE}
        columns={GROUPED}
        getRowId={personId}
        aria-label="People"
        features={[rowSelection(), columnPinning(), columnGroups(), columnSizing()]}
        initialState={{ columnPinning: { start: ["__select", "name"], end: ["salary"] } }}
        hasBorder
      />,
    );
    expect(await accessibilityViolations(container)).toEqual([]);
  });

  it("does not reach the phone cards", () => {
    render(
      <ServedDataTable
        rows={PEOPLE}
        columns={FLAT}
        getRowId={personId}
        aria-label="People"
        features={[mobileCards()]}
        hasBorder
      />,
    );
    const cards = screen.getByRole("list");
    expect(cards.querySelectorAll("[data-column-border]")).toHaveLength(0);
    expect(cards.innerHTML).not.toContain("--data-table-column-border");
  });
});

describe("the column divider colour", () => {
  it("is a mix of the semantic border token, not a colour of its own", () => {
    const css = readFileSync(join(import.meta.dirname, "..", "..", "..", "styles", "components.css"), "utf8");
    expect(css).toMatch(/--data-table-column-border: color-mix\(in oklab, var\(--border\) \d+%, transparent\);/u);
  });
});
