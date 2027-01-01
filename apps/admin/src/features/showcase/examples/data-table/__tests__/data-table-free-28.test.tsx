// @vitest-environment jsdom
import type { GridPagination } from "@repo/contracts";
import { emptyGridQuery } from "@repo/ui-kit-logic";
import { fireEvent, screen, waitFor } from "@testing-library/react";
import type * as React from "react";
import { afterEach, beforeEach, describe, expect, it, vi, type MockInstance } from "vite-plus/test";

import { createMemberFeed, DataTableFree28Example, FEED_MEMBERS } from "../data-table-free-28";
import { expectAccessible, header, renderFree, rowIds, watchFreeExamples } from "./data-table-free-harness";

const TABLE = "Member feed";
const LOADED = { timeout: 5000 };

/** The example with a server that answers at once. */
function FastFeed(): React.JSX.Element {
  return <DataTableFree28Example latencyMs={0} />;
}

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

  it("answers cursor pages of the sorted members, and `aborted` for a cancelled query", async () => {
    const feed = createMemberFeed(FEED_MEMBERS, 0);
    const firstPage: GridPagination = { kind: "cursor", cursor: null, pageSize: 20 };
    const query = { ...emptyGridQuery(20), pagination: firstPage };
    const first = await feed.load(query, {});
    expect(first.ok && first.value.rows.length).toBe(20);
    expect(first.ok && first.value.nextCursor).toBe("20");
    const byRoleThenStatus = await feed.load(
      {
        ...query,
        sorting: [
          { field: "role", direction: "asc", nulls: "last" },
          { field: "status", direction: "desc", nulls: "last" },
        ],
      },
      {},
    );
    const roles = byRoleThenStatus.ok ? byRoleThenStatus.value.rows.map((member): string => member.role) : [];
    expect(roles).toEqual(roles.toSorted((left, right): number => left.localeCompare(right, "en")));
    const controller = new AbortController();
    const pending = createMemberFeed(FEED_MEMBERS, 10_000).load(query, { signal: controller.signal });
    controller.abort();
    expect(await pending).toEqual({ ok: false, error: { code: "aborted", message: "The query was replaced by a newer one" } });
  });

  it("shows the first page, then appends the next one from Load more", async () => {
    renderFree(FastFeed);
    await waitFor((): void => {
      expect(rowIds(TABLE).length).toBeGreaterThan(0);
    }, LOADED);
    const byName = FEED_MEMBERS.toSorted((left, right): number => left.name.localeCompare(right.name, "en"));
    expect(rowIds(TABLE).at(0)).toBe(byName.at(0)?.id);
    fireEvent.click(await screen.findByRole("button", { name: "Load more" }, LOADED));
    expect(await screen.findByText("20 more rows loaded", {}, LOADED)).toBeDefined();
    await expectAccessible();
  });

  it("starts again from the first page of a new order", async () => {
    renderFree(FastFeed);
    await waitFor((): void => {
      expect(rowIds(TABLE).length).toBeGreaterThan(0);
    }, LOADED);
    const button = header(TABLE, /Balance/u).querySelector<HTMLElement>('[data-slot="data-table-sort-button"]');
    if (button === null) throw new Error("no sort button");
    fireEvent.click(button);
    const richest = FEED_MEMBERS.toSorted((left, right): number => right.balance - left.balance).at(0);
    await waitFor((): void => {
      expect(rowIds(TABLE).at(0)).toBe(richest?.id);
    }, LOADED);
  });
});
