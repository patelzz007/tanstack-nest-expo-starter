// @vitest-environment jsdom
import type { GridFileExportRequest } from "@repo/contracts";
import { InvoiceRowSchema } from "@repo/contracts/showcase";
import { toastMessage } from "@repo/ui/components/toast";
import { act, fireEvent, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vite-plus/test";

import {
  DataTableScenario27Example,
  groupIdOf,
  HIGH_RISK_MATCH,
  INVOICE_DATASET,
  invoiceKpis,
  OVERDUE_MATCH,
  OPEN_STEP,
  stepTone,
  timelineTile,
} from "@/features/showcase/examples/data-table/data-table-scenario-27";
import { showcaseKpisOf } from "@/features/showcase/utils/showcase-presentation";

import { kpiLabels, kpiTile, pageViolations, rowIds, tableNamed, useScenarioHarness } from "./data-table-scenario-16-30-harness";
import { expectOpeningAnalytics, renderOver, settle, storedApi, storedDataset, storedRows } from "./data-table-scenario-api";
import { exportFile, memoryExportSink, openExport } from "./data-table-wiring-test-kit";

useScenarioHarness();

/** The 60 invoices the API stores. */
const INVOICE_ROWS = storedRows(INVOICE_DATASET, InvoiceRowSchema);

afterEach((): void => {
  vi.restoreAllMocks();
});

/** The invoices of one next step, the largest ringgit balance first. */
function invoicesOf(step: string): string[] {
  return INVOICE_ROWS.filter((row) => row.nextStep === step)
    .toSorted((left, right) => right.balanceMyr - left.balanceMyr)
    .map((row) => row.id);
}

/** The next steps, the one expected to be paid latest first. */
function stepsByLateness(): string[] {
  const days = new Map<string, number[]>();
  for (const row of INVOICE_ROWS) days.set(row.nextStep, [...(days.get(row.nextStep) ?? []), row.expectedDaysLate]);
  const average = (values: readonly number[]): number => values.reduce((sum, value) => sum + value, 0) / values.length;
  return [...days.entries()].toSorted(([, left], [, right]) => average(right) - average(left)).map(([step]) => step);
}

/** The row of an invoice. */
function invoiceRow(table: HTMLElement, id: string): HTMLElement {
  const found = table.querySelector<HTMLElement>(`tr[data-row-id="${id}"]`);
  if (found === null) throw new Error(`No invoice ${id}`);
  return found;
}

describe("scenario 27, Invoice Manager", () => {
  it("sections the stored invoices by next step, the most overdue first, with only the escalations open", async () => {
    const api = storedApi(INVOICE_DATASET);
    await renderOver(api, <DataTableScenario27Example />);
    expectOpeningAnalytics(api, INVOICE_DATASET, ["nextStep"]);
    const table = tableNamed("Invoice manager");
    const groups = [...table.querySelectorAll('tr[data-slot="data-table-group-row"]')].map((row) =>
      row.getAttribute("data-group-id"),
    );
    expect(groups).toEqual(stepsByLateness().map(groupIdOf));
    expect(rowIds(table)).toEqual(invoicesOf(OPEN_STEP));
    expect(kpiLabels("Key figures")).toEqual(["outstanding", "overdue", "highRisk", "invoices"]);
    expect(await pageViolations()).toEqual([]);
  });

  it("writes an amount in the invoice's own currency and the total in ringgit", async () => {
    await renderOver(storedApi(INVOICE_DATASET), <DataTableScenario27Example />);
    const table = tableNamed("Invoice manager");
    fireEvent.click(screen.getByRole("button", { name: "Expand all" }));
    const foreign = INVOICE_ROWS.find((row) => row.currency === "JPY");
    await settle((): void => {
      expect(invoiceRow(table, foreign?.id ?? "").textContent).toMatch(/¥|JP¥|JPY/u);
    });
    await settle((): void => {
      expect(table.querySelector('tr[data-slot="data-table-total-row"]')?.textContent).toMatch(/RM/u);
    });
  });

  it("sends a reminder once: the status line and a toast say so, and the action goes", async () => {
    const success = vi.spyOn(toastMessage, "success");
    await renderOver(storedApi(INVOICE_DATASET), <DataTableScenario27Example />);
    const table = tableNamed("Invoice manager");
    const [id] = invoicesOf(OPEN_STEP);
    const row = invoiceRow(table, id ?? "");
    fireEvent.click(within(row).getByRole("button", { name: "Send reminder" }));
    const invoice = INVOICE_ROWS.find((item) => item.id === id);
    await settle((): void => {
      expect(screen.getByText(`Reminder sent to ${invoice?.customer ?? ""} for ${id ?? ""}.`)).toBeDefined();
    });
    await settle((): void => {
      expect(success).toHaveBeenCalledOnce();
    });
    await settle((): void => {
      expect(within(invoiceRow(table, id ?? "")).queryByRole("button", { name: "Send reminder" })).toBeNull();
    });
  });

  it("records a payment once the reminder has gone: the invoice leaves the escalations and the outstanding figure drops, and the API is told", async () => {
    vi.spyOn(toastMessage, "success");
    const api = storedApi(INVOICE_DATASET);
    await renderOver(api, <DataTableScenario27Example />);
    const table = tableNamed("Invoice manager");
    const [id] = invoicesOf(OPEN_STEP);
    const before = kpiTile("outstanding").textContent;
    fireEvent.click(within(invoiceRow(table, id ?? "")).getByRole("button", { name: "Send reminder" }));
    fireEvent.click(within(invoiceRow(table, id ?? "")).getByRole("button", { name: "Record payment" }));
    await settle((): void => {
      expect(rowIds(table)).not.toContain(id);
    });
    await settle((): void => {
      expect(kpiTile("outstanding").textContent).not.toBe(before);
    });
    await settle((): void => {
      expect(screen.getByText(`Payment recorded for ${id ?? ""}; it now waits on the bank.`)).toBeDefined();
    });
    await settle((): void => {
      expect(api.changes).toEqual([
        {
          datasetId: INVOICE_DATASET,
          rowId: id ?? "",
          change: { changes: { balance: 0, balanceMyr: 0, risk: "low", nextStep: "Awaiting payment" }, version: null },
        },
      ]);
    });
  });

  it("records a payment from the row's menu, where it waits beside the reminder", async () => {
    vi.spyOn(toastMessage, "success");
    await renderOver(storedApi(INVOICE_DATASET), <DataTableScenario27Example />);
    const table = tableNamed("Invoice manager");
    const [id] = invoicesOf(OPEN_STEP);
    await act(async () => {
      fireEvent.click(within(invoiceRow(table, id ?? "")).getByRole("button", { name: "More actions" }));
    });
    await act(async () => {
      fireEvent.click(await screen.findByRole("menuitem", { name: "Record payment" }));
    });
    await settle((): void => {
      expect(rowIds(table)).not.toContain(id);
    });
  });

  it("reads the key figures from the API's sums, an overdue or high-risk figure with no rows as nothing", () => {
    const kpis = showcaseKpisOf(storedDataset(INVOICE_DATASET).meta.kpis);
    const balance = new Map([["balanceMyr:sum", 500]]);
    const read = (overdue: ReadonlyMap<string, number>, highRisk: ReadonlyMap<string, number>): Map<string, number> =>
      new Map(invoiceKpis(kpis, balance, overdue, highRisk).map((kpi) => [kpi.id, kpi.value.current]));
    expect(read(new Map([["balanceMyr:sum", 200]]), new Map([["balanceMyr:sum", 100]]))).toEqual(
      new Map([
        ["outstanding", 500],
        ["overdue", 200],
        ["highRisk", 100],
        ["invoices", kpis.find((kpi) => kpi.id === "invoices")?.value.current ?? 0],
      ]),
    );
    expect(read(new Map(), new Map()).get("overdue")).toBe(0);
    expect(read(new Map(), new Map()).get("highRisk")).toBe(0);
    expect(OVERDUE_MATCH.filter?.children).toHaveLength(2);
    expect(HIGH_RISK_MATCH.search).toBe("");
  });

  it("tones the steps and tiles the timeline", () => {
    expect(stepTone("Escalate")).toBe("red");
    expect(stepTone("Write off")).toBe("secondary");
    expect(timelineTile(0)).toEqual({ label: "Not open", tone: "muted", fill: "outline" });
    expect(timelineTile(1).label).toBe("Open");
    expect(timelineTile(2).label).toBe("Falls due");
    expect(timelineTile(3).label).toBe("Expected payment");
  });

  it("exports every one of the 60 invoices through the API's Excel workbook, and its PDF too", async () => {
    const user = userEvent.setup();
    const sink = memoryExportSink();
    const asked: GridFileExportRequest[] = [];
    const api = storedApi(INVOICE_DATASET, {
      export: ({ request }) => {
        asked.push(request);
        // The fake writes the rows the request matches as CSV lines, one per invoice, whatever the format.
        return ["Invoice", ...INVOICE_ROWS.map((row) => row.id)].join("\r\n");
      },
    });
    await renderOver(api, <DataTableScenario27Example exportSink={sink} />);
    const excel = await openExport(user, "Excel (XLSX)");
    expect(within(excel).getByRole("radio", { name: "Every matching row (60 rows)", checked: true })).toBeTruthy();
    await user.click(within(excel).getByRole("button", { name: "Cancel" }));
    const workbook = await exportFile(user, sink, "Excel (XLSX)");
    expect(workbook.file?.name).toBe("Invoices.xlsx");
    expect(workbook.file?.mediaType).toBe("application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");
    expect(new TextDecoder().decode(workbook.file?.bytes).split("\r\n")).toHaveLength(61);
    expect(asked.at(0)).toMatchObject({ format: "xlsx", title: "Invoices", search: "" });
    expect(asked.at(0)?.columns.map(({ field }) => field)).toContain("balanceMyr");
    const pdf = await exportFile(user, sink, "PDF");
    expect(pdf.file).toMatchObject({ name: "Invoices.pdf", mediaType: "application/pdf" });
    expect(asked.at(1)).toMatchObject({ format: "pdf" });
  });

  it("exports the sections as shown as an Excel workbook, when this page is picked", async () => {
    const user = userEvent.setup();
    const sink = memoryExportSink();
    await renderOver(storedApi(INVOICE_DATASET), <DataTableScenario27Example exportSink={sink} />);
    const { file, message } = await exportFile(user, sink, "Excel (XLSX)", /^This page/u);
    expect(file?.name).toBe("Invoices.xlsx");
    expect(file?.mediaType).toBe("application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");
    expect(file?.bytes.byteLength).toBeGreaterThan(0);
    // The analytics view has the table's one live region, so it says the file was saved. The file holds the view as
    // shown: a row per next step, with the escalations' invoices open under theirs.
    const shown = stepsByLateness().length + invoicesOf(OPEN_STEP).length;
    expect(message).toBe(`Saved Invoices.xlsx with ${String(shown)} rows.`);
  });
});
