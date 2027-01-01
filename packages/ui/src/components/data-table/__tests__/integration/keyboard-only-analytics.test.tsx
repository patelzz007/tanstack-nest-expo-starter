// Grouped rows and the pivot from the keyboard alone (#51, plan 12.3; spec §11.6). The group-by panel opens with
// Enter, its controls take Tab, and Escape closes it with focus back on its trigger; each group's toggle is a Tab
// stop that Enter and Space operate, carrying aria-expanded. The grouping is said once in the analytics view's
// polite region, and axe passes. The grouped view and the pivot are plain tables: the grid's arrow keys
// (keyboardNavigation) do not move between their cells (ACCESSIBILITY.md, known limitations).
import { aggregation, DataTable, type DataTableFeature, grouping, pivoting } from "@repo/ui/components/data-table";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent, { type UserEvent } from "@testing-library/user-event";
import { describe, expect, it } from "vite-plus/test";

import { accessibilityViolations } from "../../../../../test/axe";
import { SALE_COLUMNS, saleId, salesServer } from "../../analytics/__tests__/analytics-fixtures";

const REVENUE: DataTableFeature = aggregation({
  measures: [{ column: "amount", kind: "money", currency: "MYR", aggregations: ["sum"] }],
});

/** Presses Tab until `target` has focus, failing after `limit` presses: the control is reachable from the keyboard. */
async function tabTo(user: UserEvent, target: HTMLElement, limit = 30): Promise<void> {
  for (let press = 0; press < limit && document.activeElement !== target; press += 1) await user.tab();
  expect(target).toHaveFocus();
}

describe("analytics from the keyboard alone", () => {
  it("groups from the panel, closes it back to its trigger, and collapses and expands a group", async () => {
    const user = userEvent.setup();
    const { container } = render(
      <DataTable
        analyticsSource={salesServer().analytics}
        columns={SALE_COLUMNS}
        getRowId={saleId}
        aria-label="Sales"
        features={[REVENUE, grouping()]}
        initialAnalyticsState={{ grouping: [{ column: "region" }] }}
      />,
    );
    const region = container.querySelector<HTMLElement>('[data-slot="data-table-announcer"]');
    if (region === null) throw new Error("no live region");
    expect(region).toHaveAttribute("aria-live", "polite");
    const said: string[] = [];
    const observer = new MutationObserver((): void => {
      if (region.textContent !== "") said.push(region.textContent);
    });
    observer.observe(region, { childList: true, characterData: true, subtree: true });

    const trigger = screen.getByRole("button", { name: "Grouped by Region" });
    await tabTo(user, trigger);
    await user.keyboard("{Enter}");
    const add = await screen.findByLabelText("Add a level");
    await tabTo(user, add);
    await user.keyboard("{Enter}");
    const option = await screen.findByRole("option", { name: "Product" });
    await waitFor(() => expect(option).toHaveFocus());
    await user.keyboard("{Enter}");
    await waitFor(() => expect(region).toHaveTextContent("Rows grouped by Region, then Product"));
    await waitFor(() => expect(screen.queryByRole("listbox")).toBeNull());
    await waitFor(() => expect(screen.getByLabelText("Add a level")).toHaveFocus());
    await user.keyboard("{Escape}");
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    await waitFor(() => expect(screen.getByRole("button", { name: /^Grouped by Region/u })).toHaveFocus());

    const collapse = screen.getByRole("button", { name: "Collapse Region: North" });
    await tabTo(user, collapse);
    await user.keyboard("{Enter}");
    const expand = screen.getByRole("button", { name: "Expand Region: North" });
    expect(expand).toHaveAttribute("aria-expanded", "false");
    expect(expand).toHaveFocus();
    await user.keyboard(" ");
    expect(screen.getByRole("button", { name: "Collapse Region: North" })).toHaveAttribute("aria-expanded", "true");

    observer.disconnect();
    expect(said).toEqual([...new Set(said)]);
    expect(await accessibilityViolations(container)).toEqual([]);
  });

  it("switches to the pivot and collapses a row group with the keys alone", async () => {
    const user = userEvent.setup();
    const { container } = render(
      <DataTable
        analyticsSource={salesServer().analytics}
        columns={SALE_COLUMNS}
        getRowId={saleId}
        aria-label="Sales"
        features={[
          REVENUE,
          pivoting({
            initialConfig: {
              version: 1,
              rows: [{ field: "region" }, { field: "product" }],
              columns: [],
              values: [{ id: "amount", field: "amount", aggregations: ["sum"] }],
            },
          }),
        ]}
      />,
    );
    const pivot = screen.getByRole("button", { name: "Pivot" });
    await tabTo(user, pivot);
    await user.keyboard("{Enter}");
    await waitFor(() => expect(screen.getByRole("button", { name: "Pivot" })).toHaveAttribute("aria-pressed", "true"));
    expect(screen.getByRole("button", { name: "Pivot" })).toHaveFocus();
    const collapse = await screen.findByRole("button", { name: "Collapse Region: North" });
    await tabTo(user, collapse);
    await user.keyboard("{Enter}");
    await waitFor(() => expect(screen.getByRole("button", { name: "Expand Region: North" })).toHaveFocus());
    // And back: the table view's switch takes focus over too.
    await tabTo(user, screen.getByRole("button", { name: "Table" }));
    await user.keyboard("{Enter}");
    await waitFor(() => expect(screen.getByRole("button", { name: "Table" })).toHaveAttribute("aria-pressed", "true"));
    expect(screen.getByRole("button", { name: "Table" })).toHaveFocus();
    expect(await accessibilityViolations(container)).toEqual([]);
  });
});
