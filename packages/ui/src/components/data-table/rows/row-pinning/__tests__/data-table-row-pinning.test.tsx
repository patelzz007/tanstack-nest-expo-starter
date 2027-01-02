import { type DataTableColumnDef } from "@repo/ui/components/data-table";
import { rowPinning } from "@repo/ui/internal/data-grid/features/row-pinning/row-pinning";
import { act, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vite-plus/test";

import { accessibilityViolations } from "../../../../../../test/axe";
import { ServedDataTable } from "../../../../../../test/served-data-table";
import { hydrateFromServer } from "../../../../../../test/server-render";

interface City {
  readonly id: string;
  readonly name: string;
}

const cities: readonly City[] = [
  { id: "1", name: "Lagos" },
  { id: "2", name: "Lima" },
  { id: "3", name: "Oslo" },
];
const columns: readonly DataTableColumnDef<City>[] = [{ accessorKey: "name", header: "City" }];
/** A city's id. */
const idOf = (city: City): string => city.id;

/** The body rows' ids and pinned places, top to bottom. */
function rowsNow(): readonly string[] {
  return screen
    .getAllByRole("row")
    .slice(1)
    .map(
      (row) =>
        `${row.getAttribute("data-row-id") ?? ""}${row.hasAttribute("data-pinned") ? `:${row.getAttribute("data-pinned") ?? ""}` : ""}`,
    );
}

/** The announcer's text. */
function announced(container: HTMLElement): string {
  return container.querySelector('[data-slot="data-table-announcer"]')?.textContent ?? "";
}

describe("DataTable row pinning", () => {
  it("pins a row to the top and the bottom and unpins it from its menu, focus following the row", async () => {
    const user = userEvent.setup();
    const onRowPinningChange = vi.fn();
    const { container } = render(
      <ServedDataTable
        rows={cities}
        columns={columns}
        getRowId={idOf}
        aria-label="Cities"
        features={[rowPinning()]}
        onRowPinningChange={onRowPinningChange}
      />,
    );
    await user.click(screen.getByRole("button", { name: "Pin Oslo" }));
    expect(screen.queryByRole("menuitem", { name: "Unpin" })).toBeNull();
    await user.click(await screen.findByRole("menuitem", { name: "Pin to top" }));
    expect(rowsNow()).toEqual(["3:top", "1", "2"]);
    expect(onRowPinningChange).toHaveBeenLastCalledWith({ top: ["3"], bottom: [] }, { slice: "rowPinning", source: "user" });
    await waitFor(() => expect(screen.getByRole("button", { name: "Pin Oslo, pinned to the top" })).toHaveFocus());
    expect(announced(container)).toBe("Oslo pinned to the top");

    await user.keyboard("{Enter}");
    expect(screen.queryByRole("menuitem", { name: "Pin to top" })).toBeNull();
    await user.click(await screen.findByRole("menuitem", { name: "Pin to bottom" }));
    expect(rowsNow()).toEqual(["1", "2", "3:bottom"]);
    await waitFor(() => expect(screen.getByRole("button", { name: "Pin Oslo, pinned to the bottom" })).toHaveFocus());

    await user.keyboard("{Enter}");
    expect(screen.queryByRole("menuitem", { name: "Pin to bottom" })).toBeNull();
    await user.click(await screen.findByRole("menuitem", { name: "Unpin" }));
    expect(rowsNow()).toEqual(["1", "2", "3"]);
    await waitFor(() => expect(screen.getByRole("button", { name: "Pin Oslo" })).toHaveFocus());
    await act(async () => Promise.resolve());
    expect(announced(container)).toBe("Oslo is no longer pinned");
  });

  it("closes the menu with Escape, keeping the row and focus where they were", async () => {
    const user = userEvent.setup();
    render(
      <ServedDataTable
        rows={cities}
        columns={columns}
        getRowId={idOf}
        aria-label="Cities"
        features={[rowPinning({ rowLabel: (row) => `city ${row.id}`, labels: { pinTop: "Keep on top" } })]}
      />,
    );
    const trigger = screen.getByRole("button", { name: "Pin city 2" });
    trigger.focus();
    await user.keyboard("{Enter}");
    expect(await screen.findByRole("menuitem", { name: "Keep on top" })).toBeInTheDocument();
    await user.keyboard("{Escape}");
    expect(rowsNow()).toEqual(["1", "2", "3"]);
    await waitFor(() => expect(trigger).toHaveFocus());
  });

  it("passes keepPinnedRows to TanStack", () => {
    expect(rowPinning({ keepPinnedRows: false }).tableOptions).toEqual({ enableRowPinning: true, keepPinnedRows: false });
    expect(rowPinning().tableOptions).toEqual({ enableRowPinning: true });
  });

  it("passes axe and hydrates a pinned row cleanly", async () => {
    const element = (
      <ServedDataTable
        rows={cities}
        columns={columns}
        getRowId={idOf}
        aria-label="Cities"
        features={[rowPinning()]}
        initialState={{ rowPinning: { top: ["2"], bottom: [] } }}
      />
    );
    const { container, unmount } = render(element);
    expect(rowsNow()).toEqual(["2:top", "1", "3"]);
    expect(await accessibilityViolations(container)).toEqual([]);
    unmount();
    const hydrated = await hydrateFromServer(element);
    expect(hydrated.html).toContain('data-pinned="top"');
    expect(hydrated.recoverable).toEqual([]);
    expect(hydrated.consoleErrors).toBe(0);
    hydrated.unmount();
  });
});
