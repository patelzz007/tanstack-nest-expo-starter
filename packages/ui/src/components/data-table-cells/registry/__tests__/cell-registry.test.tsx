import type { CellScalar } from "@repo/ui-kit-logic";
import {
  cellRenderer,
  DATA_TABLE_CELL_RENDERER_KEYS,
  DataTableCell,
  type CellRendererSpec,
} from "@repo/ui/components/data-table-cells/registry/cell-registry";
import { DataTableCellFormatProvider } from "@repo/ui/components/data-table-cells/shared/cell-format-context";
import { cleanup, render } from "@testing-library/react";

import { accessibilityViolations } from "../../../../../test/axe";

interface Account {
  readonly id: string;
  readonly name: string;
  readonly site: string;
  readonly history: readonly number[];
}

const ACCOUNT: Account = { id: "a1", name: "Siti Aminah", site: "https://example.com", history: [1, 3, 2, 5] };

/** One column per renderer, each with the value it shows. */
const COLUMNS: readonly { readonly spec: CellRendererSpec<Account>; readonly value: CellScalar }[] = [
  { spec: cellRenderer("text", { copyable: false }), value: "Note" },
  { spec: cellRenderer("number", {}), value: 12 },
  { spec: cellRenderer("currency", { currency: "MYR" }), value: 1250 },
  { spec: cellRenderer("percentage", {}), value: 50 },
  { spec: cellRenderer("progress", { target: 90 }), value: 75 },
  { spec: cellRenderer("sparkline", { points: (row: Account) => row.history }), value: null },
  { spec: cellRenderer("bar", { max: 10 }), value: 4 },
  { spec: cellRenderer("heatmap", {}), value: 80 },
  { spec: cellRenderer("trend", { unit: "percent" }), value: 4.2 },
  { spec: cellRenderer("status", { options: [{ value: "open", label: "Open", tone: "info" }] }), value: "open" },
  { spec: cellRenderer("badge", { variant: "outline" }), value: "Gold" },
  { spec: cellRenderer("rating", {}), value: 4 },
  { spec: cellRenderer("date", { dateOnly: true }), value: "2027-01-01" },
  { spec: cellRenderer("avatar", {}), value: "Siti Aminah" },
  { spec: cellRenderer("link", { hrefFor: (row: Account) => row.site }), value: "Site" },
  { spec: cellRenderer("action", { actions: [{ id: "open", label: "Open account", onSelect: () => undefined }] }), value: null },
  { spec: cellRenderer("check", { goodAnswer: "no" }), value: "na" },
  { spec: cellRenderer("rank", { medals: true }), value: 1 },
  { spec: cellRenderer("chips", { chips: (row: Account) => [{ label: row.name }] }), value: null },
  {
    spec: cellRenderer("strip", { tiles: (row: Account) => row.history.map((point) => ({ label: String(point) })) }),
    value: null,
  },
];

afterEach(() => {
  cleanup();
});

describe("cellRenderer", () => {
  it("is plain data: the key and the config", () => {
    const hrefFor = (row: Account): string => row.site;
    expect(cellRenderer<Account, "link">("link", { hrefFor })).toEqual({ renderer: "link", config: { hrefFor } });
  });

  it("lists every renderer once", () => {
    expect(new Set(DATA_TABLE_CELL_RENDERER_KEYS).size).toBe(20);
    expect(COLUMNS.map((column) => column.spec.renderer)).toEqual(DATA_TABLE_CELL_RENDERER_KEYS);
  });
});

describe("DataTableCell", () => {
  it("renders each column with the renderer it names, at the given density, with no accessibility violations", async () => {
    const { container } = render(
      <DataTableCellFormatProvider locale="en-MY" density="compact">
        {COLUMNS.map((column) => (
          <div key={column.spec.renderer} data-column={column.spec.renderer}>
            <DataTableCell spec={column.spec} row={ACCOUNT} value={column.value} />
          </div>
        ))}
      </DataTableCellFormatProvider>,
    );
    for (const key of DATA_TABLE_CELL_RENDERER_KEYS) {
      const slot = key === "action" ? "cell-actions" : `cell-${key}`;
      expect(container.querySelector(`[data-column="${key}"] [data-slot="${slot}"]`), key).not.toBeNull();
    }
    expect(await accessibilityViolations(container)).toEqual([]);
  });
});
