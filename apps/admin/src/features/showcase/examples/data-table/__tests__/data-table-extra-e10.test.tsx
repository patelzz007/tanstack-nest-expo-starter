// @vitest-environment jsdom
// Extra scenario E10, Compliance tracker: rendered from its seeded controls in deadline order, overdue controls
// flagged, the evidence link and bar, evidence requested and a control marked reviewed from the row menu, a control's
// evidence opened, and an axe scan with no console error; then the tracker's handlers on their own.
import type { GridRowActionCommand } from "@repo/ui-kit-logic";
import { cleanup, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";

import {
  canRequestEvidence,
  compliancePanel,
  DataTableExtraE10Example,
  evidenceText,
  evidenceTone,
  executeComplianceAction,
  type ComplianceState,
  overdueQuickFilter,
} from "@/features/showcase/examples/data-table/data-table-extra-e10";
import { complianceTrackerDataset, SAMPLE_AS_OF_MS, type ComplianceControl } from "@/features/showcase/sample-data/data-grid";

import { accessibilityViolations } from "../../../../../../../../packages/ui/test/axe";
import { installJsdomUiShims } from "../../../../../../test/showcase/jsdom-ui-shims";
import { UiKitTestProviders } from "../../../../../../test/showcase/providers";

const CONTROLS: readonly ComplianceControl[] = complianceTrackerDataset.rows().toArray();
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
  installJsdomUiShims();
  const errors = vi.fn();

  beforeEach((): void => {
    errors.mockReset();
    vi.spyOn(console, "error").mockImplementation(errors);
  });

  afterEach((): void => {
    vi.restoreAllMocks();
  });

  it("lists the controls nearest deadline first, flags the overdue ones and links to the evidence", async () => {
    render(<DataTableExtraE10Example />, { wrapper: UiKitTestProviders });
    const grid = screen.getByRole("grid", { name: "Compliance controls" });
    const ids = [...grid.querySelectorAll("tbody tr[data-row-id]")].map((row) => row.getAttribute("data-row-id"));
    expect(ids).toEqual(BY_DEADLINE.slice(0, 10).map((control) => control.id));
    const overdue = firstOnPage((control) => control.overdue);
    expect(rowOf(overdue.id).textContent).toContain("Overdue");
    const link = within(rowOf(overdue.id)).getByRole("link", { name: /Evidence for/u });
    expect(link.getAttribute("href")).toBe(overdue.evidenceUrl);
    expect(document.querySelector('[data-kpi-id="overdue"]')?.textContent).toContain(
      String(CONTROLS.filter((control) => control.overdue).length),
    );
    expect(await accessibilityViolations(document.body)).toEqual([]);
    expect(errors).not.toHaveBeenCalled();
  });

  it("requests evidence once and marks a control reviewed from the row menu, and opens its evidence", async () => {
    const user = userEvent.setup();
    render(<DataTableExtraE10Example />, { wrapper: UiKitTestProviders });
    const control = firstOnPage((candidate) => candidate.status !== "complete");
    await user.click(within(rowOf(control.id)).getByRole("button", { name: `Show details for ${control.id}` }));
    expect(screen.getByRole("region", { name: `Details for ${control.id}` }).textContent).toContain("Not sent");

    await user.click(within(rowOf(control.id)).getByRole("button", { name: `Actions for ${control.id}` }));
    await user.click(within(await screen.findByRole("menu")).getByRole("menuitem", { name: "Request evidence" }));
    expect(announced()).toContain(`Request evidence: done for ${control.id}`);
    await user.click(within(rowOf(control.id)).getByRole("button", { name: `Actions for ${control.id}` }));
    const menu = await screen.findByRole("menu");
    expect(within(menu).getByRole("menuitem", { name: "Request evidence" }).getAttribute("aria-disabled")).toBe("true");
    await user.click(within(menu).getByRole("menuitem", { name: "Mark reviewed" }));
    expect(announced()).toContain(`Mark reviewed: done for ${control.id}`);

    // The rows changed but kept their ids, so the open panel stays open and shows the request just sent.
    const panel = screen.getByRole("region", { name: `Details for ${control.id}` });
    expect(panel.textContent).toContain(evidenceText(control));
    expect(panel.textContent).toContain("Sent to the owner");
    expect(errors).not.toHaveBeenCalled();
  });
});

