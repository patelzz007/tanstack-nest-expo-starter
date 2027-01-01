// @vitest-environment jsdom
import { fireEvent, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi, type MockInstance } from "vite-plus/test";

import { DataTableFree27Example, VIRTUAL_MEMBERS } from "../data-table-free-27";
import { expectAccessible, header, renderFree, rowIds, tableNamed, watchFreeExamples } from "./data-table-free-harness";

const TABLE = "Virtualised directory";

/** The sort button in the header of the column `label`. */
function sortButton(label: string): HTMLElement {
  const button = header(TABLE, new RegExp(label, "u")).querySelector<HTMLElement>('[data-slot="data-table-sort-button"]');
  if (button === null) throw new Error(`no sort button for ${label}`);
  return button;
}

/** The layout stubs of one test, restored after it (jsdom lays nothing out). */
const layout: MockInstance[] = [];

describe("free example 27, virtualised rows", () => {
  watchFreeExamples();
  beforeEach((): void => {
    // The viewport is 400 by 800 and every measured row 40 tall, as the kit's own virtualisation tests lay it out.
    layout.push(
      vi.spyOn(Element.prototype, "clientHeight", "get").mockReturnValue(400),
      vi.spyOn(Element.prototype, "clientWidth", "get").mockReturnValue(800),
      vi.spyOn(HTMLElement.prototype, "offsetHeight", "get").mockReturnValue(40),
      vi.spyOn(Element.prototype, "scrollHeight", "get").mockReturnValue(40 * 2001),
      vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockReturnValue(new DOMRect(0, 0, 150, 40)),
    );
  });
  afterEach((): void => {
    for (const stub of layout.splice(0)) stub.mockRestore();
  });

  it("mounts only a window of the 2,000 members, first by name, and counts them all", async () => {
    renderFree(DataTableFree27Example);
    const byName = VIRTUAL_MEMBERS.toSorted((left, right): number => left.name.localeCompare(right.name, "en"));
    const mounted = rowIds(TABLE);
    expect(VIRTUAL_MEMBERS).toHaveLength(2000);
    expect(mounted.length).toBeGreaterThan(0);
    expect(mounted.length).toBeLessThan(60);
    expect(mounted.at(0)).toBe(byName.at(0)?.id);
    expect(tableNamed(TABLE).getAttribute("aria-rowcount")).toBe("2001");
    await expectAccessible();
  });

  it("sorts the whole list, not just the window, by balance", () => {
    renderFree(DataTableFree27Example);
    fireEvent.click(sortButton("Balance"));
    const richest = VIRTUAL_MEMBERS.toSorted((left, right): number => right.balance - left.balance).at(0);
    expect(rowIds(TABLE).at(0)).toBe(richest?.id);
  });

  it("widens a column from its resize handle", () => {
    renderFree(DataTableFree27Example);
    const handle = screen.getByRole("separator", { name: "Resize Role" });
    const before = Number(handle.getAttribute("aria-valuenow"));
    fireEvent.keyDown(handle, { key: "ArrowRight" });
    expect(Number(handle.getAttribute("aria-valuenow"))).toBe(before + 10);
  });
});
