// @vitest-environment jsdom
import { BudgetLineRowSchema } from "@repo/contracts/showcase";
import { render, screen } from "@testing-library/react";
import * as React from "react";
import { describe, expect, it } from "vite-plus/test";

import { fakeShowcaseApi } from "../../../../test/showcase/fake-showcase-api";
import { useShowcaseSheetRows } from "../application/showcase-sheet-rows";

const LINE = { id: "b-1", item: "Laptops", category: "Hardware", quantity: 4, unitPrice: 5450 };

describe("a sheet's own copy of its rows", () => {
  it("reads the first rows once, in the API's order, and waits for them", async () => {
    const fake = fakeShowcaseApi(() => ({ rows: [LINE], total: 8, nextCursor: null }));
    /** Shows the items it read. */
    function Items(): React.JSX.Element {
      return (
        <p>
          {useShowcaseSheetRows("budget-lines", BudgetLineRowSchema, 4)
            .map(({ item }) => item)
            .join()}
        </p>
      );
    }
    render(
      <React.Suspense fallback="waiting">
        <Items />
      </React.Suspense>,
      { wrapper: fake.Providers },
    );

    expect(await screen.findByText("Laptops")).toBeDefined();
    expect(fake.asked).toEqual([
      {
        datasetId: "budget-lines",
        query: { sorting: [], filter: null, search: "", pagination: { kind: "offset", pageIndex: 0, pageSize: 4 }, grouping: [] },
      },
    ]);
  });

  it("reads one empty page of an empty dataset", async () => {
    const fake = fakeShowcaseApi(() => ({ rows: [], total: 0, nextCursor: null }));
    /** Shows how many items it read. */
    function Count(): React.JSX.Element {
      return <p>{`${useShowcaseSheetRows("budget-lines", BudgetLineRowSchema, 0).length} items`}</p>;
    }
    render(
      <React.Suspense fallback="waiting">
        <Count />
      </React.Suspense>,
      { wrapper: fake.Providers },
    );

    expect(await screen.findByText("0 items")).toBeDefined();
    expect(fake.asked.map(({ query }) => query.pagination)).toEqual([{ kind: "offset", pageIndex: 0, pageSize: 1 }]);
  });
});
