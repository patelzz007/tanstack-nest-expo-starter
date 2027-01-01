// @vitest-environment jsdom
// Scenario 5, Wholesale Onboarding, used: the queue tiles follow the search, an application opens onto its doors,
// two ticked applications are approved together (with Undo), a row's menu declines one, the side sheet opens an
// application and a door on four tabs, and axe finds nothing serious.
import { type WholesaleApplicationRow, WholesaleApplicationRowSchema } from "@repo/contracts/showcase";
import { cleanup, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";

import {
  WHOLESALE_DATASET,
  checkAnswer,
  creditLimitRule,
  DataTableScenario05Example,
  decisionMessage,
  decisionOf,
  decisionWord,
  editedApplication,
  lineOf,
  monthlyVolumeOf,
  onboardingBoardAfter,
  queueVariant,
  riskTone,
  targetIds,
  type OnboardingBoard,
} from "@/features/showcase/examples/data-table/data-table-scenario-05";

import { accessibilityViolations } from "../../../../../../../../packages/ui/test/axe";
import { installJsdomUiShims } from "../../../../../../test/showcase/jsdom-ui-shims";
import { renderOver, storedApi, storedRows } from "./data-table-scenario-api";
import { csvLines, exportFile, memoryExportSink } from "./data-table-wiring-test-kit";

const APPLICATIONS = storedRows(WHOLESALE_DATASET, WholesaleApplicationRowSchema);

/** The applications whose company no other application shares, newest first, so a name finds one row. */
const UNIQUE: readonly WholesaleApplicationRow[] = APPLICATIONS.filter(
  (application) => APPLICATIONS.filter((other) => other.company === application.company).length === 1,
).toSorted((left, right) => right.submittedAt - left.submittedAt);

/** The nth uniquely named application, newest first. */
function unique(at: number): WholesaleApplicationRow {
  const application = UNIQUE.at(at);
  if (application === undefined) throw new Error(`no application ${String(at)}`);
  return application;
}

/** The first uniquely named application with several doors. */
function withDoors(): WholesaleApplicationRow {
  const application = UNIQUE.find((candidate) => candidate.doors.length > 1);
  if (application === undefined) throw new Error("no application with doors");
  return application;
}

/** The table cell of a line's column. */
function cellOf(id: string, column: string): HTMLElement {
  const cell = document.querySelector<HTMLElement>(`tr[data-row-id="${id}"] > td[data-column-id="${column}"]`);
  if (cell === null) throw new Error(`no cell ${id}/${column}`);
  return cell;
}

/** The body row of a line, or null when it is not drawn. */
function rowOf(id: string): Element | null {
  return document.querySelector(`tr[data-row-id="${id}"]`);
}

/** The figure a KPI card of the band shows. */
function figure(id: string): string {
  const card = document.querySelector(`[data-kpi-id="${id}"]`);
  if (card === null) throw new Error(`no KPI ${id}`);
  return card.textContent;
}

/** A decision as its status cell writes it. */
function decisionLabel(decision: WholesaleApplicationRow["decision"]): string {
  switch (decision) {
    case "pending":
      return "Pending";
    case "approved":
      return "Approved";
    case "hold":
      return "On hold";
    case "declined":
      return "Declined";
  }
}

let consoleError: ReturnType<typeof vi.spyOn>;

beforeEach((): void => {
  consoleError = vi.spyOn(console, "error");
});

afterEach((): void => {
  cleanup();
  expect(consoleError).not.toHaveBeenCalled();
  consoleError.mockRestore();
});

/** Queries inside the table itself: the cards for small screens hold the same controls, hidden by CSS alone. */
function inGrid(): ReturnType<typeof within> {
  return within(screen.getByRole("treegrid", { name: "Wholesale applications" }));
}

describe("DataTableScenario05Example", () => {
  installJsdomUiShims();

  it("draws the applications, newest first, with the queue tiles and no serious accessibility issue", async () => {
    await renderOver(storedApi(WHOLESALE_DATASET), <DataTableScenario05Example />);
    expect(screen.getByRole("treegrid", { name: "Wholesale applications" })).toBeTruthy();
    expect(screen.getByRole("region", { name: "Applications by queue" })).toBeTruthy();
    for (const queue of ["New", "Credit check", "Awaiting documents", "Ready"]) expect(figure(queue)).toContain("6");
    const newest = APPLICATIONS.toSorted((left, right) => right.submittedAt - left.submittedAt).at(0);
    const [firstBodyRow] = screen.getAllByRole("row").filter((row) => row.getAttribute("data-row-id") !== null);
    expect(firstBodyRow?.getAttribute("data-row-id")).toBe(newest?.id);
    expect(await accessibilityViolations(document.body)).toEqual([]);
  });

  it("counts only the applications the search leaves", async () => {
    const user = userEvent.setup();
    await renderOver(storedApi(WHOLESALE_DATASET), <DataTableScenario05Example />);
    const application = unique(0);
    await user.type(screen.getByRole("searchbox", { name: "Search rows" }), application.company);
    await waitFor((): void => {
      expect(figure(application.queue)).toContain("1");
    });
  });

  it("narrows the queue to one from its preset, the doors staying under their applications", async () => {
    const user = userEvent.setup();
    await renderOver(storedApi(WHOLESALE_DATASET), <DataTableScenario05Example />);
    await user.click(within(screen.getByRole("group", { name: "Queue" })).getByRole("button", { name: "Ready" }));
    const ready = APPLICATIONS.filter((application) => application.queue === "Ready");
    await waitFor((): void => {
      expect(screen.getAllByRole("row").filter((row) => row.getAttribute("data-row-id") !== null)).toHaveLength(ready.length);
    });
    expect(figure("Ready")).toContain(String(ready.length));
    expect(figure("New")).toContain("0");
  });

  it("exports the queue shown as CSV, one line per application, and an open application's doors under it", async () => {
    const user = userEvent.setup();
    const sink = memoryExportSink();
    await renderOver(storedApi(WHOLESALE_DATASET), <DataTableScenario05Example exportSink={sink} />);
    const { file, message } = await exportFile(user, sink, "CSV");
    expect(file?.name).toBe("Wholesale applications.csv");
    expect(message).toBe(`Saved Wholesale applications.csv with ${String(APPLICATIONS.length)} rows.`);
    expect(csvLines(file)).toHaveLength(APPLICATIONS.length + 1);
    const application = withDoors();
    await user.click(inGrid().getByRole("button", { name: `Expand ${application.company}` }));
    await waitFor((): void => expect(rowOf(application.doors.at(0)?.id ?? "")).not.toBeNull());
    const opened = await exportFile(user, sink, "CSV");
    const rows = APPLICATIONS.length + application.doors.length;
    expect(opened.message).toBe(`Saved Wholesale applications.csv with ${String(rows)} rows.`);
    expect(csvLines(opened.file)).toHaveLength(rows + 1);
  });

  it("opens an application onto the doors it would supply", async () => {
    const user = userEvent.setup();
    await renderOver(storedApi(WHOLESALE_DATASET), <DataTableScenario05Example />);
    const application = withDoors();
    const door = application.doors.at(0);
    expect(rowOf(door?.id ?? "")).toBeNull();
    await user.click(inGrid().getByRole("button", { name: `Expand ${application.company}` }));
    await waitFor((): void => {
      expect(rowOf(door?.id ?? "")).not.toBeNull();
    });
    expect(rowOf(door?.id ?? "")?.textContent).toContain(door?.name ?? "");
  });

  it("approves two ticked applications together, and puts their decisions back with Undo", async () => {
    const user = userEvent.setup();
    await renderOver(storedApi(WHOLESALE_DATASET), <DataTableScenario05Example />);
    const first = unique(0);
    const second = unique(1);
    await user.click(inGrid().getByRole("checkbox", { name: `Select row ${first.company}` }));
    await user.click(inGrid().getByRole("checkbox", { name: `Select row ${second.company}` }));
    const bar = await screen.findByRole("group", { name: "Bulk actions" });
    await user.click(within(bar).getByRole("button", { name: "Approve" }));
    expect(await screen.findByText("2 applications: approved.")).toBeTruthy();
    expect(rowOf(first.id)?.textContent).toContain("Approved");
    expect(rowOf(second.id)?.textContent).toContain("Approved");
    await user.click(screen.getByRole("button", { name: "Undo" }));
    await waitFor((): void => {
      expect(screen.queryByText("2 applications: approved.")).toBeNull();
    });
    expect(rowOf(first.id)?.textContent).toContain(decisionLabel(first.decision));
  });

  it("edits an application's decision, terms and credit limit in their cells, refusing a limit above the request", async () => {
    const user = userEvent.setup();
    await renderOver(storedApi(WHOLESALE_DATASET), <DataTableScenario05Example />);
    const application = unique(0);
    const limit = (): HTMLElement => cellOf(application.id, "creditLimit");
    await user.dblClick(limit());
    const tooMuch = (application.requestedCredit + 100) / 100;
    await user.keyboard(`{Control>}a{/Control}${String(tooMuch)}{Enter}`);
    const input = within(limit()).getByRole("textbox");
    expect(input.getAttribute("aria-invalid")).toBe("true");
    expect(document.getElementById(input.getAttribute("aria-describedby") ?? "")?.textContent).toContain("asked for");
    await user.keyboard("{Control>}a{/Control}1000{Enter}");
    await waitFor((): void => {
      expect(limit().textContent).toContain("1,000.00");
    });
    const decision = application.decision === "approved" ? "declined" : "approved";
    await user.dblClick(cellOf(application.id, "decision"));
    await user.click(await screen.findByRole("option", { name: decisionLabel(decision) }));
    await waitFor((): void => {
      expect(cellOf(application.id, "decision").textContent).toContain(decisionLabel(decision));
    });
    const terms = application.terms === "COD" ? "Net 60" : "COD";
    await user.dblClick(cellOf(application.id, "terms"));
    await user.click(await screen.findByRole("option", { name: terms }));
    await waitFor((): void => {
      expect(cellOf(application.id, "terms").textContent).toContain(terms);
    });
    await user.click(screen.getByRole("button", { name: "Undo edit" }));
    await waitFor((): void => {
      expect(cellOf(application.id, "terms").textContent).toContain(application.terms);
    });
  });

  it("declines one application from its menu", async () => {
    const user = userEvent.setup();
    await renderOver(storedApi(WHOLESALE_DATASET), <DataTableScenario05Example />);
    const application = UNIQUE.find((candidate) => candidate.decision !== "declined") ?? unique(0);
    await user.click(inGrid().getByRole("button", { name: `Actions for ${application.company}` }));
    await user.click(within(await screen.findByRole("menu")).getByRole("menuitem", { name: "Decline" }));
    expect(await screen.findByText(`${application.company}: declined.`)).toBeTruthy();
    expect(rowOf(application.id)?.textContent).toContain("Declined");
  });

  it("opens an application in the side sheet on its four tabs", async () => {
    const user = userEvent.setup();
    await renderOver(storedApi(WHOLESALE_DATASET), <DataTableScenario05Example />);
    const application = withDoors();
    await user.click(inGrid().getByRole("button", { name: `Open ${application.company}` }));
    const dialog = await screen.findByRole("dialog", { name: application.company });
    expect(within(dialog).getByText(application.contact)).toBeTruthy();
    await user.click(within(dialog).getByRole("tab", { name: "Doors" }));
    const doors = within(dialog).getByRole("list", { name: `Doors ${application.company} would supply` });
    expect(within(doors).getAllByRole("listitem")).toHaveLength(application.doors.length);
    await user.click(within(dialog).getByRole("tab", { name: "Checks" }));
    expect(within(dialog).getByText("Halal certificate")).toBeTruthy();
    await user.click(within(dialog).getByRole("tab", { name: "History" }));
    expect(within(dialog).getByText("Application submitted")).toBeTruthy();
    expect(await accessibilityViolations(dialog)).toEqual([]);
  });

  it("opens a door in the side sheet, under its application", async () => {
    const user = userEvent.setup();
    await renderOver(storedApi(WHOLESALE_DATASET), <DataTableScenario05Example />);
    const application = withDoors();
    const door = application.doors.at(0);
    await user.click(inGrid().getByRole("button", { name: `Expand ${application.company}` }));
    const row = await waitFor((): Element => {
      const found = rowOf(door?.id ?? "");
      if (found === null) throw new Error("no door row");
      return found;
    });
    if (!(row instanceof HTMLElement)) throw new Error("no door row");
    expect(
      within(row)
        .queryByRole("checkbox", { name: /^Select row/u })
        ?.hasAttribute("disabled") ?? true,
    ).toBe(true);
    await user.click(within(row).getByRole("button", { name: `Open ${door?.name ?? ""}` }));
    const dialog = await screen.findByRole("dialog", { name: door?.name ?? "" });
    expect(
      within(dialog).getByText(
        `${door?.name ?? ""}, in ${door?.state ?? ""}, is one of the doors ${application.company} would supply.`,
      ),
    ).toBeTruthy();
  });
});

describe("the queue's rules", () => {
  it("read a check, a decision, a queue, a risk and a volume", () => {
    const application = unique(0);
    expect(checkAnswer(application, "halal")).toBe(application.checks.halal);
    expect(checkAnswer(application, "registration")).toBe(application.checks.registration);
    expect(checkAnswer(application, "bankReference")).toBe(application.checks.bankReference);
    expect(checkAnswer(application, "tradeReference")).toBe(application.checks.tradeReference);
    expect(checkAnswer(application, "other")).toBeNull();
    expect([decisionOf("approve"), decisionOf("hold"), decisionOf("decline")]).toEqual(["approved", "hold", "declined"]);
    expect(decisionWord("pending")).toBe("back to pending");
    expect(decisionWord("hold")).toBe("on hold");
    const line = lineOf(application);
    expect(
      (["New", "Credit check", "Awaiting documents", "Ready"] satisfies readonly WholesaleApplicationRow["queue"][]).map(
        (queue) => queueVariant({ ...line, application: { ...application, queue } }),
      ),
    ).toEqual(["info-light", "warning-light", "focus-light", "success-light"]);
    expect([
      riskTone({ ...application, riskScore: 80 }),
      riskTone({ ...application, riskScore: 50 }),
      riskTone({ ...application, riskScore: 10 }),
    ]).toEqual(["danger", "warning", "success"]);
    const volume = application.doors.reduce((sum, door) => sum + door.monthlyVolume, 0);
    expect(monthlyVolumeOf(line)).toBe(volume);
    const [doorLine] = line.doors;
    expect(doorLine === undefined ? null : monthlyVolumeOf(doorLine)).toBe(application.doors.at(0)?.monthlyVolume);
  });

  it("decide on the applications a target names, and ignore a change with nothing to act on", () => {
    const board: OnboardingBoard = { applications: APPLICATIONS, last: null };
    expect(onboardingBoardAfter(board, { kind: "undo" })).toBe(board);
    expect(onboardingBoardAfter(board, { kind: "decide", ids: ["none"], decision: "approved" })).toBe(board);
    const [first] = APPLICATIONS;
    const everyone = targetIds(
      { kind: "all-matching", queryKey: "q", excludedRowIds: [first?.id ?? ""], count: null, filter: null, search: "" },
      APPLICATIONS,
    );
    expect(everyone).toHaveLength(APPLICATIONS.length - 1);
    expect(targetIds({ kind: "rows", rowIds: ["a"] }, APPLICATIONS)).toEqual(["a"]);
    const held = onboardingBoardAfter(board, { kind: "decide", ids: everyone, decision: "hold" });
    expect(held.applications.filter((application) => application.decision === "hold")).toHaveLength(APPLICATIONS.length - 1);
    expect(decisionMessage({ decision: "hold", before: [] })).toBe("0 applications: on hold.");
  });

  it("edit an application's own fields, and keep it for another row, another field or a value that does not fit", () => {
    const application = unique(0);
    /** An edit of `columnId` on row `rowId`. */
    const edit = (rowId: string, columnId: string, value: string | number) =>
      editedApplication(application, { rowId, columnId, value, previous: null, origin: "edit" });
    expect(edit(application.id, "terms", "Net 14").terms).toBe("Net 14");
    expect(edit(application.id, "creditLimit", 500).creditLimit).toBe(500);
    expect(edit("other", "terms", "Net 14")).toBe(application);
    expect(edit(application.id, "terms", "Net 99")).toBe(application);
    const board: OnboardingBoard = { applications: [application], last: null };
    const edited = onboardingBoardAfter(board, {
      kind: "edit",
      edit: { rowId: application.id, columnId: "decision", value: "hold", previous: null, origin: "edit" },
    });
    expect(edited.applications.at(0)?.decision).toBe("hold");
    expect(edited.last).toBeNull();
  });

  it("refuse a credit limit below zero or above the request", () => {
    const rule = creditLimitRule({ id: "a", value: (columnId) => (columnId === "requestedCredit" ? 10_000_00 : null) });
    expect(rule.schema?.safeParse(-1).success).toBe(false);
    expect(rule.validate?.(10_000_00)).toBeNull();
    expect(rule.validate?.(10_000_01)).toContain("RM");
  });
});
