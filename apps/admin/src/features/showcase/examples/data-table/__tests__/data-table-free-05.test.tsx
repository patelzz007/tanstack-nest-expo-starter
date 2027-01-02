// @vitest-environment jsdom
import { fireEvent, screen, waitFor } from "@testing-library/react";
import { describe, expect, it } from "vite-plus/test";

import { DataTableFree05Example, STRIPED_CLASS } from "../data-table-free-05";
import { expectAccessible, openingQuery, renderServed, rowIds, tableNamed, watchFreeExamples } from "./data-table-free-harness";

const TABLE = "Team members, striped";

describe("free example 5, striped rows", () => {
  watchFreeExamples();

  it("tints every other row by its place on screen", async (): Promise<void> => {
    const { asked } = await renderServed(DataTableFree05Example, TABLE);
    expect(asked.at(0)).toEqual(openingQuery([{ field: "name", direction: "desc", nulls: "last" }], 5));
    expect(tableNamed(TABLE).className).toContain(STRIPED_CLASS);
    await waitFor((): void => {
      expect(rowIds(TABLE)).toHaveLength(5);
    });
    await expectAccessible();
  });

  it("keeps striping the next page", async (): Promise<void> => {
    await renderServed(DataTableFree05Example, TABLE);
    const first = rowIds(TABLE);
    fireEvent.click(screen.getByRole("button", { name: /next page/iu }));
    await waitFor((): void => {
      expect(rowIds(TABLE)).toHaveLength(5);
    });
    await waitFor((): void => {
      expect(rowIds(TABLE)).not.toEqual(first);
    });
  });
});
