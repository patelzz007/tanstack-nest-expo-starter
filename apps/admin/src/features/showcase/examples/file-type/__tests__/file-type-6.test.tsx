// @vitest-environment jsdom
// The file table on the new DataTable: folders ahead of files by name, numbers read as numbers, sizes in their
// largest unit, and the Name header sorting the whole list the other way. The files are the API's (#51), and so is the
// sort: the tests answer from the rows the API stores and check the sort the table asks for.
import { cleanup, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi, type MockInstance } from "vite-plus/test";

import { FileType6Example, formatBytes, SizeCell, type FileItem } from "@/features/showcase/examples/file-type/file-type-6";

import { accessibilityViolations } from "../../../../../../../../packages/ui/test/axe";
import { installJsdomUiShims } from "../../../../../../test/showcase/jsdom-ui-shims";
import { lastQuery } from "../../../../../../test/showcase/stored-showcase-data";
import { examplesApi, renderWithRows } from "../../data-table/__tests__/data-table-examples-api";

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

/** The names down the table, in order. */
function names(): readonly string[] {
  return screen
    .getAllByRole("row")
    .slice(1)
    .map((row: HTMLElement): string => row.querySelector("[title]")?.getAttribute("title") ?? "");
}

describe("file table order", () => {
  it("counts a folder's items, and none when the folder does not say", () => {
    const folder = {
      id: "f",
      name: "Empty",
      kind: "folder",
      folderRank: 0,
      type: "Folder",
      size: null,
      modifiedAtEpochMs: 0,
      owner: "Ada",
    } satisfies Omit<FileItem, "items">;
    expect(render(<SizeCell file={{ ...folder, items: 3 }} />).container.textContent).toBe("3 items");
    expect(render(<SizeCell file={{ ...folder, items: null }} />).container.textContent).toBe("0 items");
  });

  it("writes a size in its largest unit", () => {
    expect([formatBytes(512), formatBytes(2516582), formatBytes(149631795)]).toEqual(["512 B", "2.4 MB", "142.7 MB"]);
  });
});

describe("FileType6Example", () => {
  it("lists folders first, names each file's type and size, and passes an axe scan", async () => {
    const api = examplesApi();
    await renderWithRows(<FileType6Example />, api.Providers);

    expect(names().slice(0, 3)).toEqual(["Brand assets", "Legal", "app.config.json"]);
    expect(screen.getByRole("row", { name: /Brand assets/u }).textContent).toContain("24 items");
    expect(screen.getByRole("row", { name: /Q3 financial report/u }).textContent).toContain("Document");
    expect(screen.getByRole("row", { name: /Office floor plan/u }).textContent).toContain("DWG file");
    expect(await accessibilityViolations(document.body)).toEqual([]);
    expect(api.asked.at(0)?.query.sorting).toEqual([
      { field: "folderRank", direction: "asc", nulls: "last" },
      { field: "name", direction: "asc", nulls: "last" },
    ]);
  });

  it("sorts the whole list the other way from the Name header", async () => {
    const user = userEvent.setup();
    const api = examplesApi();
    await renderWithRows(<FileType6Example />, api.Providers);

    await user.click(within(screen.getByRole("columnheader", { name: /Name/u })).getByRole("button"));

    await waitFor((): void => {
      expect(names().at(-1)).toBe("Brand assets");
    });
    expect(lastQuery(api.asked)?.sorting).toEqual([
      { field: "folderRank", direction: "desc", nulls: "last" },
      { field: "name", direction: "desc", nulls: "last" },
    ]);
  });

  it("sorts by size with the folders, which have none, last", async () => {
    const user = userEvent.setup();
    await renderWithRows(<FileType6Example />);

    await user.click(within(screen.getByRole("columnheader", { name: /Size/u })).getByRole("button"));

    await waitFor((): void => {
      expect(names().slice(-2)).toEqual(["Brand assets", "Legal"]);
    });
  });
});
