// @vitest-environment jsdom
// The examples of the Basics and Acting-on-rows groups that hold state over time: the five states of a server table,
// rows moved by hand, and cells edited in place (on the Spreadsheet). Each passes an axe scan and logs nothing.
import { cleanup, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Suspense } from "react";
import { afterEach, beforeEach, describe, expect, it, vi, type MockInstance } from "vite-plus/test";
import type { z } from "zod";

import {
  DataTable6Example,
  SECTIONS_DATASET,
  validateSectionCell,
  validateSectionTitle,
} from "@/features/showcase/examples/data-table/data-table-6";
import { DataTable7Example, moveWrites, ORDERED_SECTIONS_DATASET } from "@/features/showcase/examples/data-table/data-table-7";
import { DataTable15Example } from "@/features/showcase/examples/data-table/data-table-15";

import { accessibilityViolations } from "../../../../../../../../packages/ui/test/axe";
import { installJsdomUiShims } from "../../../../../../test/showcase/jsdom-ui-shims";
import { liveExamplesApi } from "../../../../../../test/showcase/live-showcase-api";
import { lastQuery } from "../../../../../../test/showcase/stored-showcase-data";
import { ExamplesApiProviders, STORED_SECTIONS } from "./data-table-examples-api";

installJsdomUiShims();

let consoleError: MockInstance<typeof console.error>;

beforeEach((): void => {
  consoleError = vi.spyOn(console, "error").mockImplementation((): void => undefined);
});

afterEach((): void => {
  cleanup();
  vi.restoreAllMocks();
  expect(consoleError).not.toHaveBeenCalled();
});

/** The ids of the body rows on screen, in order. */
function rowIds(): readonly string[] {
  return screen.getAllByRole("row").flatMap((row): readonly string[] => {
    const id = row.getAttribute("data-row-id");
    return id === null ? [] : [id];
  });
}

/** The table's failed-load message in its body, if it shows one. */
function errorMessage(): HTMLElement | null {
  return document.querySelector<HTMLElement>('tbody [data-slot="data-table-error"]');
}

const SIX_IDS = STORED_SECTIONS.slice(0, 6).map((section): string => section.id);
const FIVE_IDS = SIX_IDS.slice(0, 5);

describe("DataTable15Example", () => {
  it("starts loading, then shows the rows, an update in flight, the empty message and an error that recovers", async () => {
    const user = userEvent.setup();
    const { container } = render(<DataTable15Example />, { wrapper: ExamplesApiProviders });
    expect(screen.getByText("Loading rows")).toBeTruthy();
    expect(await accessibilityViolations(container)).toEqual([]);

    await user.click(screen.getByRole("button", { name: "Ready" }));
    await waitFor(() => expect(rowIds()).toEqual(FIVE_IDS));

    await user.click(screen.getByRole("button", { name: "Refreshing" }));
    await waitFor(() => expect(screen.getByText("Showing earlier results while the new ones load")).toBeTruthy());
    await waitFor(() => expect(rowIds()).toEqual(FIVE_IDS));

    await user.click(screen.getByRole("button", { name: "Empty" }));
    await waitFor(() => expect(screen.getByText("No sections yet")).toBeTruthy());
    await user.click(screen.getByRole("button", { name: "Add section" }));
    await waitFor(() => expect(screen.getByRole("button", { name: "Ready" }).getAttribute("aria-pressed")).toBe("true"));

    await user.click(screen.getByRole("button", { name: "Error" }));
    // The message has no live role of its own: the table says it once, through its one polite region.
    await waitFor(() => expect(errorMessage()?.textContent).toContain("The sections could not be loaded."));
    await user.click(within(errorMessage() ?? document.body).getByRole("button", { name: "Try again" }));
    await waitFor(() => expect(screen.getByRole("button", { name: "Ready" }).getAttribute("aria-pressed")).toBe("true"));
    await waitFor(() => expect(rowIds()).toEqual(FIVE_IDS));
  });

  it("shows the rows kept while refreshing, straight from the first load", async () => {
    const user = userEvent.setup();
    render(<DataTable15Example />, { wrapper: ExamplesApiProviders });

    await user.click(screen.getByRole("button", { name: "Refreshing" }));
    await waitFor(() => expect(screen.getByText("Showing earlier results while the new ones load")).toBeTruthy());
    await waitFor(() => expect(rowIds()).toEqual(FIVE_IDS));
    await user.click(screen.getByRole("button", { name: "Refreshing" }));
    await user.click(screen.getByRole("button", { name: "First load" }));
  });
});

