// @vitest-environment jsdom
// The file browser recipe used: a folder opens from its name, a file's name is plain text, and the crumbs walk back up.
// Each folder is read from the API (#51): the open folder is a scope joined to the table's query.
import { cleanup, fireEvent, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi, type MockInstance } from "vite-plus/test";

import { DataTableRecipeFileBrowser } from "@/features/showcase/examples/data-table/data-table-recipe-file-browser";

import { installJsdomUiShims } from "../../../../../../test/showcase/jsdom-ui-shims";
import { renderWithRows } from "./data-table-examples-api";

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

describe("DataTableRecipeFileBrowser", (): void => {
  it("opens folders from their names and walks back up through the crumbs", async (): Promise<void> => {
    await renderWithRows(<DataTableRecipeFileBrowser />);

    // A file is not a link: only folders open.
    expect(screen.queryByRole("button", { name: "README.md" })).toBeNull();

    fireEvent.click(screen.getByRole("button", { name: "Contracts" }));
    expect(await screen.findByText("Acme master agreement.pdf")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "2025" }));
    expect(await screen.findByText("This folder is empty")).toBeTruthy();
    expect(screen.getByText("Files you add here will show up in this list.")).toBeTruthy();

    fireEvent.click(screen.getByRole("button", { name: "Contracts" }));
    expect(await screen.findByText("Acme master agreement.pdf")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Files" }));
    expect(await screen.findByText("README.md")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Files" })).toBeNull();
  });
});
