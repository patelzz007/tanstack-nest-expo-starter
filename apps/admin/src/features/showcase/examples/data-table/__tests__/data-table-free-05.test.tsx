// @vitest-environment jsdom
import { fireEvent, screen } from "@testing-library/react";
import { describe, expect, it } from "vite-plus/test";

import { DataTableFree05Example, STRIPED_CLASS } from "../data-table-free-05";
import { expectAccessible, renderFree, rowIds, tableNamed, watchFreeExamples } from "./data-table-free-harness";

const TABLE = "Team members, striped";

describe("free example 5, striped rows", () => {
  watchFreeExamples();

  it("tints every other row by its place on screen", async () => {
    renderFree(DataTableFree05Example);
    expect(tableNamed(TABLE).className).toContain(STRIPED_CLASS);
    expect(rowIds(TABLE)).toHaveLength(5);
    await expectAccessible();
  });

  it("keeps striping the next page", () => {
    renderFree(DataTableFree05Example);
    const first = rowIds(TABLE);
    fireEvent.click(screen.getByRole("button", { name: /next page/iu }));
    expect(rowIds(TABLE)).toHaveLength(5);
    expect(rowIds(TABLE)).not.toEqual(first);
  });
});
