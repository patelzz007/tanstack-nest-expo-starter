// High contrast (#51, plan 12.3; spec §11.6): under `forced-colors: active` the browser drops box shadows and replaces
// author colours with the reader's palette, so what the grid shows by a shadow or a tint alone would vanish. Each of
// those states carries a CSS system colour instead: selected rows and cards take Highlight and HighlightText (a
// spreadsheet range is checked in the Spreadsheet's own test), the focus ring becomes a transparent outline the system
// paints, a pinned block's edge is a CanvasText border, conditional fills are outlined or inverted, and chart marks are
// drawn in CanvasText on GrayText rails.
import { readdirSync, readFileSync } from "node:fs";
import { join, relative } from "node:path";

import { columnPinning, type DataTableColumnDef, rowSelection } from "@repo/ui/components/data-table";
import { toneClass } from "@repo/ui/components/data-table-cells/shared/cell-style";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vite-plus/test";

import { ServedDataTable } from "../../../../test/served-data-table";

const SOURCE = join(import.meta.dirname, "..", "..", "..");

/** The folders whose source the grid owns, and the kit primitives it puts focus on. */
const GRID_SOURCES: readonly string[] = [
  "components/data-table",
  "components/spreadsheet",
  "components/data-table-cells",
  "internal/data-grid",
  "components/button.tsx",
  "components/toggle.tsx",
];

/** The source files at `path` (a folder or a file), tests and benchmarks left out. */
function sourceFiles(path: string): readonly string[] {
  if (/\.tsx?$/u.test(path)) {
    return [path];
  }
  return readdirSync(path, { withFileTypes: true }).flatMap((entry): readonly string[] => {
    const child = join(path, entry.name);
    if (entry.isDirectory()) {
      return entry.name === "__tests__" ? [] : sourceFiles(child);
    }
    return /\.tsx?$/u.test(entry.name) && !entry.name.includes(".bench.") ? [child] : [];
  });
}

/** The class lists of every string literal in the grid's source, each with the file it is in. */
function classLists(): readonly { readonly file: string; readonly tokens: readonly string[] }[] {
  return GRID_SOURCES.flatMap((path) =>
    sourceFiles(join(SOURCE, path)).flatMap((file) =>
      (readFileSync(file, "utf8").match(/"[^"\n]*"|`[^`]*`/gu) ?? []).map((literal) => ({
        file: relative(SOURCE, file),
        tokens: literal.slice(1, -1).split(/\s+/u),
      })),
    ),
  );
}

/** The files whose class lists have `token` without a companion that `keeps` accepts. */
function missing(token: string, keeps: (other: string) => boolean): readonly string[] {
  return classLists().flatMap(({ file, tokens }) => (tokens.includes(token) && !tokens.some(keeps) ? [file] : []));
}

describe("the focus ring under forced colours", () => {
  it("keeps an outline wherever the ring is a shadow", () => {
    expect(
      missing("outline-none", (other) => other === "focus-visible:outline-hidden" || /^focus-visible:outline-\d/u.test(other)),
    ).toStrictEqual([]);
    expect(missing("focus-visible:outline-none", () => false)).toStrictEqual([]);
  });
});

describe("chart cells under forced colours", () => {
  it("draw every mark in CanvasText", () => {
    expect(missing("bg-current", (other) => other === "forced-colors:bg-[CanvasText]")).toStrictEqual([]);
  });

  it("outline conditional fills, and invert solid ones", () => {
    expect(toneClass("danger", "soft")).toContain("forced-colors:outline-[color:CanvasText]");
    expect(toneClass("success", "solid")).toContain("forced-colors:bg-[CanvasText] forced-colors:text-[Canvas]");
    expect(toneClass("info")).not.toContain("forced-colors:");
  });
});

interface Person {
  readonly id: string;
  readonly name: string;
  readonly team: string;
}

const people: readonly Person[] = [
  { id: "1", name: "Chen", team: "Ops" },
  { id: "2", name: "Aisha", team: "Sales" },
];
const columns: readonly DataTableColumnDef<Person>[] = [
  { accessorKey: "name", header: "Name" },
  { accessorKey: "team", header: "Team" },
];

describe("selection and pinning under forced colours", () => {
  it("mark a selected row, its pinned cells and the pinned block's edge in system colours", async () => {
    const user = userEvent.setup();
    const { container } = render(
      <ServedDataTable
        rows={people}
        columns={columns}
        getRowId={(person: Person): string => person.id}
        aria-label="People"
        features={[rowSelection({ rowLabel: (row) => row.getValue<string>("name") }), columnPinning()]}
        initialState={{ columnPinning: { start: ["name"], end: [] } }}
      />,
    );
    await user.click(screen.getByRole("checkbox", { name: "Select row Chen" }));
    const row = container.querySelector('tr[data-row-id="1"]');
    expect(row).toHaveAttribute("data-state", "selected");
    expect(row).toHaveClass(
      "forced-colors:data-[state=selected]:bg-[Highlight]",
      "forced-colors:data-[state=selected]:text-[HighlightText]",
    );
    const pinned = screen.getByRole("cell", { name: "Chen" });
    expect(pinned).toHaveClass("forced-colors:group-data-[state=selected]/row:bg-[Highlight]");
    expect(pinned).toHaveClass("forced-colors:border-e", "forced-colors:border-[CanvasText]");
  });
});
