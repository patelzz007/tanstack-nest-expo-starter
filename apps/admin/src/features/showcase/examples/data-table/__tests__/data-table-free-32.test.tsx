// @vitest-environment jsdom
import { fireEvent, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";

import { DataTableFree32Example, MATRIX_ROWS, weekHeader, weekScore } from "../data-table-free-32";
import { STORED_MATRIX } from "./data-table-free-fixtures";
import {
  bodyRows,
  cellText,
  expectAccessible,
  header,
  openingQuery,
  renderServed,
  tableNamed,
  watchFreeExamples,
} from "./data-table-free-harness";

const TABLE = "Weekly performance scores";

describe("free example 32, a performance matrix windowed both ways", () => {
  watchFreeExamples();

  // jsdom lays nothing out: give the scroll box a 480 by 1024 viewport, as a browser would, so the windows have rows
  // and columns to mount.
  const undo: (() => void)[] = [];
  beforeEach((): void => {
    const height = vi.spyOn(Element.prototype, "clientHeight", "get").mockReturnValue(480);
    const width = vi.spyOn(Element.prototype, "clientWidth", "get").mockReturnValue(1024);
    const offset = vi.spyOn(HTMLElement.prototype, "offsetHeight", "get").mockReturnValue(33);
    undo.push(
      (): void => height.mockRestore(),
      (): void => width.mockRestore(),
      (): void => offset.mockRestore(),
    );
  });
  afterEach((): void => {
    for (const restore of undo.splice(0)) restore();
  });

  it("counts every row and column but mounts only a window of them, compact, with the person and the total pinned", async () => {
    const { asked } = await renderServed(DataTableFree32Example, TABLE);
    expect(asked.at(0)).toEqual(openingQuery([], 1000, MATRIX_ROWS));
    const table = tableNamed(TABLE);
    expect(STORED_MATRIX).toHaveLength(1000);
    expect(table.getAttribute("aria-rowcount")).toBe("1001");
    expect(table.getAttribute("aria-colcount")).toBe("39");
    const rows = bodyRows(TABLE);
    expect(rows.length).toBeGreaterThan(0);
    expect(rows.length).toBeLessThan(100);
    const first = STORED_MATRIX.at(0);
    expect(cellText(first?.id ?? "", "name")).toContain(first?.name ?? "?");
    expect(cellText(first?.id ?? "", "total")).toBe((first?.total ?? 0).toLocaleString("en-MY"));
    expect(document.querySelector('[data-density="compact"]')).not.toBeNull();
    expect(header(TABLE, /^Person/u).dataset["pinned"]).toBe("start");
    expect(header(TABLE, /^Total/u).dataset["pinned"]).toBe("end");
    const weeks = Array.from(table.querySelectorAll("thead th[data-column-id^=week]"));
    expect(weeks.length).toBeGreaterThan(0);
    expect(weeks.length).toBeLessThan(36);
    await expectAccessible();
  });

  it("asks the API for the thousand rows by their total, largest first", async () => {
    const { asked } = await renderServed(DataTableFree32Example, TABLE);
    fireEvent.click(within(header(TABLE, /^Total/u)).getByRole("button", { name: /^Total, Sort/u }));
    const largest = STORED_MATRIX.toSorted((left, right): number => right.total - left.total).at(0);
    await waitFor((): void => {
      expect(bodyRows(TABLE).at(0)?.dataset["rowId"]).toBe(largest?.id);
    });
    expect(asked.at(-1)?.query.sorting).toEqual([{ field: "total", direction: "desc", nulls: "last" }]);
  });

  it("does not offer to sort by a week, which the API cannot", async () => {
    await renderServed(DataTableFree32Example, TABLE);
    const week = tableNamed(TABLE).querySelector<HTMLElement>("thead th[data-column-id=week1]");
    expect(week?.querySelector('[data-slot="data-table-sort-button"]')).toBeNull();
  });

  it("names each week by the day its Monday falls on, and leaves a week with no score empty", () => {
    expect(weekHeader("2026-01-05")).toBe("5 Jan");
    expect(weekHeader("2026-09-07")).toBe("7 Sept");
    const first = STORED_MATRIX.at(0);
    expect(first === undefined ? "none" : weekScore(first, "1999-01-04")).toBeNull();
  });
});
