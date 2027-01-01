// @vitest-environment jsdom
import { fireEvent, screen, waitFor } from "@testing-library/react";
import { describe, expect, it } from "vite-plus/test";

import { DataTableFree03Example } from "../data-table-free-03";
import { expectAccessible, openingQuery, renderServed, rowIds, watchFreeExamples } from "./data-table-free-harness";

const TABLE = "Team members, dense";

/** The density the table's root says it draws. */
function drawnDensity(): string | null {
  return document.querySelector("[data-slot=data-table-root]")?.getAttribute("data-density") ?? null;
}

describe("free example 3, dense layout", () => {
  watchFreeExamples();

  it("opens in the compact density, five rows a page", async (): Promise<void> => {
    const { asked } = await renderServed(DataTableFree03Example, TABLE);
    expect(asked.at(0)).toEqual(openingQuery([{ field: "name", direction: "desc", nulls: "last" }], 5));
    expect(drawnDensity()).toBe("compact");
    await waitFor((): void => {
      expect(rowIds(TABLE)).toHaveLength(5);
    });
    await expectAccessible();
  });

  it("switches to the default density from the Density menu", async (): Promise<void> => {
    await renderServed(DataTableFree03Example, TABLE);
    fireEvent.click(screen.getByRole("button", { name: /Density/u }));
    fireEvent.click(await screen.findByRole("menuitemradio", { name: "Default" }));
    expect(drawnDensity()).toBe("default");
  });
});
