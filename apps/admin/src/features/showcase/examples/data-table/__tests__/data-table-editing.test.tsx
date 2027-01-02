// @vitest-environment jsdom
// The cell editing example: purchase order lines edited in place on the API. A save shows at once and settles, too
// many units are refused with the API's reason on the cell, PO-1003's first price change meets someone else's,
// Undo sends the earlier value back, it passes an axe scan and logs nothing.
import type { GridCellEditCommand, GridCommandResult } from "@repo/ui-kit-logic";
import { gridApplied, gridCellEditCommand, gridRejected } from "@repo/ui-kit-logic";
import { act, cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi, type MockInstance } from "vite-plus/test";

import {
  APPROVAL_LIMIT,
  CONFLICTING_LINE,
  DataTable34Example,
  lineWrites,
  PURCHASE_LINES_DATASET,
  tagChips,
  withRacingColleague,
} from "@/features/showcase/examples/data-table/data-table-34";

import { accessibilityViolations } from "../../../../../../../../packages/ui/test/axe";
import { type AskedChange, RefusedFields, type ShowcaseAnswers } from "../../../../../../test/showcase/fake-showcase-api";
import { installJsdomUiShims } from "../../../../../../test/showcase/jsdom-ui-shims";
import { liveExamplesApi } from "../../../../../../test/showcase/live-showcase-api";
import { tableSettled } from "./data-table-examples-api";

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

/** Lets the API answer. */
async function answered(): Promise<void> {
  await act(async (): Promise<void> => {
    await new Promise((resolve) => globalThis.setTimeout(resolve, 5));
  });
}

/** The API's approval rule over the answers that keep the writes: a line past the limit is refused on its quantity. */
function approvalRule(kept: ShowcaseAnswers): ShowcaseAnswers {
  return {
    ...kept,
    change: (asked: AskedChange) =>
      Number(asked.change.changes["quantity"]) > APPROVAL_LIMIT
        ? new RefusedFields({ quantity: "More than 500 units needs a manager's approval" })
        : (kept.change?.(asked) ?? "VALIDATION_FAILED"),
  };
}

/** The example on an API that keeps its writes under the approval rule. */
async function renderLines(): Promise<ReturnType<typeof liveExamplesApi>> {
  const api = liveExamplesApi({}, approvalRule);
  render(<DataTable34Example />, { wrapper: api.Providers });
  await tableSettled();
  return api;
}

/** A cell edit of line `rowId`. */
function editOf(rowId: string, columnId: string, value: GridCellEditCommand["value"]): GridCellEditCommand {
  return gridCellEditCommand("c1", { cell: { rowId, columnId }, previous: null, value, origin: "edit" });
}

describe("DataTable34Example: cell editing", () => {
  it("saves an edit on the API, refuses too many units with the reason on the cell, and undoes from the toolbar", async () => {
    const user = userEvent.setup();
    const api = await renderLines();
    await user.dblClick(cellOf("PO-1001", "item"));
    await user.keyboard("{Control>}a{/Control}Steel angle brackets{Enter}");
    await answered();
    expect(cellOf("PO-1001", "item").textContent).toContain("Steel angle brackets");
    expect(api.rows(PURCHASE_LINES_DATASET).at(0)?.["item"]).toBe("Steel angle brackets");
    await user.dblClick(cellOf("PO-1002", "quantity"));
    await user.keyboard(`{Control>}a{/Control}${String(APPROVAL_LIMIT + 1)}{Enter}`);
    await waitFor(() => expect(cellOf("PO-1002", "quantity").textContent).toContain("needs a manager's approval"));
    expect(cellOf("PO-1002", "quantity").textContent).toContain("40");
    await user.click(screen.getByRole("button", { name: "Undo" }));
    await waitFor(() => expect(cellOf("PO-1001", "item").textContent).toContain("Steel brackets"));
    expect(api.rows(PURCHASE_LINES_DATASET).at(0)?.["item"]).toBe("Steel brackets");
    expect(await accessibilityViolations(document.body)).toEqual([]);
  });

  it("shows someone else's price after PO-1003's first change, and takes the second", async () => {
    const user = userEvent.setup();
    const api = await renderLines();
    await user.dblClick(cellOf(CONFLICTING_LINE, "unitPrice"));
    await user.keyboard("{Control>}a{/Control}2400{Enter}");
    await waitFor(() => expect(cellOf(CONFLICTING_LINE, "unitPrice").textContent).toContain("2,450.00"));
    expect(api.rows(PURCHASE_LINES_DATASET).at(2)?.["unitPrice"]).toBe(245_000);
    await user.dblClick(cellOf(CONFLICTING_LINE, "unitPrice"));
    await user.keyboard("{Control>}a{/Control}2400{Enter}");
    await waitFor(() => expect(cellOf(CONFLICTING_LINE, "unitPrice").textContent).toContain("2,400.00"));
    expect(api.rows(PURCHASE_LINES_DATASET).at(2)?.["unitPrice"]).toBe(240_000);
  });

  it("sends a tag list as the line's tags, and nothing for a value that does not fit its column", () => {
    expect(lineWrites(editOf("PO-1005", "tags", ["bulk"]))).toEqual([
      { datasetId: PURCHASE_LINES_DATASET, rowId: "PO-1005", columnId: "tags", changes: { tags: ["bulk"] }, version: null },
    ]);
    expect(lineWrites(editOf("PO-1001", "quantity", "many"))).toBeNull();
    expect(lineWrites(editOf("PO-1001", "notes", "late"))).toBeNull();
  });

  it("gives back the API's refusal of someone else's price, and sends every other edit as it is", async () => {
    const execute = vi.fn(async (command: GridCellEditCommand): Promise<GridCommandResult> =>
      command.value === 245_000 || command.value === 9_999
        ? gridRejected(command.commandId, "Down")
        : gridApplied(command.commandId),
    );
    const port = withRacingColleague({ execute });

    expect((await port.execute(editOf(CONFLICTING_LINE, "unitPrice", 240_000), {})).kind).toBe("rejected");
    expect((await port.execute(editOf(CONFLICTING_LINE, "unitPrice", 240_000), {})).kind).toBe("applied");
    expect((await port.execute(editOf("PO-1001", "unitPrice", 1_900), {})).kind).toBe("applied");
    expect(await port.execute(editOf("PO-1001", "unitPrice", 9_999), {})).toMatchObject({ kind: "rejected", reason: "Down" });
    expect(execute).toHaveBeenCalledTimes(4);
  });

  it("names each tag by its label, and an unknown one as it is", () => {
    expect(tagChips(["bulk", "custom"])).toEqual([{ label: "Bulk" }, { label: "custom" }]);
  });
});
