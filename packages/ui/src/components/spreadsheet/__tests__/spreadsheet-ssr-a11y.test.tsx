// A server render hydrates with no mismatch, and axe finds no serious or critical issue in the grid, the toolbar, the
// tabs, an open editor with an error, the issues list or the paste preview.
import { staticGridPlatform } from "@repo/ui-kit-logic";
import { act } from "@testing-library/react";
import { hydrateRoot } from "react-dom/client";
import { renderToString } from "react-dom/server";
import { describe, expect, it, vi } from "vite-plus/test";

import { accessibilityViolations } from "../../../../test/axe";
import { ServedSpreadsheet } from "../../../../test/served-spreadsheet";
import { cell, COLUMNS, counterIds, LINES, renderSheet, screen, useViewport, type Line } from "./spreadsheet-fixtures";

useViewport();

/** The Spreadsheet as a page renders it. */
function page(): React.JSX.Element {
  return (
    <ServedSpreadsheet<Line>
      rows={LINES}
      columns={COLUMNS}
      getRowId={(line) => line.id}
      platform={staticGridPlatform("other")}
      ids={counterIds()}
      locale="en-MY"
      timeZone="Asia/Kuala_Lumpur"
    />
  );
}

describe("server rendering", () => {
  it("renders the grid and hydrates it without a mismatch", async () => {
    const html = renderToString(page());
    expect(html).toContain('role="grid"');
    expect(html).toContain("1700");
    const container = document.createElement("div");
    container.innerHTML = html;
    document.body.append(container);
    const errors = vi.spyOn(console, "error").mockImplementation(() => undefined);
    const recoverable = vi.fn();
    await act(async () => {
      hydrateRoot(container, page(), { onRecoverableError: recoverable });
    });
    expect(recoverable).not.toHaveBeenCalled();
    expect(errors).not.toHaveBeenCalled();
    container.remove();
  });
});

describe("accessibility", () => {
  it("has no serious issue at rest, while editing with an error, or with a paste preview open", async () => {
    const { container, user } = renderSheet();
    expect(await accessibilityViolations(container)).toEqual([]);
    await user.click(cell("B1"));
    await user.keyboard("abc{Enter}");
    expect(await accessibilityViolations(container)).toEqual([]);
    await user.keyboard("{Escape}");
    await user.paste("1\nabc");
    expect(await accessibilityViolations(document.body)).toEqual([]);
    expect(screen.getByRole("dialog")).toBeInTheDocument();
  });

  it("has no serious issue with a failed save listed", async () => {
    const port = { execute: async () => Promise.reject(new Error("offline")) };
    const { container, user } = renderSheet({ commandPort: port });
    await user.click(cell("A1"));
    await user.keyboard("x{Enter}");
    await screen.findByRole("alert");
    expect(await accessibilityViolations(container)).toEqual([]);
  });
});
