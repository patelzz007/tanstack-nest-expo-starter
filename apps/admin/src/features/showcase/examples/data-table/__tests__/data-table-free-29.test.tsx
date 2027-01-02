// @vitest-environment jsdom
import { fireEvent, screen } from "@testing-library/react";
import { describe, expect, it } from "vite-plus/test";

import { DataTableFree29Example, PINNED_AT_START } from "../data-table-free-29";
import { STORED_MEMBERS } from "./data-table-free-fixtures";
import { expectAccessible, openingQuery, renderServed, rowIds, watchFreeExamples } from "./data-table-free-harness";

const TABLE = "Members with pinned rows";
const BY_BALANCE = STORED_MEMBERS.toSorted((left, right): number => right.balance - left.balance);

/** The ids of the rows pinned to `side`. */
function pinnedIds(side: "top" | "bottom"): string[] {
  return Array.from(
    document.querySelectorAll<HTMLElement>(`tr[data-row-id][data-pinned="${side}"]`),
    (row): string => row.dataset["rowId"] ?? "",
  );
}

describe("free example 29, row pinning", () => {
  watchFreeExamples();

  it("opens with a member pinned above the rows sorted by balance", async () => {
    const { asked } = await renderServed(DataTableFree29Example, TABLE);
    expect(asked.at(0)).toEqual(openingQuery([{ field: "balance", direction: "desc", nulls: "last" }], 10));
    const pinned = STORED_MEMBERS.find((member): boolean => member.id === PINNED_AT_START.at(0));
    expect(pinnedIds("top")).toEqual([pinned?.id]);
    expect(rowIds(TABLE).at(0)).toBe(pinned?.id);
    expect(rowIds(TABLE).slice(1, 4)).toEqual(
      BY_BALANCE.filter((member): boolean => member.id !== pinned?.id)
        .slice(0, 3)
        .map((member): string => member.id),
    );
    await expectAccessible();
  });

  it("pins a row to the bottom from its menu", async () => {
    await renderServed(DataTableFree29Example, TABLE);
    const richest = BY_BALANCE.find((member): boolean => member.id !== PINNED_AT_START.at(0));
    if (richest === undefined) throw new Error("no member");
    fireEvent.click(screen.getByRole("button", { name: `Pin ${richest.name}` }));
    fireEvent.click(await screen.findByRole("menuitem", { name: "Pin to bottom" }));
    expect(pinnedIds("bottom")).toEqual([richest.id]);
    expect(rowIds(TABLE).at(-1)).toBe(richest.id);
  });
});
