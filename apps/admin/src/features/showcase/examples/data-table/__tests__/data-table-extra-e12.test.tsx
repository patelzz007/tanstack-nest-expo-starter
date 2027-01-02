// @vitest-environment jsdom
// Extra scenario E12, Subscription management: rendered from the API's stored subscriptions, grouped by plan with exact MRR
// subtotals and the grand total, a plan opened to its subscriptions, the key figures above, and an axe scan with no
// console error.
import { type SubscriptionRow, SubscriptionRowSchema } from "@repo/contracts/showcase";
import { CurrencyFormatSpecSchema, formatCurrencyValue } from "@repo/ui-kit-logic";
import { act, cleanup, fireEvent, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type * as React from "react";
import { afterEach, describe, expect, it } from "vite-plus/test";

import {
  billingLabelOf,
  DataTableExtraE12Example,
  planVariantOf,
  SUBSCRIPTIONS_DATASET,
} from "@/features/showcase/examples/data-table/data-table-extra-e12";

import { servedDataset, storedRows } from "./data-table-extra-fixtures";
import { expectAccessible, renderServed, watchFreeExamples } from "./data-table-free-harness";
import { addBuilderCondition, csvLines, exportFile, type MemoryExportSink, memoryExportSink } from "./data-table-wiring-test-kit";

const SUBSCRIPTIONS: readonly SubscriptionRow[] = storedRows(SUBSCRIPTIONS_DATASET, SubscriptionRowSchema);

/** How many records of a group the table asks the API for at first. */
const GROUP_PAGE = 50;

/** Renders E12 over the stored subscriptions. */
async function renderE12(exportSink: MemoryExportSink = memoryExportSink()): Promise<void> {
  const api = servedDataset(SUBSCRIPTIONS_DATASET);
  await renderServed(
    (): React.JSX.Element => <DataTableExtraE12Example exportSink={exportSink} />,
    "Subscriptions",
    api.answer,
    api.answers,
  );
}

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
  watchFreeExamples();

  it("groups the subscriptions by plan, with each plan's exact MRR and the grand total", async () => {
    await renderE12();
    const table = screen.getByRole("treegrid", { name: "Subscriptions" });
    const header = within(table).getByRole("rowheader", { name: /^Plan: Growth/u });
    expect(header.closest("tr")?.textContent).toContain(ringgit(mrrOf((row) => row.plan === "Growth")));
    expect(table.querySelector("tfoot")?.textContent).toContain(ringgit(mrrOf(() => true)));
    // Enterprise sorts first, so its plan starts open; Growth opens beside it.
    const enterprise = SUBSCRIPTIONS.filter((row) => row.plan === "Enterprise").length;
    expect(table.querySelectorAll("tbody tr[data-row-id]")).toHaveLength(enterprise);

    act(() => fireEvent.click(within(table).getByRole("button", { name: "Expand Plan: Growth" })));
    // The API sends a group's records a page at a time: the first ${GROUP_PAGE} of Growth's, then "Show more".
    const growth = Math.min(SUBSCRIPTIONS.filter((row) => row.plan === "Growth").length, GROUP_PAGE);
    await waitFor((): void => expect(table.querySelectorAll("tbody tr[data-row-id]")).toHaveLength(enterprise + growth));

    const figures = screen.getByRole("region", { name: "Key figures of every subscription" });
    expect(within(figures).getAllByRole("listitem")).toHaveLength(4);
    expect(figures.textContent).toContain(ringgit(mrrOf(() => true)));

    await expectAccessible();
  });

  it("keeps only the Growth plan from the filter builder, its total the grand total", async () => {
    const user = userEvent.setup();
    await renderE12();
    const table = screen.getByRole("treegrid", { name: "Subscriptions" });
    await addBuilderCondition(user, { column: "Plan", operator: "is any of", ticks: ["Growth"] });
    await waitFor((): void => expect(within(table).queryByRole("rowheader", { name: /^Plan: Enterprise/u })).toBeNull());
    expect(within(table).getByRole("rowheader", { name: /^Plan: Growth/u })).toBeTruthy();
    expect(table.querySelector("tfoot")?.textContent).toContain(ringgit(mrrOf((row) => row.plan === "Growth")));
  });

  it("exports every matching subscription through the API as CSV, one line each, without the plan totals", async () => {
    const user = userEvent.setup();
    const sink = memoryExportSink();
    await renderE12(sink);
    const { file } = await exportFile(user, sink, "CSV", /^Every matching row/u);
    expect(file?.name).toBe("Subscriptions.csv");
    const [header, ...lines] = csvLines(file);
    expect(header).toContain("Customer");
    expect(lines).toHaveLength(SUBSCRIPTIONS.length);
  });

  it("exports the plans as shown to Excel, with their totals and the grand total from the API", async () => {
    const user = userEvent.setup();
    const sink = memoryExportSink();
    await renderE12(sink);
    const { file, message } = await exportFile(user, sink, "Excel (XLSX)");
    expect(file?.name).toBe("Subscriptions.xlsx");
    // A header row per plan, the open plan's subscriptions under it; the grand total is not counted as a row.
    const plans = new Set(SUBSCRIPTIONS.map((row) => row.plan)).size;
    const enterprise = SUBSCRIPTIONS.filter((row) => row.plan === "Enterprise").length;
    expect(message).toBe(`Saved Subscriptions.xlsx with ${String(plans + enterprise)} rows.`);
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
