import { ActionCell, type ActionCellConfig } from "@repo/ui/components/data-table-cells/action/action-cell";
import { DATA_TABLE_CELL_DENSITIES } from "@repo/ui/components/data-table-cells/shared/cell-types";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { Check, Trash2 } from "lucide-react";

import { accessibilityViolations } from "../../../../../test/axe";

interface Ticket {
  readonly id: string;
  readonly closed: boolean;
}

const TICKET: Ticket = { id: "T-1", closed: false };

afterEach(() => {
  cleanup();
});

/** Actions that record which ran, on which row. */
function recordingActions(log: string[]): ActionCellConfig<Ticket>["actions"] {
  return [
    { id: "approve", label: "Approve", icon: Check, onSelect: (row) => log.push(`approve ${row.id}`) },
    { id: "reopen", label: "Reopen", isAvailable: (row) => row.closed, onSelect: (row) => log.push(`reopen ${row.id}`) },
    { id: "assign", label: "Assign", onSelect: (row) => log.push(`assign ${row.id}`) },
    { id: "delete", label: "Delete", icon: Trash2, tone: "destructive", onSelect: (row) => log.push(`delete ${row.id}`) },
  ];
}

describe("ActionCell", () => {
  it("shows the first available action as a named icon button and the rest in a menu", async () => {
    const log: string[] = [];
    const rowClick = vi.fn();
    const { container } = render(
      <div onClick={rowClick} onKeyDown={rowClick} role="presentation">
        <ActionCell row={TICKET} value={null} config={{ actions: recordingActions(log) }} />
      </div>,
    );
    expect(await accessibilityViolations(container)).toEqual([]);
    fireEvent.click(screen.getByRole("button", { name: "Approve" }));
    expect(log).toEqual(["approve T-1"]);
    expect(rowClick).not.toHaveBeenCalled();
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "More actions" }));
    });
    expect(screen.queryByRole("menuitem", { name: "Reopen" })).toBeNull();
    await act(async () => {
      fireEvent.click(await screen.findByRole("menuitem", { name: "Delete" }));
    });
    expect(log).toEqual(["approve T-1", "delete T-1"]);
    fireEvent.keyDown(screen.getByRole("button", { name: "Approve" }), { key: "Enter" });
    expect(rowClick).not.toHaveBeenCalled();
  });

  it("shows text buttons for actions without an icon, and no menu when all fit", () => {
    const log: string[] = [];
    render(<ActionCell row={{ ...TICKET, closed: true }} value={null} config={{ actions: recordingActions(log), inline: 4 }} />);
    fireEvent.click(screen.getByRole("button", { name: "Reopen" }));
    fireEvent.click(screen.getByRole("button", { name: "Assign" }));
    expect(screen.getByRole("button", { name: "Delete" }).getAttribute("data-action")).toBe("delete");
    expect(screen.queryByRole("button", { name: "More actions" })).toBeNull();
    expect(log).toEqual(["reopen T-1", "assign T-1"]);
  });

  it("puts every action in the menu with inline 0", async () => {
    const log: string[] = [];
    render(<ActionCell row={TICKET} value={null} config={{ actions: recordingActions(log), inline: 0 }} density="spacious" />);
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "More actions" }));
    });
    await act(async () => {
      fireEvent.click(await screen.findByRole("menuitem", { name: "Assign" }));
    });
    expect(log).toEqual(["assign T-1"]);
  });

  it.each(DATA_TABLE_CELL_DENSITIES)("sizes its buttons for the %s density, right to left too", (density) => {
    render(
      <div dir="rtl">
        <ActionCell row={TICKET} value={null} config={{ actions: recordingActions([]) }} density={density} />
      </div>,
    );
    expect(screen.getByRole("button", { name: "Approve" }).className).toContain(density === "spacious" ? "size-9" : "size-7");
  });
});
