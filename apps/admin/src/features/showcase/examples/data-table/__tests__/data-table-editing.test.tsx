// @vitest-environment jsdom
// The cell editing example: purchase order lines edited in place through a pretend server. A save shows at once and
// settles, too many units are refused with the reason on the cell, PO-1003's first price change meets someone else's,
// Undo sends the earlier value back, it passes an axe scan and logs nothing.
import { gridCellEditCommand } from "@repo/ui-kit-logic";
import { act, cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi, type MockInstance } from "vite-plus/test";

import {
  APPROVAL_LIMIT,
  CONFLICTING_LINE,
  DataTable34Example,
  ORDER_LINES,
  orderServer,
  tagChips,
} from "@/features/showcase/examples/data-table/data-table-34";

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

/** The table's cell of line `id` and column `column`. */
function cellOf(id: string, column: string): HTMLElement {
  const cell = document.querySelector<HTMLElement>(`table tr[data-row-id="${id}"] > td[data-column-id="${column}"]`);
  if (cell === null) throw new Error(`no cell ${id}/${column}`);
  return cell;
}

/** Lets the pretend server answer. */
async function answered(): Promise<void> {
  await act(async (): Promise<void> => {
    await new Promise((resolve) => globalThis.setTimeout(resolve, 5));
  });
}

describe("DataTable34Example: cell editing", () => {
  it("saves an edit, refuses too many units with the reason on the cell, and undoes from the toolbar", async () => {
    const user = userEvent.setup();
    const { container } = render(<DataTable34Example answerDelay={0} />, { wrapper: UiKitTestProviders });
    await user.dblClick(cellOf("PO-1001", "item"));
    await user.keyboard("{Control>}a{/Control}Steel angle brackets{Enter}");
    await answered();
    expect(cellOf("PO-1001", "item").textContent).toContain("Steel angle brackets");
    await user.dblClick(cellOf("PO-1002", "quantity"));
    await user.keyboard(`{Control>}a{/Control}${String(APPROVAL_LIMIT + 1)}{Enter}`);
    await answered();
    expect(cellOf("PO-1002", "quantity").textContent).toContain("40");
    expect(cellOf("PO-1002", "quantity").textContent).toContain("needs a manager's approval");
    await user.click(screen.getByRole("button", { name: "Undo" }));
    await answered();
    expect(cellOf("PO-1001", "item").textContent).toContain("Steel brackets");
    expect(await accessibilityViolations(container)).toEqual([]);
  });

  it("shows someone else's price after PO-1003's first change, and takes the second", async () => {
    const user = userEvent.setup();
    render(<DataTable34Example answerDelay={0} />, { wrapper: UiKitTestProviders });
    await user.dblClick(cellOf(CONFLICTING_LINE, "unitPrice"));
    await user.keyboard("{Control>}a{/Control}2400{Enter}");
    await answered();
    expect(cellOf(CONFLICTING_LINE, "unitPrice").textContent).toContain("2,450.00");
    await user.dblClick(cellOf(CONFLICTING_LINE, "unitPrice"));
    await user.keyboard("{Control>}a{/Control}2400{Enter}");
    await answered();
    expect(cellOf(CONFLICTING_LINE, "unitPrice").textContent).toContain("2,400.00");
  });

  it("keeps a line as it was when a command names no column of the line's", async () => {
    const published: (readonly (typeof ORDER_LINES)[number][])[] = [];
    const server = orderServer(ORDER_LINES, (lines) => void published.push(lines), 0);
    const command = gridCellEditCommand("c1", {
      cell: { rowId: "PO-1001", columnId: "quantity" },
      previous: 120,
      value: "many",
      origin: "edit",
    });
    expect((await server.execute(command, {})).kind).toBe("applied");
    expect(published.at(-1)?.at(0)).toEqual(ORDER_LINES.at(0));
  });

  it("names each tag by its label, and an unknown one as it is", () => {
    expect(tagChips(["bulk", "custom"])).toEqual([{ label: "Bulk" }, { label: "custom" }]);
  });
});
