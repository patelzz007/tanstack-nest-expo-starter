// @vitest-environment jsdom
import { fireEvent, screen } from "@testing-library/react";
import { describe, expect, it } from "vite-plus/test";

import { DataTableFreeBordersExample } from "../data-table-free-borders";
import { expectAccessible, renderServed, tableNamed, watchFreeExamples } from "./data-table-free-harness";

const TABLE = "Members";

/** The divider side of every cell of the first body row, `-` for none. */
function firstRowSides(): readonly string[] {
  const row = tableNamed(TABLE).querySelector("tbody tr[data-row-id]");
  if (row === null) {
    throw new Error("no body row");
  }
  return [...row.children].map((cell): string => cell.getAttribute("data-column-border") ?? "-");
}

describe("free example, bordered columns", () => {
  watchFreeExamples();

  it("opens with a line between every column, the pinned edges drawing their own", async (): Promise<void> => {
    await renderServed(DataTableFreeBordersExample, TABLE);
    await expectAccessible();
    // tick | name (start edge) | role, team, company, status, transactions, joined | balance (end edge)
    expect(firstRowSides()).toEqual(["end", "-", "end", "end", "end", "end", "end", "-", "-"]);
    const work = screen.getByRole("columnheader", { name: /Work/u });
    expect(work.getAttribute("data-column-border")).toBe("end");
    expect(work.getAttribute("colspan")).toBe("3");
  });

  it("turns the lines off and on with its switch", async (): Promise<void> => {
    await renderServed(DataTableFreeBordersExample, TABLE);
    const toggle = screen.getByRole("switch", { name: "Column borders" });
    expect(toggle.getAttribute("aria-checked")).toBe("true");
    fireEvent.click(toggle);
    expect(toggle.getAttribute("aria-checked")).toBe("false");
    expect(tableNamed(TABLE).querySelectorAll("[data-column-border]")).toHaveLength(0);
    fireEvent.click(toggle);
    expect(firstRowSides()).toContain("end");
  });
});
