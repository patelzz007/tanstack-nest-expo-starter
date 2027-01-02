// @vitest-environment node
// A server render of a sheet the server fills: it waits for the port's preload of the first page, so the HTML carries
// the rows, in the server's order and with the query the sheet starts with (the owner's "every component SSR'd by
// default"). This runs in Node, as the admin's server does.
import type { GridPage, GridQuery } from "@repo/contracts";
import { gridOk, staticGridPlatform, type GridQueryPort } from "@repo/ui-kit-logic";
import { Spreadsheet, type SpreadsheetColumn } from "@repo/ui/components/spreadsheet";
import { prerender } from "react-dom/static";
import { describe, expect, it } from "vite-plus/test";

interface Entry {
  readonly id: string;
  readonly item: string;
  readonly amount: number;
}

const COLUMNS: readonly SpreadsheetColumn<Entry>[] = [
  { id: "item", header: "Item", accessor: (entry) => entry.item, type: "text" },
  { id: "amount", header: "Amount", accessor: (entry) => entry.amount, type: "number" },
];

const ROWS: readonly Entry[] = [
  { id: "fun", item: "Fun", amount: 100 },
  { id: "rent", item: "Rent", amount: 1200 },
];

/** A port whose cache fills when preloaded, and which records the queries it preloads. */
function preloadingPort(): GridQueryPort<Entry> & { readonly preloaded: GridQuery[] } {
  let held: GridPage<Entry> | null = null;
  let waiting: Promise<void> | null = null;
  const preloaded: GridQuery[] = [];
  return {
    capabilities: { sorting: true, filtering: true, search: true, grouping: false, totals: true },
    load: async () => gridOk({ rows: [...ROWS], total: ROWS.length, nextCursor: null }),
    peek: () => held,
    preload: (query) => {
      if (held !== null) return null;
      if (waiting !== null) return waiting;
      preloaded.push(query);
      waiting = new Promise<void>((resolve) => {
        setTimeout(() => {
          held = { rows: [...ROWS], total: ROWS.length, nextCursor: null };
          resolve();
        }, 5);
      });
      return waiting;
    },
    preloaded,
  };
}

describe("a sheet the server fills, rendered on the server", () => {
  it("waits for the first page and renders its rows with the starting sort", async () => {
    const port = preloadingPort();
    const { prelude } = await prerender(
      <Spreadsheet<Entry>
        source={port}
        columns={COLUMNS}
        getRowId={(entry) => entry.id}
        initialQuery={{ sort: { columnId: "amount", direction: "asc" } }}
        platform={staticGridPlatform("other")}
        locale="en-MY"
        timeZone="Asia/Kuala_Lumpur"
      />,
    );
    const html = await new Response(prelude).text();
    expect(port.preloaded).toHaveLength(1);
    expect(port.preloaded.at(0)?.sorting).toEqual([{ field: "amount", direction: "asc", nulls: "last" }]);
    expect(html).toContain("Fun");
    expect(html).toContain("Rent");
    expect(html.indexOf("Fun")).toBeLessThan(html.indexOf("Rent"));
    expect(html).toContain("2 rows");
  });
});
