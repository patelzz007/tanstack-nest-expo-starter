// @vitest-environment jsdom
import { emptyGridQuery } from "@repo/ui-kit-logic";
import { act, fireEvent, screen, waitFor, within } from "@testing-library/react";
import { describe, expect, it } from "vite-plus/test";

import { teamMembersDataset, type TeamMemberRow } from "@/features/showcase/sample-data/data-grid";

import { DataTableFree34Example, membersServer, SERVER_MEMBER_COUNT } from "../data-table-free-34";
import { expectAccessible, header, renderFree, rowIds, watchFreeExamples } from "./data-table-free-harness";

const TABLE = "Members on the server";
/** Longer than the server's pause and the search's debounce together. */
const ANSWER = { timeout: 5000 };
const ROWS: readonly TeamMemberRow[] = teamMembersDataset.rows({ size: SERVER_MEMBER_COUNT }).toArray();

/** The member ids in name order, A to Z. */
function idsByName(rows: readonly TeamMemberRow[]): string[] {
  return rows.toSorted((left, right): number => left.name.localeCompare(right.name, "en")).map((row): string => row.id);
}

/** Picks an option of an open Base UI select. */
function pick(name: string): void {
  const option = screen.getByRole("option", { name });
  act((): void => {
    fireEvent.pointerDown(option, { pointerType: "mouse" });
    fireEvent.click(option);
  });
}

describe("free example 34, a server-side table", () => {
  watchFreeExamples();

  it("says it is loading, then shows the server's first page and counts every member", async () => {
    renderFree(DataTableFree34Example);
    expect(screen.getByText("Loading rows")).toBeDefined();
    await waitFor((): void => {
      expect(rowIds(TABLE)).toEqual(idsByName(ROWS).slice(0, 5));
    }, ANSWER);
    expect(screen.getByText(`1–5 of ${String(SERVER_MEMBER_COUNT)}`)).toBeDefined();
    await expectAccessible();
  });

  it("asks the server for the next page, a new order, a search and a status", async () => {
    renderFree(DataTableFree34Example);
    await waitFor((): void => {
      expect(rowIds(TABLE)).toHaveLength(5);
    }, ANSWER);

    fireEvent.click(screen.getByRole("button", { name: "Next page" }));
    await waitFor((): void => {
      expect(rowIds(TABLE)).toEqual(idsByName(ROWS).slice(5, 10));
    }, ANSWER);

    fireEvent.click(within(header(TABLE, /^Balance/u)).getByRole("button", { name: /^Balance/u }));
    const byBalance = ROWS.toSorted((left, right): number => right.balance - left.balance).map((row): string => row.id);
    await waitFor((): void => {
      expect(rowIds(TABLE)).toEqual(byBalance.slice(0, 5));
    }, ANSWER);

    act((): void => {
      fireEvent.click(screen.getByRole("combobox", { name: /Status/u }));
    });
    pick("Blocked");
    const blocked = ROWS.filter((row): boolean => row.status === "blocked");
    await waitFor((): void => {
      expect(screen.getByText(`1–5 of ${String(blocked.length)}`)).toBeDefined();
    }, ANSWER);

    const someone = blocked.at(0);
    fireEvent.change(screen.getByRole("searchbox", { name: "Search rows" }), { target: { value: someone?.name ?? "?" } });
    await waitFor((): void => {
      expect(rowIds(TABLE)).toEqual([someone?.id]);
    }, ANSWER);
  });

  it("answers a cancelled query with aborted, and a query it cannot plan with invalid-query", async () => {
    const server = membersServer(ROWS, 50);
    const controller = new AbortController();
    const pending = server.load(emptyGridQuery(5), { signal: controller.signal });
    controller.abort();
    expect(await pending).toEqual({ ok: false, error: { code: "aborted", message: "The query was replaced by a newer one" } });
    const unplanned = await membersServer(ROWS, 0).load(
      { ...emptyGridQuery(5), sorting: [{ field: "email", direction: "asc", nulls: "last" }] },
      {},
    );
    expect(unplanned.ok).toBe(false);
  });
});
