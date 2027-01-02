// @vitest-environment jsdom
// Scenario 5, Wholesale Onboarding, used: the queue tiles follow the search, an application opens onto its doors,
// two ticked applications are approved together (with Undo), a row's menu declines one, the side sheet opens an
// application and a door on four tabs, and axe finds nothing serious. The doors are child rows on the API (#51, D3).
import { type WholesaleLineRow, WholesaleLineRowSchema } from "@repo/contracts/showcase";
import { gridApplied, gridRejected, type GridBulkActionCommand, type GridCommandPort } from "@repo/ui-kit-logic";
import { cleanup, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";

import {
  WHOLESALE_DATASET,
  checkAnswer,
  creditLimitRule,
  DataTableScenario05Example,
  bulkDecisionPort,
  decideApplications,
  decideRow,
  decisionMessage,
  decisionOf,
  decisionOfLine,
  decisionWord,
  onboardingWrites,
  queueTiles,
  queueVariant,
  riskTone,
  targetIds,
  undoDecision,
  type OnboardingCommand,
} from "@/features/showcase/examples/data-table/data-table-scenario-05";
import { showcaseKpisOf } from "@/features/showcase/utils/showcase-presentation";

import { accessibilityViolations } from "../../../../../../../../packages/ui/test/axe";
import { installJsdomUiShims } from "../../../../../../test/showcase/jsdom-ui-shims";
import { renderOver, storedApi, storedDataset, storedRows } from "./data-table-scenario-api";
import { csvLines, exportFile, memoryExportSink } from "./data-table-wiring-test-kit";

const LINES = storedRows(WHOLESALE_DATASET, WholesaleLineRowSchema);
const APPLICATIONS = LINES.filter((line) => line.parentId === null);

/** The doors an application would supply: its child rows. */
function doorsOf(application: WholesaleLineRow): readonly WholesaleLineRow[] {
  return LINES.filter((line) => line.parentId === application.id);
}

/** The first door of an application. */
function firstDoor(application: WholesaleLineRow): WholesaleLineRow {
  const [door] = doorsOf(application);
  if (door === undefined) throw new Error(`no door of ${application.id}`);
  return door;
}

/** When a line arrived; a door's line has no time. */
function arrival(line: WholesaleLineRow): number {
  return line.submittedAt ?? 0;
}

/** The applications whose company no other line shares, newest first, so a name finds one row. */
const UNIQUE: readonly WholesaleLineRow[] = APPLICATIONS.filter(
  (application) => LINES.filter((other) => other.company === application.company).length === 1,
).toSorted((left, right) => arrival(right) - arrival(left));

/** The nth uniquely named application, newest first. */
function unique(at: number): WholesaleLineRow {
  const application = UNIQUE.at(at);
  if (application === undefined) throw new Error(`no application ${String(at)}`);
  return application;
}

/** The first uniquely named application with several doors. */
function withDoors(): WholesaleLineRow {
  const application = UNIQUE.find((candidate) => doorsOf(candidate).length > 1);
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
function decisionLabel(line: WholesaleLineRow): string {
  switch (decisionOfLine(line)) {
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
    const newest = APPLICATIONS.toSorted((left, right) => arrival(right) - arrival(left)).at(0);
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
      expect(figure(application.queue ?? "")).toContain("1");
    });
  });

  it("finds a door by its name on the API, under its application kept for context", async () => {
    const user = userEvent.setup();
    await renderOver(storedApi(WHOLESALE_DATASET), <DataTableScenario05Example />);
    const application = withDoors();
    const door = firstDoor(application);
    const named = LINES.filter((line) => line.company === door.company);
    await user.type(screen.getByRole("searchbox", { name: "Search rows" }), door.company);
    await waitFor((): void => {
      expect(rowOf(UNIQUE.find((other) => other.id !== application.id)?.id ?? "")).toBeNull();
    });
    expect(rowOf(application.id)).not.toBeNull();
    await user.click(inGrid().getByRole("button", { name: `Expand ${application.company}` }));
    await waitFor((): void => {
      expect(rowOf(door.id)).not.toBeNull();
    });
    expect(named.length).toBeGreaterThan(0);
  });

  it("shows every door of an application the search finds", async () => {
    const user = userEvent.setup();
    await renderOver(storedApi(WHOLESALE_DATASET), <DataTableScenario05Example />);
    const application = withDoors();
    await user.type(screen.getByRole("searchbox", { name: "Search rows" }), application.company);
    await waitFor((): void => {
      expect(rowOf(UNIQUE.find((other) => other.id !== application.id)?.id ?? "")).toBeNull();
    });
    await user.click(inGrid().getByRole("button", { name: `Expand ${application.company}` }));
    await waitFor((): void => {
      for (const door of doorsOf(application)) expect(rowOf(door.id)).not.toBeNull();
    });
  });

  it("shows an application for a door the search finds, with only that door, and counts it in its queue's tile", async () => {
    const user = userEvent.setup();
    await renderOver(storedApi(WHOLESALE_DATASET), <DataTableScenario05Example />);
    const application = APPLICATIONS.find(
      (candidate) =>
        doorsOf(candidate).length > 1 && LINES.filter((line) => line.company === firstDoor(candidate).company).length === 1,
    );
    if (application === undefined) throw new Error("no application with a uniquely named door");
    const [door, other] = doorsOf(application);
    await user.type(screen.getByRole("searchbox", { name: "Search rows" }), door?.company ?? "");
    await waitFor((): void => {
      expect(figure(application.queue ?? "")).toMatch(/\D1$/u);
    });
    for (const queue of ["New", "Credit check", "Awaiting documents", "Ready"].filter((name) => name !== application.queue)) {
      expect(figure(queue)).toMatch(/\D0$/u);
    }
    await user.click(inGrid().getByRole("button", { name: `Expand ${application.company}` }));
    await waitFor((): void => {
      expect(rowOf(door?.id ?? "")).not.toBeNull();
    });
    expect(rowOf(other?.id ?? "")).toBeNull();
  });

  it("narrows the queue to one from its preset, and counts its applications on the API", async () => {
    const user = userEvent.setup();
    await renderOver(storedApi(WHOLESALE_DATASET), <DataTableScenario05Example />);
    await user.click(within(screen.getByRole("group", { name: "Queue" })).getByRole("button", { name: "Ready" }));
    const ready = APPLICATIONS.filter((application) => application.queue === "Ready");
    await waitFor((): void => {
      expect(screen.getAllByRole("row").filter((row) => row.getAttribute("data-row-id") !== null)).toHaveLength(ready.length);
    });
    // The tiles read the queue a render behind the table (a deferred match), so they are waited for too.
    await waitFor((): void => {
      expect(figure("New")).toMatch(/\D0$/u);
    });
    expect(figure("Ready")).toContain(String(ready.length));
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
    await waitFor((): void => expect(rowOf(firstDoor(application).id)).not.toBeNull());
    const opened = await exportFile(user, sink, "CSV");
    const rows = APPLICATIONS.length + doorsOf(application).length;
    expect(opened.message).toBe(`Saved Wholesale applications.csv with ${String(rows)} rows.`);
    expect(csvLines(opened.file)).toHaveLength(rows + 1);
  });

  it("opens an application onto the doors it would supply", async () => {
    const user = userEvent.setup();
    await renderOver(storedApi(WHOLESALE_DATASET), <DataTableScenario05Example />);
    const application = withDoors();
    const door = firstDoor(application);
    expect(rowOf(door.id)).toBeNull();
    await user.click(inGrid().getByRole("button", { name: `Expand ${application.company}` }));
    await waitFor((): void => {
      expect(rowOf(door.id)).not.toBeNull();
    });
    expect(rowOf(door.id)?.textContent).toContain(door.company);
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
    await waitFor((): void => {
      expect(cellOf(first.id, "decision").textContent).toContain("Approved");
      expect(cellOf(second.id, "decision").textContent).toContain("Approved");
    });
    await user.click(screen.getByRole("button", { name: "Undo" }));
    await waitFor((): void => {
      expect(screen.queryByText("2 applications: approved.")).toBeNull();
      expect(cellOf(first.id, "decision").textContent).toContain(decisionLabel(first));
      expect(cellOf(second.id, "decision").textContent).toContain(decisionLabel(second));
    });
  });

  it("edits an application's decision, terms and credit limit in their cells, refusing a limit above the request", async () => {
    const user = userEvent.setup();
    await renderOver(storedApi(WHOLESALE_DATASET), <DataTableScenario05Example />);
    const application = unique(0);
    const limit = (): HTMLElement => cellOf(application.id, "creditLimit");
    await user.dblClick(limit());
    const tooMuch = ((application.requestedCredit ?? 0) + 100) / 100;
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
    const label = decisionLabel({ ...application, decision });
    await user.click(await screen.findByRole("option", { name: label }));
    await waitFor((): void => {
      expect(cellOf(application.id, "decision").textContent).toContain(label);
    });
    const terms = application.terms === "COD" ? "Net 60" : "COD";
    await user.dblClick(cellOf(application.id, "terms"));
    await user.click(await screen.findByRole("option", { name: terms }));
    await waitFor((): void => {
      expect(cellOf(application.id, "terms").textContent).toContain(terms);
    });
    await user.click(screen.getByRole("button", { name: "Undo edit" }));
    await waitFor((): void => {
      expect(cellOf(application.id, "terms").textContent).toContain(application.terms ?? "");
    });
  });

  it("declines one application from its menu", async () => {
    const user = userEvent.setup();
    await renderOver(storedApi(WHOLESALE_DATASET), <DataTableScenario05Example />);
    const application = UNIQUE.find((candidate) => candidate.decision !== "declined") ?? unique(0);
    await user.click(inGrid().getByRole("button", { name: `Actions for ${application.company}` }));
    await user.click(within(await screen.findByRole("menu")).getByRole("menuitem", { name: "Decline" }));
    expect(await screen.findByText(`${application.company}: declined.`)).toBeTruthy();
    await waitFor((): void => {
      expect(cellOf(application.id, "decision").textContent).toContain("Declined");
    });
  });

  it("opens an application in the side sheet on its four tabs", async () => {
    const user = userEvent.setup();
    await renderOver(storedApi(WHOLESALE_DATASET), <DataTableScenario05Example />);
    const application = withDoors();
    await user.click(inGrid().getByRole("button", { name: `Open ${application.company}` }));
    const dialog = await screen.findByRole("dialog", { name: application.company });
    expect(await within(dialog).findByText(application.contact ?? "")).toBeTruthy();
    await user.click(within(dialog).getByRole("tab", { name: "Doors" }));
    const doors = await within(dialog).findByRole("list", { name: `Doors ${application.company} would supply` });
    expect(within(doors).getAllByRole("listitem")).toHaveLength(doorsOf(application).length);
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
    const door = firstDoor(application);
    await user.click(inGrid().getByRole("button", { name: `Expand ${application.company}` }));
    const row = await waitFor((): Element => {
      const found = rowOf(door.id);
      if (found === null) throw new Error("no door row");
      return found;
    });
    if (!(row instanceof HTMLElement)) throw new Error("no door row");
    expect(
      within(row)
        .queryByRole("checkbox", { name: /^Select row/u })
        ?.hasAttribute("disabled") ?? true,
    ).toBe(true);
    await user.click(within(row).getByRole("button", { name: `Open ${door.company}` }));
    const dialog = await screen.findByRole("dialog", { name: door.company });
    expect(
      await within(dialog).findByText(
        `${door.company}, in ${door.state ?? ""}, is one of the doors ${application.company} would supply.`,
      ),
    ).toBeTruthy();
  });
});

