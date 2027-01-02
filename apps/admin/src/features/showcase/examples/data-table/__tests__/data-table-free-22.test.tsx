// @vitest-environment jsdom
import type { TeamMemberRow } from "@repo/contracts/showcase";
import { toastMessage } from "@repo/ui/components/toast";
import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import userEvent, { type UserEvent } from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi, type Mock } from "vite-plus/test";

import {
  copyMemberId,
  DataTableFree22Example,
  DIRECTORY_IDS_TO_ADD,
  DIRECTORY_MEMBERS,
  STATUS_FILTER_OPTIONS,
} from "../data-table-free-22";
import { countStored, idsInOrder, serveStored, STORED_MEMBERS } from "./data-table-free-fixtures";
import {
  expectAccessible,
  lastQuery,
  openingQuery,
  type RenderedFree,
  renderServed,
  rowIds,
  tableNamed,
  watchFreeExamples,
} from "./data-table-free-harness";

const TABLE = "Team members";

/** The member ids sorted by name, from Z to A, as the directory opens. */
const BY_NAME_DESC = idsInOrder(STORED_MEMBERS, { sorting: [{ field: "name", direction: "desc", nulls: "last" }] });

/** Renders the directory over the API's rows and counts. */
async function renderDirectory(): Promise<RenderedFree> {
  return renderServed(DataTableFree22Example, TABLE, serveStored, { facets: countStored });
}

/** A member of the directory by id. */
function memberOf(id: string | undefined): TeamMemberRow {
  const found = STORED_MEMBERS.find((member): boolean => member.id === id);
  if (found === undefined) throw new Error(`no member ${String(id)}`);
  return found;
}

/** The counts `faceting()` writes beside the Status filter's options, read from its open list. */
async function statusCounts(user: UserEvent): Promise<readonly number[]> {
  await user.click(screen.getByRole("button", { name: "Status" }));
  const dialog = await screen.findByRole("dialog");
  // The popover takes focus once it has opened, and only from then does Escape close it: a key pressed sooner, as a
  // busy machine can make it, is lost and the list stays open.
  await waitFor((): void => {
    expect(dialog.contains(document.activeElement)).toBe(true);
  });
  const counts = [...dialog.querySelectorAll('[data-slot="data-table-filter-option"]')].map((option): number =>
    Number(/(\d+)$/u.exec(option.textContent)?.at(1) ?? "0"),
  );
  await user.keyboard("{Escape}");
  await waitFor((): void => {
    expect(screen.queryByRole("dialog")).toBeNull();
  });
  return counts;
}

/** Puts `text` in the search box in one input, as a paste does: the search runs once, not once a letter. */
async function search(user: UserEvent, text: string): Promise<void> {
  await user.click(screen.getByRole("searchbox", { name: "Search rows" }));
  await user.paste(text);
}

/** The sum of `counts`. */
function sumOf(counts: readonly number[]): number {
  return counts.reduce((sum, count): number => sum + count, 0);
}

/** Puts a clipboard on the navigator whose write resolves, or rejects when `fails`. */
function stubClipboard(fails: boolean): Mock<() => Promise<void>> {
  const writeText = vi.fn((): Promise<void> => (fails ? Promise.reject(new Error("denied")) : Promise.resolve()));
  Object.defineProperty(navigator, "clipboard", { configurable: true, value: { writeText } });
  return writeText;
}

afterEach((): void => {
  Reflect.deleteProperty(navigator, "clipboard");
});

