// @vitest-environment jsdom
// Extra scenario E10, Compliance tracker, over the API's stored controls: nearest deadline first, the overdue ones
// flagged and counted by the API, evidence requested once and a review sent to the API from the row menu, a control's
// evidence opened, the Overdue quick filter asked of the API, and an axe scan; then the tracker's parts on their own.
import { type ComplianceControl, ComplianceControlSchema } from "@repo/contracts/showcase";
import type { GridRowActionCommand } from "@repo/ui-kit-logic";
import { cleanup, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it } from "vite-plus/test";

import {
  canRequestEvidence,
  COMPLIANCE_DATASET,
  complianceActionOf,
  compliancePanel,
  compliancePort,
  DataTableExtraE10Example,
  evidenceText,
  evidenceTone,
  overdueQuickFilter,
} from "@/features/showcase/examples/data-table/data-table-extra-e10";
import { latestValue } from "@/features/showcase/examples/data-table/data-table-extra-shared";

import { servedDataset, storedRows } from "./data-table-extra-fixtures";
import { expectAccessible, type RenderedFree, renderServed, watchFreeExamples } from "./data-table-free-harness";

const CONTROLS: readonly ComplianceControl[] = storedRows(COMPLIANCE_DATASET, ComplianceControlSchema);
const OVERDUE = CONTROLS.filter((control) => control.overdue);
const TABLE = "Compliance controls";

/** Renders E10 over the stored controls, once the API has counted the overdue ones. */
async function renderE10(): Promise<RenderedFree> {
  const api = servedDataset(COMPLIANCE_DATASET);
  const rendered = await renderServed(DataTableExtraE10Example, TABLE, api.answer, api.answers);
  await screen.findByRole("button", { name: `Overdue (${String(OVERDUE.length)})` });
  await waitFor((): void => {
    expect(screen.getByRole("grid", { name: TABLE }).querySelectorAll("tbody tr[data-row-id]").length).toBeGreaterThan(0);
  });
  return rendered;
}

/** The controls in the order the table starts in: nearest deadline first. */
const BY_DEADLINE: readonly ComplianceControl[] = CONTROLS.toSorted((left, right) => left.deadline.localeCompare(right.deadline));

/** The first control, nearest deadline first, that `matches`. */
function firstOnPage(matches: (control: ComplianceControl) => boolean): ComplianceControl {
  const control = BY_DEADLINE.slice(0, 10).find(matches);
  if (control === undefined) {
    throw new Error("no such control on the first page");
  }
  return control;
}

/** The grid's body row for `id`. */
function rowOf(id: string): HTMLElement {
  const row = screen.getByRole("grid", { name: "Compliance controls" }).querySelector<HTMLElement>(`tr[data-row-id="${id}"]`);
  if (row === null) {
    throw new Error(`no row ${id}`);
  }
  return row;
}

/** The announcer's text. */
function announced(): string {
  return document.querySelector('[data-slot="data-table-announcer"]')?.textContent ?? "";
}

/** A row-action command for `actionId` on `rowId`. */
function commandFor(actionId: string, rowId: string): GridRowActionCommand {
  return { type: "row.action", commandId: "command-1", actionId, rowId };
}

afterEach((): void => {
  cleanup();
});

describe("E10 compliance tracker", () => {
  watchFreeExamples();

  it("lists the controls nearest deadline first, flags the overdue ones and links to the evidence", async () => {
    const { asked } = await renderE10();
    expect(asked.at(-1)?.query.sorting).toEqual([{ field: "deadline", direction: "asc", nulls: "last" }]);
    const grid = screen.getByRole("grid", { name: TABLE });
    const ids = [...grid.querySelectorAll("tbody tr[data-row-id]")].map((row) => row.getAttribute("data-row-id"));
    expect(ids).toEqual(BY_DEADLINE.slice(0, 10).map((control) => control.id));
    const overdue = firstOnPage((control) => control.overdue);
    expect(rowOf(overdue.id).textContent).toContain("Overdue");
    const link = within(rowOf(overdue.id)).getByRole("link", { name: /Evidence for/u });
    expect(link.getAttribute("href")).toBe(overdue.evidenceUrl);
    expect(document.querySelector('[data-kpi-id="overdue"]')).not.toBeNull();
    await expectAccessible();
  });

  it("requests evidence once and sends a review to the API from the row menu, and opens its evidence", async () => {
    const user = userEvent.setup();
    const { changes } = await renderE10();
    const control = firstOnPage((candidate) => candidate.status !== "complete");
    await user.click(within(rowOf(control.id)).getByRole("button", { name: `Show details for ${control.id}` }));
    expect(screen.getByRole("region", { name: `Details for ${control.id}` }).textContent).toContain("Not sent");

    await user.click(within(rowOf(control.id)).getByRole("button", { name: `Actions for ${control.id}` }));
    await user.click(within(await screen.findByRole("menu")).getByRole("menuitem", { name: "Request evidence" }));
    await waitFor((): void => expect(announced()).toContain(`Request evidence: done for ${control.id}`));
    await user.click(within(rowOf(control.id)).getByRole("button", { name: `Actions for ${control.id}` }));
    const menu = await screen.findByRole("menu");
    expect(within(menu).getByRole("menuitem", { name: "Request evidence" }).getAttribute("aria-disabled")).toBe("true");
    const before = Date.now();
    await user.click(within(menu).getByRole("menuitem", { name: "Mark reviewed" }));
    await waitFor((): void => expect(announced()).toContain(`Mark reviewed: done for ${control.id}`));
    expect(changes.at(0)?.rowId).toBe(control.id);
    expect(Number(changes.at(0)?.change.changes["lastReviewedAt"])).toBeGreaterThanOrEqual(before);

    const panel = screen.getByRole("region", { name: `Details for ${control.id}` });
    expect(panel.textContent).toContain(evidenceText(control));
    expect(panel.textContent).toContain("Sent to the owner");
  });

  it("narrows to the overdue controls from the Overdue quick filter, the API's count in its name, and back", async () => {
    const user = userEvent.setup();
    await renderE10();
    const button = within(screen.getByRole("group", { name: "Quick filters" })).getByRole("button", {
      name: `Overdue (${String(OVERDUE.length)})`,
    });
    const grid = screen.getByRole("grid", { name: TABLE });
    const shownIds = (): string[] =>
      [...grid.querySelectorAll("tbody tr[data-row-id]")].map((row) => row.getAttribute("data-row-id") ?? "");
    await user.click(button);
    const ids = new Set(OVERDUE.map((control) => control.id));
    await waitFor((): void => {
      expect(shownIds().length).toBe(Math.min(10, OVERDUE.length));
      expect(shownIds().every((id) => ids.has(id))).toBe(true);
    });
    await user.click(button);
    await waitFor((): void => expect(shownIds()).toEqual(BY_DEADLINE.slice(0, 10).map((control) => control.id)));
  });
});

