// @vitest-environment jsdom
import type { GridPage, GridQuery, ShowcaseRow } from "@repo/contracts";
import type { TeamMemberRow } from "@repo/contracts/showcase";
import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { describe, expect, it } from "vite-plus/test";

import { type AskedQuery, fakeShowcaseApi } from "../../../../../../test/showcase/fake-showcase-api";
import { DataTableFree34Example, SERVER_MEMBER_COUNT, SERVER_MEMBERS } from "../data-table-free-34";
import { expectAccessible, header, rowIds, watchFreeExamples } from "./data-table-free-harness";

const TABLE = "Members on the server";
/** Longer than the search's debounce. */
const ANSWER = { timeout: 5000 };
const BLOCKED = 37;

/** A member the fake server holds, numbered. */
function member(index: number): TeamMemberRow {
  const id = `MEM-${String(index).padStart(3, "0")}`;
  return {
    id,
    name: `Member ${String(index)}`,
    initials: "ME",
    email: `member${String(index)}@example.com`,
    company: "Orthavi Foods",
    department: "Engineering",
    team: "Platform",
    role: "Software engineer",
    country: "Malaysia",
    countryCode: "MY",
    flag: "🇲🇾",
    status: index % 2 === 0 ? "active" : "blocked",
    presence: "online",
    balance: index * 100,
    transactions: index,
    joinedAt: 1_700_000_000_000,
    lastActiveAt: 1_700_000_000_000,
    bio: "Looks after the release pipeline.",
  };
}

/** The rows of a page as the wire carries them. */
function wire(rows: readonly TeamMemberRow[]): ShowcaseRow[] {
  return rows.map((row: TeamMemberRow): ShowcaseRow => ({ ...row }));
}

/**
 * The fake server's answer: five members numbered by the page, so each page is told apart; a filter narrows the
 * count, and a search finds the one member it names.
 */
function answer({ query }: AskedQuery): GridPage<ShowcaseRow> {
  const { pagination, search, filter } = query;
  if (search !== "") return { rows: wire([member(999)]), total: 1, nextCursor: null };
  const page = pagination.kind === "offset" ? pagination.pageIndex : 0;
  const sorted = query.sorting.at(0)?.field === "balance" ? 100 : 0;
  const rows = [1, 2, 3, 4, 5].map((at: number): TeamMemberRow => member(sorted + page * 5 + at));
  return { rows: wire(rows), total: filter === null ? SERVER_MEMBER_COUNT : BLOCKED, nextCursor: null };
}

/** The ids of five members from `first` on. */
function idsFrom(first: number): string[] {
  return [0, 1, 2, 3, 4].map((offset: number): string => member(first + offset).id);
}

/** The last query the table sent. */
function lastQuery(asked: readonly AskedQuery[]): GridQuery | undefined {
  return asked.at(-1)?.query;
}

/** Picks an option of an open Base UI select. */
function pick(name: string): void {
  const option = screen.getByRole("option", { name });
  act((): void => {
    fireEvent.pointerDown(option, { pointerType: "mouse" });
    fireEvent.click(option);
  });
}

describe("free example 34, a table the API sorts, filters, searches and pages", () => {
  watchFreeExamples();

  it("says it is loading, then shows the API's first page and counts every member", async () => {
    const { asked, Providers } = fakeShowcaseApi(answer);
    render(<DataTableFree34Example />, { wrapper: Providers });
    expect(screen.getByText("Loading rows")).toBeDefined();
    await waitFor((): void => {
      expect(rowIds(TABLE)).toEqual(idsFrom(1));
    }, ANSWER);
    expect(screen.getByText(`1–5 of ${String(SERVER_MEMBER_COUNT)}`)).toBeDefined();
    expect(asked.at(0)).toEqual({
      datasetId: SERVER_MEMBERS,
      query: {
        sorting: [{ field: "name", direction: "asc", nulls: "last" }],
        filter: null,
        search: "",
        pagination: { kind: "offset", pageIndex: 0, pageSize: 5 },
        grouping: [],
      },
    });
    await expectAccessible();
  });

  it("asks the API for the next page, a new order, a status and a search", async () => {
    const { asked, Providers } = fakeShowcaseApi(answer);
    render(<DataTableFree34Example />, { wrapper: Providers });
    await waitFor((): void => {
      expect(rowIds(TABLE)).toHaveLength(5);
    }, ANSWER);

    fireEvent.click(screen.getByRole("button", { name: "Next page" }));
    await waitFor((): void => {
      expect(rowIds(TABLE)).toEqual(idsFrom(6));
    }, ANSWER);
    // The adapter also reads the page after the one shown, so moving on shows it at once.
    expect(asked.map(({ query }) => query.pagination)).toContainEqual({ kind: "offset", pageIndex: 1, pageSize: 5 });

    fireEvent.click(within(header(TABLE, /^Balance/u)).getByRole("button", { name: /^Balance/u }));
    await waitFor((): void => {
      expect(lastQuery(asked)?.sorting.at(0)?.field).toBe("balance");
    }, ANSWER);

    act((): void => {
      fireEvent.click(screen.getByRole("combobox", { name: /Status/u }));
    });
    pick("Blocked");
    await waitFor((): void => {
      expect(screen.getByText(`1–5 of ${String(BLOCKED)}`)).toBeDefined();
    }, ANSWER);
    expect(JSON.stringify(lastQuery(asked)?.filter)).toContain('"blocked"');

    fireEvent.change(screen.getByRole("searchbox", { name: "Search rows" }), { target: { value: "Member 999" } });
    await waitFor((): void => {
      expect(rowIds(TABLE)).toEqual([member(999).id]);
    }, ANSWER);
    expect(lastQuery(asked)?.search).toBe("Member 999");
  });

  it("shows the API's refusal, with a way to try again", async () => {
    const { Providers } = fakeShowcaseApi((): null => null);
    render(<DataTableFree34Example />, { wrapper: Providers });
    await waitFor((): void => {
      expect(screen.getByRole("button", { name: /try again/iu })).toBeDefined();
    }, ANSWER);
  });
});
