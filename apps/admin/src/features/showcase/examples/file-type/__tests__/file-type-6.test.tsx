// @vitest-environment jsdom
// The file table on the new DataTable: folders ahead of files by name, numbers read as numbers, sizes in their
// largest unit, and the Name header sorting the whole list the other way.
import { cleanup, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi, type MockInstance } from "vite-plus/test";

import { compareByName, FileType6Example, formatBytes, type FileItem } from "@/features/showcase/examples/file-type/file-type-6";

import { accessibilityViolations } from "../../../../../../../../packages/ui/test/axe";
import { installJsdomUiShims } from "../../../../../../test/showcase/jsdom-ui-shims";
import { UiKitTestProviders } from "../../../../../../test/showcase/providers";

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
  it("puts a folder ahead of a file either way round, and orders episode 2 before episode 12", () => {
    const shared = { id: "a", modifiedAtEpochMs: 0, owner: "Ava" };
    const folder: FileItem = { ...shared, kind: "folder", name: "Zeta", items: 1 };
    const second: FileItem = { ...shared, kind: "file", name: "episode 2", size: 1 };
    const twelfth: FileItem = { ...shared, kind: "file", name: "episode 12", size: 1 };

    expect([compareByName(folder, second), compareByName(second, folder)]).toEqual([-1, 1]);
    expect(compareByName(second, twelfth)).toBeLessThan(0);
  });

  it("writes a size in its largest unit", () => {
    expect([formatBytes(512), formatBytes(2516582), formatBytes(149631795)]).toEqual(["512 B", "2.4 MB", "142.7 MB"]);
  });
});

describe("FileType6Example", () => {
  it("lists folders first, names each file's type and size, and passes an axe scan", async () => {
    render(<FileType6Example />, { wrapper: UiKitTestProviders });

    expect(names().slice(0, 3)).toEqual(["Brand assets", "Legal", "app.config.json"]);
    expect(screen.getByRole("row", { name: /Brand assets/u }).textContent).toContain("24 items");
    expect(screen.getByRole("row", { name: /Q3 financial report/u }).textContent).toContain("Document");
    expect(screen.getByRole("row", { name: /Office floor plan/u }).textContent).toContain("DWG file");
    expect(await accessibilityViolations(document.body)).toEqual([]);
  });

  it("sorts the whole list the other way from the Name header", async () => {
    const user = userEvent.setup();
    render(<FileType6Example />, { wrapper: UiKitTestProviders });

    await user.click(within(screen.getByRole("columnheader", { name: /Name/u })).getByRole("button"));

    expect(names().at(-1)).toBe("Brand assets");
  });

  it("sorts by size with the folders, which have none, last", async () => {
    const user = userEvent.setup();
    render(<FileType6Example />, { wrapper: UiKitTestProviders });

    await user.click(within(screen.getByRole("columnheader", { name: /Size/u })).getByRole("button"));

    expect(names().slice(-2)).toEqual(["Brand assets", "Legal"]);
  });
});