describe("E10's parts", () => {
  const open = CONTROLS.find((control) => control.status !== "complete" && !control.overdue) ?? CONTROLS.at(0);
  const complete = CONTROLS.find((control) => control.status === "complete");
  const overdue = CONTROLS.find((control) => control.overdue);

  it("requests evidence only for an unfinished control not yet asked", () => {
    if (open === undefined || complete === undefined) throw new Error("the data lacks an open or a complete control");
    expect(complianceActionOf(open, commandFor("request-evidence", open.id), new Set(), 0)).toEqual({
      kind: "request",
      controlId: open.id,
    });
    expect(canRequestEvidence(new Set([open.id]), open)).toBe(false);
    expect(complianceActionOf(open, commandFor("request-evidence", open.id), new Set([open.id]), 0).kind).toBe("refused");
    expect(complianceActionOf(complete, commandFor("request-evidence", complete.id), new Set(), 0).kind).toBe("refused");
  });

  it("marks the control reviewed at the time given, and refuses what it does not know", () => {
    if (open === undefined) throw new Error("the data lacks an open control");
    expect(complianceActionOf(open, commandFor("mark-reviewed", open.id), new Set(), 42)).toEqual({
      kind: "review",
      planned: {
        ok: true,
        changes: [{ datasetId: COMPLIANCE_DATASET, rowId: open.id, changes: { lastReviewedAt: 42 }, version: null }],
      },
    });
    expect(complianceActionOf(open, commandFor("archive", open.id), new Set(), 0)).toEqual({
      kind: "refused",
      reason: "The tracker has no such action.",
    });
    expect(complianceActionOf(undefined, commandFor("mark-reviewed", "CTL-none"), new Set(), 0)).toEqual({
      kind: "refused",
      reason: "The control is no longer tracked.",
    });
  });

  it("refuses an action on a control it cannot read, or one that cannot be done", async () => {
    if (complete === undefined) throw new Error("the data lacks a complete control");
    const port = (ok: boolean) =>
      compliancePort({
        source: {
          capabilities: { sorting: true, filtering: true, search: true, grouping: false, totals: true },
          load: () =>
            Promise.resolve(
              ok
                ? { ok: true, value: { rows: [complete], total: 1, nextCursor: null } }
                : { ok: false, error: { code: "unavailable", message: "down" } },
            ),
        },
        changes: { execute: () => Promise.resolve({ kind: "applied", commandId: "command-1" }) },
        requested: latestValue(new Set<string>()),
        request: () => undefined,
      });
    expect(await port(false).execute(commandFor("mark-reviewed", complete.id), {})).toMatchObject({
      kind: "rejected",
      reason: "down",
    });
    expect(await port(true).execute(commandFor("request-evidence", complete.id), {})).toMatchObject({ kind: "rejected" });
  });

  it("tones and words the evidence, names the quick filter before the count comes, and draws no panel for another row", () => {
    if (open === undefined || complete === undefined || overdue === undefined)
      throw new Error("the data lacks a control of each kind");
    expect(evidenceTone(complete)).toBe("success");
    expect(evidenceTone(overdue)).toBe("danger");
    expect(evidenceTone(open)).toBe("info");
    expect(evidenceText({ ...open, evidenceCount: 0, evidenceRequired: 1 })).toBe("0 of 1 document");
    expect(evidenceText({ ...open, evidenceCount: 2, evidenceRequired: 3 })).toBe("2 of 3 documents");
    expect(compliancePanel(new Set(), { id: "not a control" })).toBeNull();
    expect(overdueQuickFilter(new Map()).label).toBe("Overdue");
    expect(overdueQuickFilter(new Map([["status", []]])).label).toBe("Overdue (0)");
  });
});
