// @vitest-environment jsdom
// The CSV import recipe used: a column remapped from its header changes which lines will import, a short line reads
// its missing cells as empty, new text puts every column back on its guessed field, and each line is marked as one
// that will import or one that will be skipped. The customers are the API's, on a fake that keeps the rows added.
import { gridApplied, gridRejected } from "@repo/ui-kit-logic";
import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Suspense } from "react";
import { afterEach, beforeEach, describe, expect, it, vi, type MockInstance } from "vite-plus/test";

import {
  csvLines,
  type Customer,
  DataTableRecipeCsvImport,
  guessTarget,
  importRowStatus,
  commitOutcomeOf,
  CUSTOMERS_DATASET,
  customerWrites,
  newCustomers,
  readyCustomers,
  reviewRows,
  SAMPLE_CSV,
} from "@/features/showcase/examples/data-table/data-table-recipe-csv-import";

import { accessibilityViolations } from "../../../../../../../../packages/ui/test/axe";
import { choose } from "../../../../../../../../packages/ui/test/choose";
import { installJsdomUiShims } from "../../../../../../test/showcase/jsdom-ui-shims";
import { liveExamplesApi } from "../../../../../../test/showcase/live-showcase-api";
import { tableSettled } from "./data-table-examples-api";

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

/** The recipe on an API of its own that keeps the customers added, once its tables have their rows. */
async function renderImport(): Promise<{ readonly container: HTMLElement; readonly api: ReturnType<typeof liveExamplesApi> }> {
  const api = liveExamplesApi();
  // Under a boundary, as the showcase renders it: the customers' emails are read before the first render.
  const { container } = render(
    <Suspense fallback="Loading the dataset">
      <DataTableRecipeCsvImport />
    </Suspense>,
    { wrapper: api.Providers },
  );
  await screen.findByRole("table", { name: "Customers" });
  await tableSettled();
  return { container, api };
}

/** The header choices that map each column to a field. */
function mappingSelects(): HTMLElement[] {
  return screen.getAllByRole("combobox", { name: /^Field for column /u });
}

/** Puts new text in the CSV box. */
function paste(text: string): void {
  act((): void => {
    fireEvent.change(screen.getByRole("textbox", { name: "CSV" }), { target: { value: text } });
  });
}

describe("DataTableRecipeCsvImport", (): void => {
  it("has no serious accessibility problem", async () => {
    const { container } = await renderImport();

    expect(await accessibilityViolations(container)).toEqual([]);
  });

  it("marks the sample's lines as importing or skipped, with the reason", async () => {
    await renderImport();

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

  it("remaps a column, reads a short line's missing cells as empty, and re-guesses for new text", async (): Promise<void> => {
    const user = userEvent.setup();
    await renderImport();

    paste(RAGGED_CSV);
    const [nameColumn, emailColumn] = mappingSelects();
    expect(nameColumn?.textContent).toContain("Name");
    expect(emailColumn?.textContent).toContain("Email");
    expect(screen.getByText("1 of 2 lines will import.")).toBeTruthy();

    // The email column skipped: no line has an email any more.
    await choose(user, emailColumn ?? document.body, "Skip column");
    expect(mappingSelects().at(1)?.textContent).toContain("Skip column");
    // The same select, not a remounted one, so it keeps focus through the change.
    expect(mappingSelects().at(1)).toBe(emailColumn);
    expect(screen.getByText("0 of 2 lines will import.")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Import 0" }).hasAttribute("disabled")).toBe(true);

    // New text drops the override: the column is guessed again.
    paste(`${RAGGED_CSV}\n`);
    expect(mappingSelects().at(1)?.textContent).toContain("Email");
  });

  it("shows nothing to import for empty text", async () => {
    await renderImport();

    paste("");

    expect(screen.getByText("0 of 0 lines will import.")).toBeTruthy();
  });

  it("adds the lines that will import to the customers on the API, once however often Import is pressed", async () => {
    const { api } = await renderImport();
    const customers = screen.getByRole("table", { name: "Customers" });
    expect(screen.getByText("2 customers. Add the lines above, or import a CSV file.")).toBeTruthy();

    fireEvent.click(screen.getByRole("button", { name: "Import 2" }));
    await waitFor(() => expect(within(customers).getByText("aisha@example.com")).toBeTruthy());
    expect(within(customers).getByText("Ortega, Ben")).toBeTruthy();
    await waitFor(() => expect(screen.getByText("4 customers. Add the lines above, or import a CSV file.")).toBeTruthy());
    fireEvent.click(screen.getByRole("button", { name: "Import 2" }));
    await tableSettled();
    expect(screen.getByText("4 customers. Add the lines above, or import a CSV file.")).toBeTruthy();
    expect(api.rows(CUSTOMERS_DATASET).map((row) => row["id"])).toEqual(["C-001", "C-002", "C-003", "C-004"]);
  });

  it("imports a CSV file through the kit's dialog, refusing an email the customers have already", async () => {
    const user = userEvent.setup();
    await renderImport();

    await user.click(screen.getByRole("button", { name: "Import" }));
    const dialog = await screen.findByRole("dialog", { name: "Import records" });
    const file = new File(
      ["Name,E-mail,Plan\nZed Ali,zed@example.com,team\nFarah Again,farah@example.com,team\n"],
      "customers.csv",
      {
        type: "text/csv",
      },
    );
    await user.upload(within(dialog).getByLabelText("File to import"), file);
    await user.click(await within(dialog).findByRole("button", { name: "Import 2 rows" }));

    expect(await within(dialog).findByText("Imported 1 record.")).toBeTruthy();
    expect(within(dialog).getByText("1 row was not imported.")).toBeTruthy();
    await user.keyboard("{Escape}");
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    const customers = screen.getByRole("table", { name: "Customers" });
    await waitFor(() => expect(within(customers).getByText("zed@example.com")).toBeTruthy());
    expect(within(customers).getAllByText("farah@example.com")).toHaveLength(1);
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

  it("turns the lines that will import into customers, each email once", () => {
    const [, ...lines] = csvLines(RAGGED_CSV);
    const ada: Customer = { name: "Ada Lovelace", email: "ada@example.com", plan: "team" };
    // The short line has no email or plan, so it makes no customer.
    expect(readyCustomers(lines, ["name", "email", "plan"])).toEqual([ada]);
    expect(newCustomers(new Set(["ada@example.com"]), [ada])).toEqual([]);
    expect(newCustomers(new Set(), [ada, ada])).toEqual([ada]);
    expect(customerWrites([ada])).toEqual([
      {
        kind: "add",
        datasetId: CUSTOMERS_DATASET,
        values: { name: "Ada Lovelace", email: "ada@example.com", plan: "team" },
        draftId: "ada@example.com",
      },
    ]);
  });

  it("reads how a save of a batch ended: committed, or failed to be tried again", () => {
    expect(commitOutcomeOf(gridApplied("c-1"))).toEqual({ kind: "committed", rejected: [] });
    expect(commitOutcomeOf(gridRejected("c-1", "Down"))).toEqual({ kind: "failed", message: "Down", retryable: true });
    expect(commitOutcomeOf({ kind: "conflict", commandId: "c-1", conflicts: [], cells: [] })).toMatchObject({ kind: "failed" });
  });
});
