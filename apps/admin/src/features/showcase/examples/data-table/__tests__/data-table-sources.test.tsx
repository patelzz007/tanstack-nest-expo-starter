// @vitest-environment jsdom
// The data-source and scale examples on the new DataTable, over the API (#51): virtual rows and columns, a server
// table, and infinite loading. Each reads its dataset from `/showcase-datasets/:id`, sends the API its sort, search
// and page, draws what comes back, passes an axe scan and logs nothing.
import { StoreWeeklySalesRowSchema } from "@repo/contracts/showcase";
import { DataTable, type GridState } from "@repo/ui/components/data-table";
import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import type * as React from "react";
import { afterEach, beforeEach, describe, expect, it, vi, type MockInstance } from "vite-plus/test";

import { useShowcaseDatasetSource } from "@/features/showcase/application/showcase-dataset-source";
import { DataTable16Example } from "@/features/showcase/examples/data-table/data-table-16";
import { DataTable17Example, getStoreId, STORE_SALES_COLUMNS } from "@/features/showcase/examples/data-table/data-table-17";
import { DataTable18Example } from "@/features/showcase/examples/data-table/data-table-18";
import { DataTable19Example } from "@/features/showcase/examples/data-table/data-table-19";
import { DataTable20Example } from "@/features/showcase/examples/data-table/data-table-20";

import { accessibilityViolations } from "../../../../../../../../packages/ui/test/axe";
import { installJsdomUiShims } from "../../../../../../test/showcase/jsdom-ui-shims";
import { lastQuery } from "../../../../../../test/showcase/stored-showcase-data";
import { ExamplesApiProviders, examplesApi, renderWithRows } from "./data-table-examples-api";

installJsdomUiShims();

let consoleError: MockInstance<typeof console.error>;

beforeEach((): void => {
  consoleError = vi.spyOn(console, "error").mockImplementation((): void => undefined);
});

afterEach((): void => {
  cleanup();
  expect(consoleError).not.toHaveBeenCalled();
  consoleError.mockRestore();
});

/** The table named `name`. */
function table(name: string): HTMLElement {
  return screen.getByRole("table", { name });
}

/** The text of each body row's first cell, in the order shown. */
function firstCells(name: string): readonly string[] {
  const body = table(name).querySelector("tbody");
  if (body === null) return [];
  return within(body)
    .queryAllByRole("row")
    .map((row): string => within(row).getAllByRole("cell").at(0)?.textContent ?? "");
}

/** Waits until the table named `name` counts `count` rows, its header row included (a virtual body draws none in jsdom). */
async function rowCountIs(name: string, count: string): Promise<void> {
  await waitFor((): void => {
    expect(table(name).getAttribute("aria-rowcount")).toBe(count);
  });
}

const FIRST_STORE: Partial<GridState> = { pagination: { kind: "offset", pageIndex: 0, pageSize: 1 } };

/** The first store in the example's columns, in a table without a row window, so jsdom draws its cells. */
function FirstStore(): React.JSX.Element {
  const source = useShowcaseDatasetSource("store-weekly-sales", StoreWeeklySalesRowSchema);
  return (
    <DataTable
      source={source}
      columns={STORE_SALES_COLUMNS}
      getRowId={getStoreId}
      aria-label="Stores"
      initialState={FIRST_STORE}
    />
  );
}

describe("DataTable16Example: virtual rows", () => {
  it("counts all 5,000 rows, reads them a batch at a time, and has the API sort them from a header", async () => {
    const api = examplesApi();
    render(<DataTable16Example />, { wrapper: api.Providers });
    await rowCountIs("Proposal sections", "5001");

    expect(api.asked.at(0)).toEqual({
      datasetId: "section-copies",
      query: { sorting: [], filter: null, search: "", pagination: { kind: "cursor", cursor: null, pageSize: 200 }, grouping: [] },
    });
    const header = screen.getByRole("columnheader", { name: /Section/u });
    fireEvent.click(within(header).getByRole("button"));
    expect(header.getAttribute("aria-sort")).toBe("ascending");
    await waitFor((): void => {
      expect(lastQuery(api.asked)?.sorting).toEqual([{ field: "header", direction: "asc", nulls: "last" }]);
    });
  });

  it("has no serious accessibility problem", async () => {
    const { container } = render(<DataTable16Example />, { wrapper: ExamplesApiProviders });
    await rowCountIs("Proposal sections", "5001");

    expect(await accessibilityViolations(container)).toEqual([]);
  });
});

