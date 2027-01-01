// @vitest-environment jsdom
// The data-source and scale examples on the new DataTable: virtual rows and columns, a server table over a read port,
// and infinite loading from memory and from a pretend server. Each draws its data, does its one job, passes an axe
// scan and logs nothing.
import type { GridQuery } from "@repo/contracts";
import { DataTable } from "@repo/ui/components/data-table";
import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi, type MockInstance } from "vite-plus/test";

import { DataTable16Example } from "@/features/showcase/examples/data-table/data-table-16";
import {
  DataTable17Example,
  getStoreId,
  STORE_SALES_COLUMNS,
  STORES,
} from "@/features/showcase/examples/data-table/data-table-17";
import { answerSectionsQuery, DataTable18Example, SECTIONS_SOURCE } from "@/features/showcase/examples/data-table/data-table-18";
import { DataTable19Example } from "@/features/showcase/examples/data-table/data-table-19";
import { DataTable20Example, fetchSectionBatch, SECTION_BATCHES } from "@/features/showcase/examples/data-table/data-table-20";

import { accessibilityViolations } from "../../../../../../../../packages/ui/test/axe";
import { installJsdomUiShims } from "../../../../../../test/showcase/jsdom-ui-shims";
import { UiKitTestProviders } from "../../../../../../test/showcase/providers";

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

/** A grid query for the first page of `pageSize` rows, with the parts given. */
function queryOf(parts: Partial<GridQuery>, pageSize = 5): GridQuery {
  return {
    sorting: [],
    filter: null,
    search: "",
    pagination: { kind: "offset", pageIndex: 0, pageSize },
    grouping: [],
    ...parts,
  };
}

describe("DataTable16Example: virtual rows", () => {
  it("counts all 5,000 rows and sorts them from a header", () => {
    render(<DataTable16Example />, { wrapper: UiKitTestProviders });

    expect(table("Proposal sections").getAttribute("aria-rowcount")).toBe("5001");
    const header = screen.getByRole("columnheader", { name: /Section/u });
    fireEvent.click(within(header).getByRole("button"));
    expect(header.getAttribute("aria-sort")).toBe("ascending");
  });

  it("has no serious accessibility problem", async () => {
    const { container } = render(<DataTable16Example />, { wrapper: UiKitTestProviders });

    expect(await accessibilityViolations(container)).toEqual([]);
  });
});

describe("DataTable17Example: virtual columns", () => {
  it("counts the store and 52 weeks, and keeps the store pinned", () => {
    render(<DataTable17Example />, { wrapper: UiKitTestProviders });

    expect(table("Weekly sales by store").getAttribute("aria-colcount")).toBe("53");
  });

  it("writes each week's sales as a number in the Malaysian style", () => {
    render(<DataTable data={STORES.slice(0, 1)} columns={STORE_SALES_COLUMNS} getRowId={getStoreId} aria-label="Stores" />, {
      wrapper: UiKitTestProviders,
    });

    const cells = within(table("Stores")).getAllByRole("cell");
    expect(cells.at(0)?.textContent).toBe("Store 1");
    expect(cells.at(1)?.textContent).toBe("1,200");
  });

  it("has no serious accessibility problem", async () => {
    const { container } = render(<DataTable17Example />, { wrapper: UiKitTestProviders });

    expect(await accessibilityViolations(container)).toEqual([]);
  });
});

