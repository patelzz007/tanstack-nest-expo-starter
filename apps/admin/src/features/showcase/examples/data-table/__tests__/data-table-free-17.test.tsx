// @vitest-environment jsdom
import { fireEvent, screen } from "@testing-library/react";
import { describe, expect, it } from "vite-plus/test";

import { DataTableFree17Example } from "../data-table-free-17";
import { expectAccessible, renderFree, rowIds, tableNamed, watchFreeExamples } from "./data-table-free-harness";

const TABLE = "Team members";

describe("free example 17, sticky header", () => {
  watchFreeExamples();

  it("shows ten members in a bounded scroll box whose header sticks to its top", async () => {
    renderFree(DataTableFree17Example);
    expect(rowIds(TABLE)).toHaveLength(10);
    const viewport = document.querySelector<HTMLElement>('[data-slot="data-table-viewport"]');
    expect(viewport?.style.maxHeight).toBe("24rem");
    expect(tableNamed(TABLE).querySelector("thead")?.className).toContain("sticky");
    await expectAccessible();
  });

  it("shows more rows a page when the page size grows", () => {
    renderFree(DataTableFree17Example);
    fireEvent.click(screen.getByRole("button", { name: /next page/iu }));
    expect(screen.getByText("11–20 of 60")).toBeDefined();
  });
});
