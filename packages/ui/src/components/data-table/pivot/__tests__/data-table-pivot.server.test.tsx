// @vitest-environment node
// A server render of a pivot the server computes: it waits for the analytics port's preload of every request the pivot
// plans (both rounds, the overflow column's included), so the HTML carries the cross-tab and a hydrated page does not
// ask again. This runs in Node, as the admin's server does.
import type { GridAnalyticsRequest, GridAnalyticsResult } from "@repo/contracts";
import type { GridAnalyticsPort } from "@repo/ui-kit-logic";
import { DataTable, aggregation, pivoting } from "@repo/ui/components/data-table";
import { prerender } from "react-dom/static";
import { describe, expect, it } from "vite-plus/test";

import { SALE_COLUMNS, saleId, salesServer, type Sale } from "../../analytics/__tests__/analytics-fixtures";

/** The sales server's analytics, held only once preloaded (as a cache a server render fills), counting the preloads. */
function preloadingAnalytics(): GridAnalyticsPort<Sale> & { readonly preloaded: GridAnalyticsRequest[] } {
  const inner = salesServer().analytics;
  const held = new Map<string, GridAnalyticsResult<Sale>>();
  const preloaded: GridAnalyticsRequest[] = [];
  return {
    preloaded,
    analyse: inner.analyse,
    peek: (request: GridAnalyticsRequest): GridAnalyticsResult<Sale> | null => held.get(JSON.stringify(request)) ?? null,
    preload: (request: GridAnalyticsRequest): Promise<void> | null => {
      const key = JSON.stringify(request);
      if (held.has(key)) return null;
      preloaded.push(request);
      return new Promise<void>((resolve: () => void): void => {
        setTimeout((): void => {
          const answer = inner.peek?.(request) ?? null;
          if (answer !== null) held.set(key, answer);
          resolve();
        }, 5);
      });
    },
  };
}

describe("a pivot the server computes, rendered on the server", () => {
  it("waits for every answer, the overflow column's too, and renders the cross-tab", async () => {
    const analytics = preloadingAnalytics();
    const { prelude } = await prerender(
      <DataTable<Sale>
        analyticsSource={analytics}
        columns={SALE_COLUMNS}
        getRowId={saleId}
        aria-label="Sales"
        features={[
          aggregation({ measures: [{ column: "amount", kind: "money", currency: "MYR", aggregations: ["sum"] }] }),
          pivoting({
            initialView: "pivot",
            initialConfig: {
              version: 1,
              rows: [{ field: "region" }],
              columns: [{ field: "product" }],
              values: [{ id: "amount", field: "amount", aggregations: ["sum"] }],
              maxColumns: 1,
            },
          }),
        ]}
      />,
    );
    const html = await new Response(prelude).text();
    expect(analytics.preloaded.filter((request) => request.kind === "pivot" && request.columnScope !== undefined)).not.toEqual(
      [],
    );
    expect(html).toContain("RM 40.50");
    expect(html).toContain("1 more column");
    expect(html).not.toContain("Loading the pivot");
  });
});