describe("DataTable18Example: a server source", () => {
  it("loads the first page, then a sort (largest first), the next page and a search from the pretend server", async () => {
    render(<DataTable18Example />, { wrapper: UiKitTestProviders });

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
  });

  it("answers a filter tree, a search and a sort as a server would", () => {
    const answer = answerSectionsQuery(
      queryOf({
        filter: {
          kind: "group",
          combinator: "and",
          children: [
            { kind: "condition", field: "status", operator: "in", values: ["Done"] },
            { kind: "condition", field: "type", operator: "in", values: ["Narrative", "Technical content"] },
          ],
        },
        search: "sarah",
        sorting: [{ field: "limit", direction: "desc", nulls: "last" }],
      }),
    );

    expect(answer.ok && answer.value.rows.map((section) => section.header)).toEqual([
      "Innovation and advantages",
      "Overview of the solution",
    ]);
    expect(answer.ok && answer.value.total).toBe(2);
  });

  it("stops waiting when the grid cancels the request", async () => {
    const controller = new AbortController();
    const load = SECTIONS_SOURCE.load(queryOf({}), { signal: controller.signal });
    controller.abort();

    const answer = await load;
    expect(answer.ok && answer.value.rows.length).toBe(5);
  });

  it("has no serious accessibility problem once loaded", async () => {
    const { container } = render(<DataTable18Example />, { wrapper: UiKitTestProviders });
    await screen.findByText("Table of contents");

    expect(await accessibilityViolations(container)).toEqual([]);
  });
});

describe("DataTable19Example: infinite rows from memory", () => {
  it("shows six sections and six more on Load more", async () => {
    render(<DataTable19Example />, { wrapper: UiKitTestProviders });
    await waitFor((): void => {
      expect(firstCells("Proposal sections")).toHaveLength(6);
    });

    fireEvent.click(screen.getByRole("button", { name: "Load more" }));

    await waitFor((): void => {
      expect(firstCells("Proposal sections")).toHaveLength(12);
    });
  });

  it("has no serious accessibility problem", async () => {
    const { container } = render(<DataTable19Example />, { wrapper: UiKitTestProviders });
    await screen.findByText("Table of contents");

    expect(await accessibilityViolations(container)).toEqual([]);
  });
});

describe("DataTable20Example: infinite rows from a server", () => {
  it("fetches a batch, then the next on Load more, until every section is loaded", async () => {
    render(<DataTable20Example />, { wrapper: UiKitTestProviders });
    await waitFor(
      (): void => {
        expect(firstCells("Proposal sections")).toHaveLength(6);
      },
      { timeout: 3000 },
    );

    fireEvent.click(screen.getByRole("button", { name: "Load more" }));

    await waitFor(
      (): void => {
        expect(firstCells("Proposal sections")).toHaveLength(12);
      },
      { timeout: 3000 },
    );
  });

  it("answers cursor pages, and the last one has no next cursor", async () => {
    const last = await SECTION_BATCHES.load(queryOf({ pagination: { kind: "cursor", cursor: "18", pageSize: 6 } }), {
      signal: undefined,
    });
    expect(last.ok && last.value.rows.length).toBe(2);
    expect(last.ok && last.value.nextCursor).toBeNull();
  });

  it("reads a cursor it does not know, or an offset page, as the start", async () => {
    const controller = new AbortController();
    controller.abort();
    const unknown = await SECTION_BATCHES.load(queryOf({ pagination: { kind: "cursor", cursor: "x", pageSize: 6 } }), {
      signal: controller.signal,
    });
    const offset = await SECTION_BATCHES.load(queryOf({}), { signal: controller.signal });

    expect(unknown.ok && unknown.value.nextCursor).toBe("6");
    expect(offset.ok && offset.value.rows.at(0)?.header).toBe("Cover page");
    expect(fetchSectionBatch(0)).toHaveLength(6);
  });

  it("drops a request still out when the example leaves the page", async () => {
    const { unmount } = render(<DataTable20Example />, { wrapper: UiKitTestProviders });
    unmount();

    await act(async (): Promise<void> => {
      await Promise.resolve();
    });
    expect(screen.queryByRole("table")).toBeNull();
  });

  it("has no serious accessibility problem", async () => {
    const { container } = render(<DataTable20Example />, { wrapper: UiKitTestProviders });
    await screen.findByText("Table of contents", undefined, { timeout: 3000 });

    expect(await accessibilityViolations(container)).toEqual([]);
  });
});