describe("the queue's rules", () => {
  /** A port that answers every command with `answer`, and keeps what it was sent. */
  function portAnswering(answer: "applied" | "rejected"): GridCommandPort<OnboardingCommand> & { sent: OnboardingCommand[] } {
    const sent: OnboardingCommand[] = [];
    return {
      sent,
      execute: (command: OnboardingCommand) => {
        sent.push(command);
        return Promise.resolve(answer === "applied" ? gridApplied(command.commandId) : gridRejected(command.commandId, "no"));
      },
    };
  }

  it("read a check, a decision, a queue, a risk, on an application's line and a door's", () => {
    const application = unique(0);
    const door = firstDoor(application);
    expect(checkAnswer(application, "halal")).toBe(application.checks?.halal);
    expect(checkAnswer(application, "registration")).toBe(application.checks?.registration);
    expect(checkAnswer(application, "bankReference")).toBe(application.checks?.bankReference);
    expect(checkAnswer(application, "tradeReference")).toBe(application.checks?.tradeReference);
    expect(checkAnswer(application, "other")).toBeNull();
    expect(checkAnswer(door, "halal")).toBeNull();
    expect([decisionOf("approve"), decisionOf("hold"), decisionOf("decline")]).toEqual(["approved", "hold", "declined"]);
    expect(decisionWord("pending")).toBe("back to pending");
    expect(decisionWord("hold")).toBe("on hold");
    expect(decisionOfLine(door)).toBe("pending");
    const queues = ["New", "Credit check", "Awaiting documents", "Ready", null] satisfies readonly WholesaleLineRow["queue"][];
    expect(queues.map((queue) => queueVariant({ ...application, queue }))).toEqual([
      "info-light",
      "warning-light",
      "focus-light",
      "success-light",
      "outline",
    ]);
    expect([
      riskTone({ ...application, riskScore: 80 }),
      riskTone({ ...application, riskScore: 50 }),
      riskTone({ ...application, riskScore: 10 }),
      riskTone(door),
    ]).toEqual(["danger", "warning", "success", "success"]);
  });

  it("write a decision of each application named, and a cell's field when it fits", () => {
    /** An edit of `columnId` on APP-1 to `value`. */
    const edit = (columnId: string, value: string): OnboardingCommand => ({
      type: "cell.edit",
      commandId: "c",
      rowId: "APP-1",
      columnId,
      value,
      previous: null,
      origin: "edit",
    });
    expect(
      onboardingWrites({ type: "decide-applications", commandId: "c", decisions: [{ id: "APP-1", decision: "hold" }] }),
    ).toEqual([{ datasetId: WHOLESALE_DATASET, rowId: "APP-1", changes: { decision: "hold" }, version: null }]);
    expect(onboardingWrites(edit("terms", "Net 14"))).toEqual([
      { datasetId: WHOLESALE_DATASET, rowId: "APP-1", columnId: "terms", changes: { terms: "Net 14" }, version: null },
    ]);
    expect(onboardingWrites(edit("terms", "Net 99"))).toBeNull();
    expect(onboardingWrites(edit("company", "Other"))).toBeNull();
  });

  it("decide on the applications a target names, keep them for Undo, and ignore a decision on none", async () => {
    const [first] = APPLICATIONS;
    const everyone = targetIds(
      { kind: "all-matching", queryKey: "q", excludedRowIds: [first?.id ?? ""], count: null, filter: null, search: "" },
      APPLICATIONS,
    );
    expect(everyone).toHaveLength(APPLICATIONS.length - 1);
    expect(targetIds({ kind: "rows", rowIds: ["a"] }, APPLICATIONS)).toEqual(["a"]);
    const port = portAnswering("applied");
    const decided = vi.fn();
    expect((await decideApplications(port, APPLICATIONS, ["none"], "approved", decided)).kind).toBe("applied");
    expect(port.sent).toEqual([]);
    await decideApplications(port, APPLICATIONS, everyone, "hold", decided);
    expect(decided).toHaveBeenCalledWith({ decision: "hold", before: APPLICATIONS.slice(1) });
    await undoDecision(port, { decision: "hold", before: APPLICATIONS.slice(1, 2) });
    const undone = port.sent.at(1);
    expect(undone?.type === "decide-applications" ? undone.decisions : null).toEqual(
      APPLICATIONS.slice(1, 2).map((line) => ({ id: line.id, decision: decisionOfLine(line) })),
    );
    decideRow(port, { original: {} }, "hold", decided);
    expect(port.sent).toHaveLength(2);
    decideRow(port, { original: APPLICATIONS.at(0) }, "hold", decided);
    expect(port.sent).toHaveLength(3);
    const failing = bulkDecisionPort(
      { load: () => Promise.resolve({ ok: false, error: { code: "unavailable", message: "down" } }) },
      port,
      decided,
    );
    const command = {
      type: "row.bulk-action",
      commandId: "b",
      actionId: "approve",
      target: { kind: "rows", rowIds: ["x"] },
    } satisfies GridBulkActionCommand;
    expect((await failing.execute(command, {})).kind).toBe("rejected");
    const refused = vi.fn();
    expect((await decideApplications(portAnswering("rejected"), APPLICATIONS, everyone, "hold", refused)).kind).toBe("rejected");
    expect(refused).not.toHaveBeenCalled();
    expect(decisionMessage({ decision: "hold", before: [] })).toBe("0 applications: on hold.");
    expect(decisionMessage({ decision: "approved", before: APPLICATIONS.slice(0, 1) })).toBe(
      `${first?.company ?? ""}: approved.`,
    );
  });

  it("count each queue's tile from the API's groups, a queue with none at zero, and keep the other tiles", () => {
    const kpis = showcaseKpisOf(storedDataset(WHOLESALE_DATASET).meta.kpis);
    const requested = kpis.find((kpi) => kpi.id === "requested")?.value.current;
    const tiles = queueTiles(kpis, new Map([["New", { rowCount: 2, figures: new Map() }]]), new Map());
    expect(tiles.map((tile) => tile.value.current)).toEqual([2, 0, 0, 0, requested]);
  });

  it("refuse a credit limit below zero or above the request", () => {
    const rule = creditLimitRule({ id: "a", value: (columnId) => (columnId === "requestedCredit" ? 10_000_00 : null) });
    expect(rule.schema?.safeParse(-1).success).toBe(false);
    expect(rule.validate?.(10_000_00)).toBeNull();
    expect(rule.validate?.(10_000_01)).toContain("RM");
  });
});
