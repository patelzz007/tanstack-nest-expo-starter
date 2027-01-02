// Spec §11.3 sequences 11 and 12 and the integration cases: a server-backed sheet through the GridCommandPort, with
// save marks, a rejection rolled back with the input kept, retry, conflicts (keep mine, keep theirs), dismiss, the
// honest refusal to undo while a save is pending, and paste + formulas + undo together.
import {
  gridApplied,
  gridConflict,
  gridRejected,
  type GridCommandPort,
  type GridCommandResult,
  type GridTransactionCommand,
} from "@repo/ui-kit-logic";
import { act } from "@testing-library/react";
import { describe, expect, it, vi } from "vite-plus/test";

import { ServedSpreadsheet } from "../../../../test/served-spreadsheet";
import { cell, renderSheet, screen, shown, status, useViewport, within } from "./spreadsheet-fixtures";

useViewport();

/** A port whose answers the test gives, one per call. */
function manualPort(): {
  port: GridCommandPort<GridTransactionCommand>;
  sent: GridTransactionCommand[];
  answer: (result: GridCommandResult) => Promise<void>;
} {
  const sent: GridTransactionCommand[] = [];
  const waiting: ((result: GridCommandResult) => void)[] = [];
  return {
    sent,
    port: {
      execute: (command) =>
        new Promise((resolve) => {
          sent.push(command);
          waiting.push(resolve);
        }),
    },
    answer: async (result) => {
      await act(async () => {
        waiting.shift()?.(result);
      });
    },
  };
}

describe("a server-backed sheet", () => {
  it("marks a cell while it saves and clears the mark when the server applies it", async () => {
    const server = manualPort();
    const onTransaction = vi.fn();
    const { user } = renderSheet({ commandPort: server.port, onTransaction });
    await user.click(cell("B1"));
    await user.keyboard("5{Enter}");
    expect(shown("B1")).toBe("5Saving");
    expect(cell("B1")).toHaveAttribute("data-save", "saving");
    expect(server.sent.at(0)?.transaction.commands).toEqual([
      { type: "set-cells", cells: [{ rowId: "rent", columnId: "amount", value: 5 }] },
    ]);
    // What the edit did to the sheet travels with it, for a server that keeps cells rather than commands.
    expect(server.sent.at(0)?.changes).toEqual([{ kind: "cell", rowId: "rent", columnId: "amount", previous: 1200, value: 5 }]);
    await user.keyboard("{Control>}z{/Control}");
    expect(status()).toBe("Undo waits until the last change is saved.");
    await server.answer(gridApplied("t1"));
    expect(cell("B1")).not.toHaveAttribute("data-save");
    await user.keyboard("{Control>}z{/Control}");
    expect(shown("B1")).toBe("1200Saving");
    expect(onTransaction).toHaveBeenLastCalledWith(
      expect.objectContaining({ kind: "undo", transaction: expect.objectContaining({ compensates: "t1" }) }),
    );
  });

  it("rolls a rejected change back, keeps it to try again, and dismisses it", async () => {
    const server = manualPort();
    const { user } = renderSheet({ commandPort: server.port });
    await user.click(cell("B1"));
    await user.keyboard("-5{Enter}");
    await server.answer(gridRejected("t1", "Amounts cannot be negative"));
    expect(shown("B1")).toBe("1200Not saved");
    const alert = screen.getByRole("alert");
    expect(alert).toHaveTextContent("A change was not saved: Amounts cannot be negative");
    await user.click(within(alert).getByRole("button", { name: "Try again" }));
    expect(shown("B1")).toBe("-5Saving");
    expect(server.sent.at(1)?.transaction.supersedes).toBe("t1");
    await server.answer(gridRejected("t3", "Still negative"));
    await user.click(within(screen.getByRole("alert")).getByRole("button", { name: "Dismiss" }));
    expect(screen.queryByRole("alert")).toBeNull();
    expect(shown("B1")).toBe("1200");
  });

  it("shows a conflict's two values, and keeps theirs or mine", async () => {
    const server = manualPort();
    const { user } = renderSheet({ commandPort: server.port });
    await user.click(cell("B1"));
    await user.keyboard("5{Enter}");
    await server.answer(
      gridConflict(
        "t1",
        [{ rowId: "rent", columnId: "amount", message: "Aisyah changed it" }],
        [{ rowId: "rent", columnId: "amount", server: 1300 }],
      ),
    );
    const alert = screen.getByRole("alert");
    expect(alert).toHaveTextContent("Someone else changed 1 cell you edited.");
    expect(within(alert).getByRole("row", { name: "B1 5 1300" })).toBeInTheDocument();
    expect(cell("B1")).toHaveAttribute("data-save", "conflict");
    await user.click(within(alert).getByRole("button", { name: "Keep mine" }));
    expect(shown("B1")).toBe("5Saving");
    await server.answer(gridConflict("t3", [], [{ rowId: "rent", columnId: "amount", server: null }]));
    expect(within(screen.getByRole("alert")).getByRole("row", { name: "B1 5" })).toBeInTheDocument();
    await user.click(within(screen.getByRole("alert")).getByRole("button", { name: "Keep theirs" }));
    expect(shown("B1")).toBe("");
    expect(shown("B4")).toBe("500");
  });

  it("reads a port that throws as a rejection, so nothing is lost", async () => {
    const port: GridCommandPort<GridTransactionCommand> = { execute: async () => Promise.reject(new Error("offline")) };
    const { user } = renderSheet({ commandPort: port });
    await user.click(cell("A1"));
    await user.keyboard("x{Enter}");
    expect(await screen.findByRole("alert")).toHaveTextContent("unreachable");
  });
});

describe("paste, formulas and undo together", () => {
  it("recalculates a pasted total and undoes the whole paste in one step", async () => {
    const { user } = renderSheet();
    await user.click(cell("B1"));
    await user.paste("10\n20\n30");
    expect(shown("B4")).toBe("60");
    await user.keyboard("{Control>}z{/Control}");
    expect([shown("B1"), shown("B2"), shown("B3"), shown("B4")]).toEqual(["1200", "400", "100", "1700"]);
  });

  it("follows new records, and restarts the history when they differ", async () => {
    const { rerender, user } = renderSheet();
    const { COLUMNS, LINES } = await import("./spreadsheet-fixtures");
    await user.click(cell("A1"));
    await user.keyboard("x{Enter}");
    rerender(<ServedSpreadsheet rows={LINES.slice(1)} columns={COLUMNS} getRowId={(line) => line.id} />);
    expect(shown("A1")).toBe("Food");
    expect(screen.getByRole("button", { name: "Undo" })).toBeDisabled();
  });
});
