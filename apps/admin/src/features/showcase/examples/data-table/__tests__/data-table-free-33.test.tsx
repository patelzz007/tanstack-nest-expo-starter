// @vitest-environment jsdom
import { act, fireEvent, screen, waitFor, within } from "@testing-library/react";
import { describe, expect, it } from "vite-plus/test";

import { DataTableFree33Example, ORDER_COPY, ORDER_LANGUAGES, type OrderCopy } from "../data-table-free-33";
import { FREE_ORDERS } from "../data-table-free-orders";
import { idsInOrder, STORED_ORDERS } from "./data-table-free-fixtures";
import {
  cellText,
  expectAccessible,
  header,
  openingQuery,
  renderServed,
  rowIds,
  tableNamed,
  watchFreeExamples,
} from "./data-table-free-harness";

const ORDERS = STORED_ORDERS;
/** Long enough for a language pack's chunk to load. */
const LOADED = { timeout: 5000 };

/** Picks a language on the toggle, and waits while its language pack loads. */
async function pickLanguage(name: string): Promise<void> {
  await act(async (): Promise<void> => {
    fireEvent.click(screen.getByRole("button", { name }));
    await Promise.resolve();
  });
}

/** Every message of one language, each counted branch included: what a screen reader may hear from the table. */
function everyMessage(copy: OrderCopy): readonly string[] {
  return [
    copy.grid.columnMenu("Total"),
    copy.sorting.priority(1, 2),
    copy.sorting.sorted("Total", "asc", 1, 1),
    copy.sorting.sorted("Total", "desc", 1, 1),
    copy.sorting.cleared("Total"),
    copy.pagination.range(1, 5, 80),
    copy.pagination.range(1, 5, null),
    copy.pagination.pageRows(1),
    copy.pagination.pageRows(5),
    copy.pagination.page(1, 16),
    copy.pagination.page(1, null),
    copy.pagination.rows(1, 5),
    copy.pagination.pageSizeChanged(10),
    copy.rowSelection.selectRow("SO-00001"),
    copy.rowSelection.pageSelected(5),
    copy.rowSelection.selectAllMatching(80),
    copy.rowSelection.selectAllMatching(null),
    copy.rowSelection.allMatchingSelected(80, 0),
    copy.rowSelection.allMatchingSelected(null, 0),
    copy.rowSelection.selectedCount(3),
    copy.rowSelection.selectedCount(null),
    copy.columnPinning.pinned("Total", "start"),
    copy.columnPinning.pinned("Total", "end"),
    copy.columnPinning.unpinned("Total"),
  ];
}

describe("free example 33, a table in the reader's language", () => {
  watchFreeExamples();

  it("opens in English, with money in ringgit", async () => {
    const { asked } = await renderServed(DataTableFree33Example, "Orders");
    expect(asked.at(0)).toEqual(openingQuery([], 5, FREE_ORDERS));
    const first = ORDERS.at(0);
    expect(rowIds("Orders")).toEqual(ORDERS.slice(0, 5).map((order): string => order.id));
    expect(cellText(first?.id ?? "", "total")).toMatch(/^RM/u);
    expect(screen.getByRole("navigation", { name: "Pages" })).toBeDefined();
    expect(screen.getByRole("checkbox", { name: "Select every order on this page" })).toBeDefined();
    await expectAccessible();
  });

  it("swaps every word for Malay, keeping the ticks and the order", async () => {
    await renderServed(DataTableFree33Example, "Orders");
    fireEvent.click(within(header("Orders", /^Total/u)).getByRole("button", { name: /^Total/u }));
    // The API answers with the orders by total, largest first.
    await waitFor((): void => {
      expect(rowIds("Orders")).toEqual(
        idsInOrder(ORDERS, { sorting: [{ field: "total", direction: "desc", nulls: "last" }] }).slice(0, 5),
      );
    });
    const shown = rowIds("Orders");
    const ticked = shown.at(0) ?? "?";
    fireEvent.click(screen.getByRole("checkbox", { name: `Select order ${ticked}` }));
    fireEvent.click(screen.getByRole("button", { name: "Next page" }));

    await pickLanguage("Bahasa Melayu");
    await waitFor((): void => {
      expect(tableNamed("Pesanan")).toBeDefined();
    }, LOADED);
    expect(rowIds("Pesanan")).toEqual(shown);
    expect(header("Pesanan", /^Jumlah/u).getAttribute("aria-sort")).toBe("descending");
    expect(screen.getByRole("navigation", { name: "Halaman" })).toBeDefined();
    expect(screen.getByRole("button", { name: "Halaman seterusnya" })).toBeDefined();
    expect(screen.getByRole("checkbox", { name: `Pilih pesanan ${ticked}` }).getAttribute("aria-checked")).toBe("true");
    expect(screen.getByText(ORDER_COPY.ms.description).closest("[lang]")?.getAttribute("lang")).toBe("ms");
    await expectAccessible();
  });

  it("swaps every word for Simplified Chinese, statuses and headers included, and back to English", async () => {
    await renderServed(DataTableFree33Example, "Orders");
    await pickLanguage("中文");
    await waitFor((): void => {
      expect(tableNamed("订单")).toBeDefined();
    }, LOADED);
    expect(header("订单", /^客户/u)).toBeDefined();
    const first = ORDERS.at(0);
    expect(cellText(first?.id ?? "", "status")).toBe(first === undefined ? "" : ORDER_COPY["zh-Hans"].statuses[first.status]);
    expect(screen.getByRole("button", { name: "下一页" })).toBeDefined();
    await pickLanguage("English");
    await waitFor((): void => {
      expect(tableNamed("Orders")).toBeDefined();
    }, LOADED);
  });

  it("keeps the language when its own toggle is pressed again", async () => {
    await renderServed(DataTableFree33Example, "Orders");
    await pickLanguage("English");
    expect(tableNamed("Orders")).toBeDefined();
    expect(screen.getByRole("button", { name: "English" }).getAttribute("aria-pressed")).toBe("true");
  });

  it("says every message in each language, in words of its own", () => {
    const spoken = ORDER_LANGUAGES.map((language): readonly string[] => everyMessage(ORDER_COPY[language]));
    spoken.forEach((messages): void => {
      messages.forEach((message): void => {
        expect(message.trim()).not.toBe("");
      });
    });
    const [english, malay, chinese] = spoken;
    english?.forEach((message, position): void => {
      expect(malay?.at(position)).not.toBe(message);
      expect(chinese?.at(position)).not.toBe(message);
    });
  });
});
