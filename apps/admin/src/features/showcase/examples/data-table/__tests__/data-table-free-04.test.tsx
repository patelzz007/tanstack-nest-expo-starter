// @vitest-environment jsdom
import { fireEvent, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vite-plus/test";

import { BORDERLESS_CLASS, DataTableFree04Example, presenceOf } from "../data-table-free-04";
import { STORED_MEMBERS } from "./data-table-free-fixtures";
import {
  expectAccessible,
  header,
  openingQuery,
  renderServed,
  rowIds,
  tableNamed,
  watchFreeExamples,
} from "./data-table-free-harness";

const TABLE = "Team members without borders";

describe("free example 4, borderless rows", () => {
  watchFreeExamples();

  it("draws the rows without dividers, and says each member's presence in words", async (): Promise<void> => {
    const { asked } = await renderServed(DataTableFree04Example, TABLE);
    expect(asked.at(0)).toEqual(openingQuery([{ field: "name", direction: "desc", nulls: "last" }], 5));
    expect(tableNamed(TABLE).className).toContain(BORDERLESS_CLASS);
    const first = STORED_MEMBERS.find((member): boolean => member.id === rowIds(TABLE).at(0));
    expect(first).toBeDefined();
    const row = document.querySelector<HTMLElement>(`tr[data-row-id="${first?.id ?? ""}"]`);
    expect(row?.textContent).toContain(`, ${presenceOf(first?.presence ?? "offline").label}`);
    expect(screen.getAllByText("Active").length).toBeGreaterThan(0);
    await expectAccessible();
  });

  it("names every presence and gives each its own tone", async (): Promise<void> => {
    expect([presenceOf("online"), presenceOf("away"), presenceOf("offline")]).toEqual([
      { label: "Online", className: "bg-success" },
      { label: "Away", className: "bg-warning" },
      { label: "Offline", className: "bg-muted-foreground" },
    ]);
  });

  it("sorts by status when its header is pressed", async (): Promise<void> => {
    await renderServed(DataTableFree04Example, TABLE);
    fireEvent.click(within(header(TABLE, /Status/u)).getByRole("button"));
    expect(header(TABLE, /Status/u).getAttribute("aria-sort")).toBe("ascending");
  });
});
