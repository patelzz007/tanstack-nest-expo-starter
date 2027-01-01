// @vitest-environment jsdom
// Extra scenario E12, Subscription management: rendered from its seeded subscriptions, grouped by plan with exact MRR
// subtotals and the grand total, a plan opened to its subscriptions, the key figures above, and an axe scan with no
// console error.
import { CurrencyFormatSpecSchema, formatCurrencyValue } from "@repo/ui-kit-logic";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";

import {
  billingLabelOf,
  DataTableExtraE12Example,
  planVariantOf,
} from "@/features/showcase/examples/data-table/data-table-extra-e12";
import { subscriptionManagementDataset, type SubscriptionRow } from "@/features/showcase/sample-data/data-grid";

import { accessibilityViolations } from "../../../../../../../../packages/ui/test/axe";
import { installJsdomUiShims } from "../../../../../../test/showcase/jsdom-ui-shims";
import { UiKitTestProviders } from "../../../../../../test/showcase/providers";
import { addBuilderCondition, csvLines, exportFile, memoryExportSink } from "./data-table-wiring-test-kit";

const SUBSCRIPTIONS: readonly SubscriptionRow[] = subscriptionManagementDataset.rows().toArray();

/** An amount in sen as the table writes it. */
function ringgit(minor: bigint): string {
  const result = formatCurrencyValue(minor, "MYR", CurrencyFormatSpecSchema.parse({}), "en-MY");
  return result.kind === "formatted" ? result.text : "?";
}

/** The exact MRR of the subscriptions `keep` keeps. */
function mrrOf(keep: (row: SubscriptionRow) => boolean): bigint {
  return SUBSCRIPTIONS.filter(keep).reduce((sum, row) => sum + BigInt(row.mrr), 0n);
}

afterEach((): void => {
  cleanup();
});

describe("E12 subscription management", () => {
  installJsdomUiShims();
  const errors = vi.fn();

  beforeEach((): void => {
    errors.mockReset();
    vi.spyOn(console, "error").mockImplementation(errors);
  });

  afterEach((): void => {
    vi.restoreAllMocks();
  });

  it("groups the subscriptions by plan, with each plan's exact MRR and the grand total", async () => {
    render(<DataTableExtraE12Example />, { wrapper: UiKitTestProviders });
    const table = screen.getByRole("table", { name: "Subscriptions" });
    const header = within(table).getByRole("rowheader", { name: /^Plan: Growth/u });
    expect(header.closest("tr")?.textContent).toContain(ringgit(mrrOf((row) => row.plan === "Growth")));
    expect(table.querySelector("tfoot")?.textContent).toContain(ringgit(mrrOf(() => true)));
    // Enterprise sorts first, so its plan starts open; Growth opens beside it.
    const enterprise = SUBSCRIPTIONS.filter((row) => row.plan === "Enterprise").length;
    expect(table.querySelectorAll("tbody tr[data-row-id]")).toHaveLength(enterprise);

    fireEvent.click(within(table).getByRole("button", { name: "Expand Plan: Growth" }));
    const growth = SUBSCRIPTIONS.filter((row) => row.plan === "Growth").length;
    expect(table.querySelectorAll("tbody tr[data-row-id]")).toHaveLength(enterprise + growth);

    const figures = screen.getByRole("region", { name: "Key figures of every subscription" });
    expect(within(figures).getAllByRole("listitem")).toHaveLength(4);
    expect(figures.textContent).toContain(ringgit(mrrOf(() => true)));

    expect(await accessibilityViolations(document.body)).toEqual([]);
    expect(errors).not.toHaveBeenCalled();
  });

  it("keeps only the Growth plan from the filter builder, its total the grand total", async () => {
    const user = userEvent.setup();
    render(<DataTableExtraE12Example />, { wrapper: UiKitTestProviders });
    const table = screen.getByRole("table", { name: "Subscriptions" });
    await addBuilderCondition(user, { column: "Plan", operator: "is any of", ticks: ["Growth"] });
    await waitFor((): void => expect(within(table).queryByRole("rowheader", { name: /^Plan: Enterprise/u })).toBeNull());
    expect(within(table).getByRole("rowheader", { name: /^Plan: Growth/u })).toBeTruthy();
    expect(table.querySelector("tfoot")?.textContent).toContain(ringgit(mrrOf((row) => row.plan === "Growth")));
  });

  it("exports the subscriptions as CSV, one line each, without the plan totals", async () => {
    const user = userEvent.setup();
    const sink = memoryExportSink();
    render(<DataTableExtraE12Example exportSink={sink} />, { wrapper: UiKitTestProviders });
    const { file } = await exportFile(user, sink, "CSV");
    expect(file?.name).toBe("Subscriptions.csv");
    const [header, ...lines] = csvLines(file);
    expect(header).toContain("Customer");
    expect(lines).toHaveLength(SUBSCRIPTIONS.length);
  });
});

describe("E12's labels", () => {
  it("gives each plan its own badge", () => {
    const plans: readonly SubscriptionRow["plan"][] = ["Starter", "Growth", "Scale", "Enterprise"];
    expect(new Set(plans.map(planVariantOf)).size).toBe(4);
  });

  it("names the billing period", () => {
    const first = SUBSCRIPTIONS.at(0);
    if (first === undefined) {
      throw new Error("no subscriptions");
    }
    expect(billingLabelOf({ ...first, billing: "annual" })).toBe("Annual");
    expect(billingLabelOf({ ...first, billing: "monthly" })).toBe("Monthly");
  });
});