describe("E10's handlers", () => {
  const initial: ComplianceState = { controls: CONTROLS, requested: new Set() };
  const open = CONTROLS.find((control) => control.status !== "complete" && !control.overdue) ?? CONTROLS.at(0);
  const complete = CONTROLS.find((control) => control.status === "complete");
  const overdue = CONTROLS.find((control) => control.overdue);

  it("narrows to the overdue controls from the Overdue quick filter, its count in its name, and back", async () => {
    const user = userEvent.setup();
    render(<DataTableExtraE10Example />, { wrapper: UiKitTestProviders });
    const overdueControls = CONTROLS.filter((control) => control.overdue);
    const quick = screen.getByRole("group", { name: "Quick filters" });
    const button = within(quick).getByRole("button", { name: `Overdue (${String(overdueControls.length)})` });
    const grid = screen.getByRole("grid", { name: "Compliance controls" });
    const shownIds = (): string[] =>
      [...grid.querySelectorAll("tbody tr[data-row-id]")].map((row) => row.getAttribute("data-row-id") ?? "");
    await user.click(button);
    const ids = new Set(overdueControls.map((control) => control.id));
    await waitFor((): void => {
      expect(shownIds().length).toBe(Math.min(10, overdueControls.length));
      expect(shownIds().every((id) => ids.has(id))).toBe(true);
    });
    await user.click(button);
    await waitFor((): void => expect(shownIds()).toEqual(BY_DEADLINE.slice(0, 10).map((control) => control.id)));
    expect(overdueQuickFilter([]).label).toBe("Overdue (0)");
  });

  it("requests evidence only for an unfinished control not yet asked", () => {
    if (open === undefined || complete === undefined) {
      throw new Error("the seed lacks an open or a complete control");
    }
    const asked = executeComplianceAction(initial, commandFor("request-evidence", open.id));
    expect(asked.result).toEqual({ kind: "applied", commandId: "command-1" });
    expect(canRequestEvidence(asked.state, open)).toBe(false);
    expect(executeComplianceAction(asked.state, commandFor("request-evidence", open.id)).result.kind).toBe("rejected");
    expect(executeComplianceAction(initial, commandFor("request-evidence", complete.id)).result.kind).toBe("rejected");
  });

  it("marks only the named control reviewed as of the sample day, and refuses what it does not know", () => {
    if (open === undefined) {
      throw new Error("the seed lacks an open control");
    }
    const reviewed = executeComplianceAction(initial, commandFor("mark-reviewed", open.id));
    expect(reviewed.state.controls.find((control) => control.id === open.id)?.lastReviewedAt).toBe(SAMPLE_AS_OF_MS);
    expect(reviewed.state.controls.filter((control, index) => control !== CONTROLS.at(index))).toHaveLength(1);
    expect(executeComplianceAction(initial, commandFor("archive", open.id)).state).toBe(initial);
    expect(executeComplianceAction(initial, commandFor("mark-reviewed", "CTL-none")).result).toMatchObject({
      kind: "rejected",
      reason: "The control is no longer tracked.",
    });
  });

  it("tones and words the evidence, and draws no panel for a missing control", () => {
    if (open === undefined || complete === undefined || overdue === undefined) {
      throw new Error("the seed lacks a control of each kind");
    }
    expect(evidenceTone(complete)).toBe("success");
    expect(evidenceTone(overdue)).toBe("danger");
    expect(evidenceTone(open)).toBe("info");
    expect(evidenceText({ ...open, evidenceCount: 0, evidenceRequired: 1 })).toBe("0 of 1 document");
    expect(evidenceText({ ...open, evidenceCount: 2, evidenceRequired: 3 })).toBe("2 of 3 documents");
    expect(compliancePanel(initial, undefined)).toBeNull();
  });
});