describe("free example 22, search, a status filter, ticks and a row menu", () => {
  watchFreeExamples();

  it("opens with its toolbar, a checkbox and a menu per row, and counts per status", async () => {
    const user = userEvent.setup();
    const { asked, facets } = await renderDirectory();
    // The ten members not added yet are left out on the server.
    expect(asked.at(0)).toEqual({
      ...openingQuery([{ field: "name", direction: "desc", nulls: "last" }], 5, DIRECTORY_MEMBERS),
      query: {
        ...openingQuery([{ field: "name", direction: "desc", nulls: "last" }], 5).query,
        filter: {
          kind: "group",
          combinator: "and",
          children: [{ kind: "condition", field: "id", operator: "notIn", values: [...DIRECTORY_IDS_TO_ADD] }],
        },
      },
    });
    expect(rowIds(TABLE)).toEqual(BY_NAME_DESC.slice(0, 5));
    expect(screen.getByRole("searchbox", { name: "Search rows" })).toBeDefined();
    expect(screen.getByRole("button", { name: "Status" })).toBeDefined();
    expect(screen.getByRole("button", { name: "Columns" })).toBeDefined();
    const first = memberOf(BY_NAME_DESC.at(0));
    expect(screen.getByRole("checkbox", { name: `Select row ${first.name}` })).toBeDefined();
    expect(screen.getByRole("button", { name: `Actions for ${first.name}` })).toBeDefined();
    expect(sumOf(await statusCounts(user))).toBe(60);
    expect(facets.at(0)?.datasetId).toBe(DIRECTORY_MEMBERS);
    await expectAccessible();
  });

  it("counts each status among the members the search leaves", async () => {
    const user = userEvent.setup();
    await renderDirectory();
    const target = memberOf(BY_NAME_DESC.at(3));
    await search(user, target.email);
    await waitFor((): void => {
      expect(rowIds(TABLE)).toEqual([target.id]);
    });
    const counts = await statusCounts(user);
    expect(sumOf(counts)).toBe(1);
    expect(counts.at(STATUS_FILTER_OPTIONS.findIndex((option): boolean => option.value === target.status))).toBe(1);
  });

  it("searches every column", async () => {
    const user = userEvent.setup();
    await renderDirectory();
    const target = memberOf(BY_NAME_DESC.at(7));
    await search(user, target.name);
    await waitFor((): void => {
      expect(rowIds(TABLE)).toEqual([target.id]);
    });
  });

  it("finds a member by e-mail, though the E-mail column starts hidden", async () => {
    const user = userEvent.setup();
    await renderDirectory();
    const target = memberOf(BY_NAME_DESC.at(9));
    expect(screen.queryByRole("columnheader", { name: /E-mail/u })).toBeNull();
    await search(user, target.email);
    await waitFor((): void => {
      expect(rowIds(TABLE)).toEqual([target.id]);
    });
  });

  it("narrows to the statuses ticked in the Status filter", async () => {
    const user = userEvent.setup();
    const { asked } = await renderDirectory();
    await user.click(screen.getByRole("button", { name: "Status" }));
    const blocked = STATUS_FILTER_OPTIONS.find((option): boolean => option.value === "blocked");
    await user.click(screen.getByRole("button", { name: new RegExp(`^${blocked?.label ?? "?"}`, "u") }));
    const ids = STORED_MEMBERS.filter((member): boolean => member.status === "blocked").map((member): string => member.id);
    await waitFor((): void => {
      expect(rowIds(TABLE).every((id): boolean => ids.includes(id))).toBe(true);
    });
    expect(rowIds(TABLE).length).toBe(Math.min(5, ids.length));
    expect(JSON.stringify(lastQuery(asked)?.filter)).toContain('"values":["blocked"]');
  });

  it("ticks a row and every row of the page", async () => {
    await renderDirectory();
    const first = memberOf(BY_NAME_DESC.at(0));
    const box = screen.getByRole("checkbox", { name: `Select row ${first.name}` });
    fireEvent.click(box);
    expect(box.getAttribute("aria-checked")).toBe("true");
    fireEvent.click(screen.getByRole("checkbox", { name: "Select all rows on this page" }));
    const table = tableNamed(TABLE);
    expect(within(table).getAllByRole("checkbox", { checked: true }).length).toBeGreaterThanOrEqual(5);
  });

  it("removes a member from the row menu", async () => {
    const { asked } = await renderDirectory();
    const first = memberOf(BY_NAME_DESC.at(0));
    fireEvent.click(screen.getByRole("button", { name: `Actions for ${first.name}` }));
    fireEvent.click(await screen.findByRole("menuitem", { name: "Remove member" }));
    await waitFor((): void => {
      expect(rowIds(TABLE)).not.toContain(first.id);
    });
    expect(screen.getByText("59 members")).toBeDefined();
    expect(JSON.stringify(lastQuery(asked)?.filter)).toContain(first.id);
  });

  it("copies a member's id from the row menu", async () => {
    const writeText = stubClipboard(false);
    await renderDirectory();
    const first = memberOf(BY_NAME_DESC.at(0));
    fireEvent.click(screen.getByRole("button", { name: `Actions for ${first.name}` }));
    fireEvent.click(await screen.findByRole("menuitem", { name: "Copy ID" }));
    expect(writeText).toHaveBeenCalledWith(first.id);
  });

  it("adds a member from the header until every one is in", async () => {
    const { asked } = await renderDirectory();
    const add = screen.getByRole("button", { name: "Add member" });
    for (let press = 0; press < DIRECTORY_IDS_TO_ADD.length; press += 1) fireEvent.click(add);
    expect(screen.getByText("70 members")).toBeDefined();
    // Every member is listed, so the server is asked for them all.
    await waitFor((): void => {
      expect(lastQuery(asked)?.filter).toBeNull();
    });
    expect(add.hasAttribute("disabled")).toBe(true);
  });

  it("hides a column from its header menu, and resizes one with its handle", async () => {
    await renderDirectory();
    const handle = within(tableNamed(TABLE)).getByRole("separator", { name: "Resize Role" });
    const before = Number(handle.getAttribute("aria-valuenow"));
    fireEvent.keyDown(handle, { key: "ArrowRight" });
    expect(Number(handle.getAttribute("aria-valuenow"))).toBeGreaterThan(before);
    fireEvent.click(screen.getByRole("button", { name: "Options for Role" }));
    fireEvent.click(await screen.findByRole("menuitem", { name: "Hide column" }));
    expect(tableNamed(TABLE).querySelector('th[data-column-id="role"]')).toBeNull();
  });
});

describe("copying a member's id", () => {
  it("says in a toast that it was copied, or that it could not be", async () => {
    const success = vi.spyOn(toastMessage, "success");
    const failure = vi.spyOn(toastMessage, "error");
    stubClipboard(false);
    await copyMemberId("MEM-0001");
    expect(success).toHaveBeenCalledWith({ title: "ID copied", description: "MEM-0001" });
    stubClipboard(true);
    await copyMemberId("MEM-0002");
    expect(failure).toHaveBeenCalledWith({ title: "The ID could not be copied", description: "MEM-0002" });
    success.mockRestore();
    failure.mockRestore();
  });
});