describe("DataTable17Example: virtual columns", () => {
  it("reads every store at once, and counts the store and 52 weeks", async () => {
    const api = examplesApi();
    render(<DataTable17Example />, { wrapper: api.Providers });
    await rowCountIs("Weekly sales by store", "41");

    expect(api.asked.at(0)?.query.pagination).toEqual({ kind: "offset", pageIndex: 0, pageSize: 40 });
    expect(table("Weekly sales by store").getAttribute("aria-colcount")).toBe("53");
  });

  it("writes each week's sales as a number in the Malaysian style", async () => {
    await renderWithRows(<FirstStore />);

    const cells = within(table("Stores")).getAllByRole("cell");
    expect(cells.at(0)?.textContent).toBe("Store 1");
    expect(cells.at(1)?.textContent).toBe("1,200");
  });

  it("has no serious accessibility problem", async () => {
    const { container } = render(<DataTable17Example />, { wrapper: ExamplesApiProviders });
    await rowCountIs("Weekly sales by store", "41");

    expect(await accessibilityViolations(container)).toEqual([]);
  });
});

describe("DataTable18Example: a server table", () => {
  it("asks the API for the first page, then a sort (largest first), the next page and a search", async () => {
    const api = examplesApi();
    render(<DataTable18Example />, { wrapper: api.Providers });

    await waitFor((): void => {
      expect(firstCells("Proposal sections")).toEqual([
        "Cover page",
        "Table of contents",
        "Executive summary",
        "Technical approach",
        "Design",
      ]);
    });

    fireEvent.click(within(screen.getByRole("columnheader", { name: /Target/u })).getByRole("button"));
    await waitFor((): void => {
      expect(firstCells("Proposal sections").at(0)).toBe("Compliance documentation");
    });
    expect(lastQuery(api.asked)?.sorting).toEqual([{ field: "target", direction: "desc", nulls: "last" }]);

    fireEvent.click(screen.getByRole("button", { name: /next/iu }));
    await waitFor((): void => {
      expect(firstCells("Proposal sections").at(0)).toBe("System architecture");
    });

    fireEvent.change(screen.getByRole("searchbox"), { target: { value: "Raj" } });
    await waitFor(
      (): void => {
        expect(firstCells("Proposal sections")).toEqual([
          "Algorithms and machine learning",
          "Communication protocols",
          "API documentation",
        ]);
      },
      { timeout: 3000 },
    );
    expect(lastQuery(api.asked)?.search).toBe("Raj");
    expect(api.asked.every(({ datasetId }): boolean => datasetId === "document-sections")).toBe(true);
  });

  it("has no serious accessibility problem once loaded", async () => {
    const { container } = await renderWithRows(<DataTable18Example />);

    expect(await accessibilityViolations(container)).toEqual([]);
  });
});

describe("DataTable19Example: infinite rows", () => {
  it("shows six sections and six more on Load more, each batch asked for by its cursor", async () => {
    const api = examplesApi();
    render(<DataTable19Example />, { wrapper: api.Providers });
    await waitFor((): void => {
      expect(firstCells("Proposal sections")).toHaveLength(6);
    });

    fireEvent.click(screen.getByRole("button", { name: "Load more" }));

    await waitFor((): void => {
      expect(firstCells("Proposal sections")).toHaveLength(12);
    });
    expect(api.asked.map(({ query }) => query.pagination)).toContainEqual({ kind: "cursor", cursor: "6", pageSize: 6 });
  });

  it("has no serious accessibility problem", async () => {
    const { container } = await renderWithRows(<DataTable19Example />);

    expect(await accessibilityViolations(container)).toEqual([]);
  });
});

describe("DataTable20Example: infinite rows at the end", () => {
  it("fetches a batch, then the next on Load more, until every section is loaded", async () => {
    render(<DataTable20Example />, { wrapper: ExamplesApiProviders });
    await waitFor((): void => {
      expect(firstCells("Proposal sections")).toHaveLength(6);
    });

    for (const loaded of [12, 18, 20]) {
      fireEvent.click(screen.getByRole("button", { name: "Load more" }));
      await waitFor((): void => {
        expect(firstCells("Proposal sections")).toHaveLength(loaded);
      });
    }
    expect(screen.queryByRole("button", { name: "Load more" })).toBeNull();
  });

  it("drops a request still out when the example leaves the page", async () => {
    const { unmount } = render(<DataTable20Example />, { wrapper: ExamplesApiProviders });
    unmount();

    await act(async (): Promise<void> => {
      await Promise.resolve();
    });
    expect(screen.queryByRole("table")).toBeNull();
  });

  it("has no serious accessibility problem", async () => {
    const { container } = await renderWithRows(<DataTable20Example />);

    expect(await accessibilityViolations(container)).toEqual([]);
  });
});
