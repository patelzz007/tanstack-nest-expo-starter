// @vitest-environment jsdom
import { fireEvent, screen, waitFor } from "@testing-library/react";
import { describe, expect, it } from "vite-plus/test";

import { DataTableFree17Example } from "../data-table-free-17";
import { expectAccessible, openingQuery, renderServed, rowIds, tableNamed, watchFreeExamples } from "./data-table-free-harness";

const TABLE = "Team members";

describe("free example 17, sticky header", () => {
  watchFreeExamples();

  it("shows ten members in a bounded scroll box whose header sticks to its top", async (): Promise<void> => {
    const { asked } = await renderServed(DataTableFree17Example, TABLE);
    expect(asked.at(0)).toEqual(openingQuery([{ field: "name", direction: "desc", nulls: "last" }], 10));
    await waitFor((): void => {
      expect(rowIds(TABLE)).toHaveLength(10);
    });
    const viewport = document.querySelector<HTMLElement>('[data-slot="data-table-viewport"]');
    expect(viewport?.style.maxHeight).toBe("24rem");
    expect(tableNamed(TABLE).querySelector("thead")?.className).toContain("sticky");
    await expectAccessible();
  });

  it("shows more rows a page when the page size grows", async (): Promise<void> => {
    await renderServed(DataTableFree17Example, TABLE);
    fireEvent.click(screen.getByRole("button", { name: /next page/iu }));
    expect(screen.getByText("11–20 of 60")).toBeDefined();
  });
});
