// @vitest-environment jsdom
import { fireEvent, screen } from "@testing-library/react";
import { describe, expect, it } from "vite-plus/test";

import { DataTableFree29Example } from "../data-table-free-29";
import { FREE_MEMBERS } from "../data-table-free-members";
import { expectAccessible, renderFree, rowIds, watchFreeExamples } from "./data-table-free-harness";

const TABLE = "Members with pinned rows";
const BY_NAME = FREE_MEMBERS.toSorted((left, right): number => left.name.localeCompare(right.name, "en"));
const BY_BALANCE = FREE_MEMBERS.toSorted((left, right): number => right.balance - left.balance);

/** The ids of the rows pinned to `side`. */
function pinnedIds(side: "top" | "bottom"): string[] {
  return Array.from(
    document.querySelectorAll<HTMLElement>(`tr[data-row-id][data-pinned="${side}"]`),
    (row): string => row.dataset["rowId"] ?? "",
  );
}

describe("free example 29, row pinning", () => {
  watchFreeExamples();

  it("opens with the first member by name pinned above the rows sorted by balance", async () => {
    renderFree(DataTableFree29Example);
    const pinned = BY_NAME.at(0);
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
    renderFree(DataTableFree29Example);
    const richest = BY_BALANCE.find((member): boolean => member.id !== BY_NAME.at(0)?.id);
    if (richest === undefined) throw new Error("no member");
    fireEvent.click(screen.getByRole("button", { name: `Pin ${richest.name}` }));
    fireEvent.click(await screen.findByRole("menuitem", { name: "Pin to bottom" }));
    expect(pinnedIds("bottom")).toEqual([richest.id]);
    expect(rowIds(TABLE).at(-1)).toBe(richest.id);
  });
});
