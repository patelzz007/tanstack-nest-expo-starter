// @vitest-environment jsdom
// The CSV import recipe used: a column remapped from its header changes which lines will import, a short line reads
// its missing cells as empty, new text puts every column back on its guessed field, and each line is marked as one
// that will import or one that will be skipped.
import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi, type MockInstance } from "vite-plus/test";

import {
  csvLines,
  DataTableRecipeCsvImport,
  guessTarget,
  importRowStatus,
  reviewRows,
  SAMPLE_CSV,
} from "@/features/showcase/examples/data-table/data-table-recipe-csv-import";

import { accessibilityViolations } from "../../../../../../../../packages/ui/test/axe";
import { installJsdomUiShims } from "../../../../../../test/showcase/jsdom-ui-shims";
import { UiKitTestProviders } from "../../../../../../test/showcase/providers";

/** A heading row, a full line, and a line one cell short. */
const RAGGED_CSV = "name,email,plan\nAda Lovelace,ada@example.com,team\nGrace Hopper";

installJsdomUiShims();

let consoleError: MockInstance<typeof console.error>;

beforeEach((): void => {
  consoleError = vi.spyOn(console, "error").mockImplementation((): void => undefined);
});

afterEach((): void => {
  cleanup();
  expect(consoleError).not.toHaveBeenCalled();
  consoleError.mockRestore();
});

/** The header selects that map each column to a field. */
function mappingSelects(): HTMLSelectElement[] {
  return screen.getAllByRole("combobox").filter((element): element is HTMLSelectElement => element instanceof HTMLSelectElement);
}

/** Puts new text in the CSV box. */
function paste(text: string): void {
  act((): void => {
    fireEvent.change(screen.getByRole("textbox", { name: "CSV" }), { target: { value: text } });
  });
}

describe("DataTableRecipeCsvImport", (): void => {
  it("has no serious accessibility problem", async () => {
    const { container } = render(<DataTableRecipeCsvImport />, { wrapper: UiKitTestProviders });

    expect(await accessibilityViolations(container)).toEqual([]);
  });

  it("marks the sample's lines as importing or skipped, with the reason", () => {
    render(<DataTableRecipeCsvImport />, { wrapper: UiKitTestProviders });

    expect(screen.getByText("2 of 5 lines will import.")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Import 2" })).toBeTruthy();
    const table = screen.getByRole("table", { name: "Lines to import" });
    // A quoted field with a comma and doubled quotes reads back whole.
    expect(within(table).getByText("Ortega, Ben")).toBeTruthy();
    const chen = within(table).getByText("chen-at-example.com").closest("tr");
    expect(chen?.getAttribute("data-status")).toBe("deleted");
    expect(within(table).getByText("Email is not valid")).toBeTruthy();
    const aisha = within(table).getByText("aisha@example.com").closest("tr");
    expect(aisha?.getAttribute("data-status")).toBe("saved");
  });

  it("remaps a column, reads a short line's missing cells as empty, and re-guesses for new text", (): void => {
    render(<DataTableRecipeCsvImport />, { wrapper: UiKitTestProviders });

    paste(RAGGED_CSV);
    const [nameColumn, emailColumn] = mappingSelects();
    expect(nameColumn?.value).toBe("name");
    expect(emailColumn?.value).toBe("email");
    expect(screen.getByText("1 of 2 lines will import.")).toBeTruthy();

    // The email column skipped: no line has an email any more.
    act((): void => {
      fireEvent.change(emailColumn ?? document.body, { target: { value: "ignore" } });
    });
    expect(mappingSelects().at(1)?.value).toBe("ignore");
    // The same select, not a remounted one, so it keeps focus through the change.
    expect(mappingSelects().at(1)).toBe(emailColumn);
    expect(screen.getByText("0 of 2 lines will import.")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Import 0" }).hasAttribute("disabled")).toBe(true);

    // New text drops the override: the column is guessed again.
    paste(`${RAGGED_CSV}\n`);
    expect(mappingSelects().at(1)?.value).toBe("email");
  });

  it("shows nothing to import for empty text", () => {
    render(<DataTableRecipeCsvImport />, { wrapper: UiKitTestProviders });

    paste("");

    expect(screen.getByText("0 of 0 lines will import.")).toBeTruthy();
  });

  it("splits lines, guesses fields and checks each line", () => {
    expect(csvLines('a,"b, c"\r\n\r\n , \r\nd,e')).toEqual([
      ["a", "b, c"],
      ["d", "e"],
    ]);
    expect(guessTarget(" Email ")).toBe("email");
    expect(guessTarget("Notes")).toBe("ignore");
    const [, ...lines] = csvLines(SAMPLE_CSV);
    const rows = reviewRows(lines, ["name", "email", "plan", "ignore"]);
    expect(rows.map((row) => importRowStatus(row.problem))).toEqual(["saved", "saved", "deleted", "deleted", "deleted"]);
    expect(rows.map((row) => row.problem)).toEqual([
      null,
      null,
      "Email is not valid",
      "Name is missing",
      "Plan must be starter, team or business",
    ]);
  });
});
