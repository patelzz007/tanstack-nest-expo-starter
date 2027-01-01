// @vitest-environment jsdom
import { fireEvent, screen, waitFor } from "@testing-library/react";
import { describe, expect, it } from "vite-plus/test";

import { DataTableFree23Example } from "../data-table-free-23";
import { countStored, serveStored, STORED_MEMBERS } from "./data-table-free-fixtures";
import { expectAccessible, renderServed, rowIds, tableNamed, watchFreeExamples } from "./data-table-free-harness";

const TABLE = "Team members";

describe("free example 23, the directory in compact rows", () => {
  watchFreeExamples();

  it("opens compact, in a frame with its title, and without resize handles", async () => {
    const { asked } = await renderServed(DataTableFree23Example, TABLE, serveStored, { facets: countStored });
    expect(asked.at(0)?.datasetId).toBe("team-members-70");
    expect(screen.getByText("Team members")).toBeDefined();
    expect(document.querySelector('[data-slot="data-table-root"]')?.getAttribute("data-density")).toBe("compact");
    expect(screen.queryAllByRole("separator", { name: /^Resize /u })).toEqual([]);
    expect(rowIds(TABLE)).toHaveLength(5);
    await expectAccessible();
  });

  it("keeps the directory's work: removing a member and adding one", async () => {
    await renderServed(DataTableFree23Example, TABLE, serveStored, { facets: countStored });
    const first = STORED_MEMBERS.find((member): boolean => member.id === rowIds(TABLE).at(0));
    fireEvent.click(screen.getByRole("button", { name: `Actions for ${first?.name ?? ""}` }));
    fireEvent.click(await screen.findByRole("menuitem", { name: "Remove member" }));
    await waitFor((): void => {
      expect(rowIds(TABLE)).not.toContain(first?.id);
    });
    expect(screen.getByText("59 members, compact rows")).toBeDefined();
    fireEvent.click(screen.getByRole("button", { name: "Add member" }));
    expect(screen.getByText("60 members, compact rows")).toBeDefined();
    expect(tableNamed(TABLE).querySelector('th[data-column-id="status"]')).not.toBeNull();
  });
});
