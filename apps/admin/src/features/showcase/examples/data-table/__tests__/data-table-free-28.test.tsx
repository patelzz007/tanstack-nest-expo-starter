// @vitest-environment jsdom
import type { GridSort } from "@repo/contracts";
import { fireEvent, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi, type MockInstance } from "vite-plus/test";

import { DataTableFree28Example, FEED_MEMBERS } from "../data-table-free-28";
import { idsInOrder, storedMembers } from "./data-table-free-fixtures";
import { expectAccessible, header, renderServed, rowIds, watchFreeExamples } from "./data-table-free-harness";

const TABLE = "Member feed";
const LOADED = { timeout: 5000 };

/** The 200 members of the feed's dataset. */
const FEED = storedMembers(200);

/** The layout stubs of one test, restored after it (jsdom lays nothing out). */
const layout: MockInstance[] = [];

describe("free example 28, infinite scroll", () => {
  watchFreeExamples();
  beforeEach((): void => {
    // A 400-pixel scroll box whose rows are 40 tall, as the kit's own virtualisation tests lay it out.
    layout.push(
      vi.spyOn(Element.prototype, "clientHeight", "get").mockReturnValue(400),
      vi.spyOn(Element.prototype, "clientWidth", "get").mockReturnValue(800),
      vi.spyOn(HTMLElement.prototype, "offsetHeight", "get").mockReturnValue(40),
      vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockReturnValue(new DOMRect(0, 0, 150, 40)),
    );
  });
  afterEach((): void => {
    for (const stub of layout.splice(0)) stub.mockRestore();
  });

  it("shows the first page, then appends the next one from Load more", async () => {
    const { asked } = await renderServed(DataTableFree28Example, TABLE);
    const byName: GridSort[] = [{ field: "name", direction: "asc", nulls: "last" }];
    expect(asked.at(0)).toEqual({
      datasetId: FEED_MEMBERS,
      query: {
        sorting: byName,
        filter: null,
        search: "",
        pagination: { kind: "cursor", cursor: null, pageSize: 20 },
        grouping: [],
      },
    });
    expect(rowIds(TABLE).at(0)).toBe(idsInOrder(FEED, { sorting: byName }).at(0));
    fireEvent.click(await screen.findByRole("button", { name: "Load more" }, LOADED));
    expect(await screen.findByText("20 more rows loaded", {}, LOADED)).toBeDefined();
    expect(asked.map(({ query }) => query.pagination)).toContainEqual({ kind: "cursor", cursor: "20", pageSize: 20 });
    await expectAccessible();
  });

  it("starts again from the first page of a new order", async () => {
    const { asked } = await renderServed(DataTableFree28Example, TABLE);
    const button = header(TABLE, /Balance/u).querySelector<HTMLElement>('[data-slot="data-table-sort-button"]');
    if (button === null) throw new Error("no sort button");
    fireEvent.click(button);
    const byBalance: GridSort[] = [{ field: "balance", direction: "desc", nulls: "last" }];
    await waitFor((): void => {
      expect(rowIds(TABLE).at(0)).toBe(idsInOrder(FEED, { sorting: byBalance }).at(0));
    }, LOADED);
    expect(asked.map(({ query }) => query)).toContainEqual(
      expect.objectContaining({ sorting: byBalance, pagination: { kind: "cursor", cursor: null, pageSize: 20 } }),
    );
  });
});