describe("DataTable7Example", () => {
  it("moves a row down with its button through the API, and has no serious accessibility problem", async () => {
    const user = userEvent.setup();
    const api = liveExamplesApi();
    const { container } = render(<DataTable7Example />, { wrapper: api.Providers });
    await waitFor(() => expect(rowIds()).toEqual(SIX_IDS));
    expect(lastQuery(api.asked)?.sorting).toEqual([{ field: "order", direction: "asc", nulls: "last" }]);

    await user.click(screen.getByRole("button", { name: "Move Cover page down" }));

    await waitFor(() => expect(rowIds()).toEqual(["s-2", "s-1", "s-3", "s-4", "s-5", "s-6"]));
    expect(api.rows(ORDERED_SECTIONS_DATASET).map((row) => [row["id"], row["order"]])).toEqual([
      ["s-1", 2],
      ["s-2", 1],
      ["s-3", 3],
      ["s-4", 4],
      ["s-5", 5],
      ["s-6", 6],
    ]);
    expect(await accessibilityViolations(container)).toEqual([]);
  });

  it("writes a move as the row to go before, or none to go last", () => {
    expect(moveWrites({ type: "row.move", commandId: "c", rowId: "s-3", beforeRowId: "s-1" })).toEqual([
      { kind: "move", datasetId: "section-order", rowId: "s-3", beforeRowId: "s-1", version: null },
    ]);
    expect(moveWrites({ type: "row.move", commandId: "c", rowId: "s-1", beforeRowId: null })).toEqual([
      { kind: "move", datasetId: "section-order", rowId: "s-1", beforeRowId: null, version: null },
    ]);
  });
});

describe("DataTable6Example", () => {
  beforeEach((): void => {
    // A browser box for the sheet, so its row window has rows.
    vi.spyOn(HTMLElement.prototype, "clientHeight", "get").mockReturnValue(420);
    vi.spyOn(HTMLElement.prototype, "clientWidth", "get").mockReturnValue(1024);
  });

  /** A cell by its row and column index on the sheet. */
  function cell(row: number, column: number): HTMLElement {
    const found = screen
      .getByRole("grid")
      .querySelector<HTMLElement>(`[data-row-index="${String(row)}"][data-column-index="${String(column)}"]`);
    if (found === null) throw new Error(`no cell ${String(row)}, ${String(column)}`);
    return found;
  }

  it("saves an edit to the API, refuses an empty title, and sends an undo back", async () => {
    const user = userEvent.setup();
    const api = liveExamplesApi();
    // The sections are read from the API first: the preview frame's Suspense boundary waits for them.
    const { container } = render(
      <Suspense fallback={null}>
        <DataTable6Example />
      </Suspense>,
      { wrapper: api.Providers },
    );
    expect(await screen.findByText("Each edit is saved as you make it; Undo takes it back.")).toBeTruthy();
    const sectionOn = (rowId: string): Readonly<Record<string, z.core.util.JSONType>> | undefined =>
      api.rows(SECTIONS_DATASET).find((row) => row["id"] === rowId);

    await user.click(cell(0, 2));
    await user.keyboard("7{Enter}");
    await waitFor((): void => {
      expect(sectionOn("s-1")?.["target"]).toBe(7);
    });
    expect(cell(0, 2).textContent).toBe("7");

    await user.dblClick(cell(1, 0));
    const editor = screen.getByRole("textbox", { name: /Edit/u });
    await user.clear(editor);
    await user.keyboard("{Enter}");
    expect(editor.getAttribute("aria-invalid")).toBe("true");
    await user.keyboard("Contents{Enter}");
    await waitFor((): void => {
      expect(sectionOn("s-2")?.["header"]).toBe("Contents");
    });

    await user.keyboard("{Control>}z{/Control}");
    await waitFor((): void => {
      expect(sectionOn("s-2")?.["header"]).toBe(STORED_SECTIONS.at(1)?.header);
    });
    expect(await accessibilityViolations(container)).toEqual([]);
  });

  it("checks titles and page counts, and lets the other columns be", () => {
    const input = { sheetId: "data", rowId: "s-1", columnId: "header", value: "  ", text: "  " };
    expect(validateSectionTitle("Cover")).toBeUndefined();
    expect(validateSectionCell(input)).toEqual({ ok: false, message: "A section needs a title" });
    expect(validateSectionCell({ ...input, value: "Cover", text: "Cover" })).toEqual({ ok: true });
    expect(validateSectionCell({ ...input, columnId: "target", value: 1.5, text: "1.5" })).toEqual({
      ok: false,
      message: "A page count is a whole number of pages",
    });
    expect(validateSectionCell({ ...input, columnId: "limit", value: 3, text: "3" })).toEqual({ ok: true });
    expect(validateSectionCell({ ...input, columnId: "reviewer" })).toEqual({ ok: true });
  });
});
