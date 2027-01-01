// @vitest-environment jsdom
// Extra scenario E8, Approval queue: rendered from its seeded requests, every pending request the filter matches
// approved after its count is confirmed, one request rejected, the decision undone, a request's details opened, and an
// axe scan with no console error; then the queue's handlers on their own.
import type { GridAllMatchingTarget, GridBulkActionCommand, GridRecordTarget } from "@repo/ui-kit-logic";
import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";

import {
  APPROVAL_CATALOG,
  approvalPanel,
  approvalTypeLabel,
  DataTableExtraE08Example,
  decideRequests,
  decisionOf,
  executeApprovalCommand,
  priorityVariant,
  undoLabel,
  undoLastDecision,
  waitingText,
  type ApprovalQueueState,
} from "@/features/showcase/examples/data-table/data-table-extra-e08";
import {
  createScenarioStore,
  resolveBulkTarget,
  rowLookup,
} from "@/features/showcase/examples/data-table/data-table-extra-shared";
import { approvalQueueDataset, type ApprovalRequest } from "@/features/showcase/sample-data/data-grid";

import { accessibilityViolations } from "../../../../../../../../packages/ui/test/axe";
import { installJsdomUiShims } from "../../../../../../test/showcase/jsdom-ui-shims";
import { UiKitTestProviders } from "../../../../../../test/showcase/providers";

const REQUESTS: readonly ApprovalRequest[] = approvalQueueDataset.rows().toArray();
const PENDING: readonly ApprovalRequest[] = REQUESTS.filter((request) => request.status === "pending");
/** The requests waiting for a decision, as the key figure counts them: pending or escalated. */
const WAITING = REQUESTS.filter((request) => request.status === "pending" || request.status === "escalated").length;

/** The first request with `status` on the first page of ten. */
function firstOnPageWith(status: ApprovalRequest["status"]): ApprovalRequest {
  const request = REQUESTS.slice(0, 10).find((candidate) => candidate.status === status);
  if (request === undefined) {
    throw new Error(`no ${status} request on the first page`);
  }
  return request;
}

/** The first seeded request with `status`. */
function firstWith(status: ApprovalRequest["status"]): ApprovalRequest {
  const request = REQUESTS.find((candidate) => candidate.status === status);
  if (request === undefined) {
    throw new Error(`no ${status} request`);
  }
  return request;
}

/** The text of the KPI card with `id`. */
function kpiText(id: string): string {
  return document.querySelector(`[data-kpi-id="${id}"]`)?.textContent ?? "";
}

/** The text of the row with `id`. */
function rowText(id: string): string {
  return document.querySelector(`tr[data-row-id="${id}"]`)?.textContent ?? "";
}

/** Picks an option of an open Base UI select. */
function pick(name: string): void {
  const option = screen.getByRole("option", { name });
  act((): void => {
    fireEvent.pointerDown(option, { pointerType: "mouse" });
    fireEvent.click(option);
  });
}

/** A bulk command for `actionId` on `target`. */
function commandFor(actionId: string, target: GridRecordTarget): GridBulkActionCommand {
  return { type: "row.bulk-action", commandId: "command-1", actionId, target };
}

afterEach((): void => {
  cleanup();
});

describe("E8 approval queue", () => {
  installJsdomUiShims();
  const errors = vi.fn();

  beforeEach((): void => {
    errors.mockReset();
    vi.spyOn(console, "error").mockImplementation(errors);
  });

  afterEach((): void => {
    vi.restoreAllMocks();
  });

  it("approves every pending request the filter matches after the count is confirmed, and undoes it", async () => {
    const user = userEvent.setup();
    render(<DataTableExtraE08Example />, { wrapper: UiKitTestProviders });
    expect(kpiText("pending")).toContain(String(WAITING));
    const undo = screen.getByRole("button", { name: "Nothing to undo" });
    expect(undo.hasAttribute("disabled")).toBe(true);

    act(() => fireEvent.click(screen.getByRole("combobox", { name: /Status/u })));
    pick("Pending");
    await user.click(screen.getByRole("checkbox", { name: "Select all rows on this page" }));
    await user.click(screen.getByRole("button", { name: `Select all ${String(PENDING.length)} matching rows` }));
    const bar = screen.getByRole("group", { name: "Bulk actions" });
    expect(bar.textContent).toContain(`All ${String(PENDING.length)} selected`);
    await user.click(within(bar).getByRole("button", { name: "Approve" }));
    const dialog = await screen.findByRole("alertdialog", { name: `Approve ${String(PENDING.length)} rows?` });
    await user.click(within(dialog).getByRole("button", { name: "Approve" }));

    expect(kpiText("pending")).toContain(String(WAITING - PENDING.length));
    expect(screen.queryByRole("group", { name: "Bulk actions" })).toBeNull();
    await user.click(screen.getByRole("button", { name: `Undo approving ${String(PENDING.length)} requests` }));
    expect(kpiText("pending")).toContain(String(WAITING));
    expect(screen.getByRole("button", { name: "Nothing to undo" })).toBeTruthy();

    expect(await accessibilityViolations(document.body)).toEqual([]);
    expect(errors).not.toHaveBeenCalled();
  });

  it("rejects one picked request at once, and opens a request's details", async () => {
    const user = userEvent.setup();
    render(<DataTableExtraE08Example />, { wrapper: UiKitTestProviders });
    const request = firstOnPageWith("pending");
    expect(rowText(request.id)).toContain("Pending");
    const table = screen.getByRole("grid", { name: "Approval requests" });
    await user.click(within(table).getByRole("checkbox", { name: `Select row ${request.id}` }));
    await user.click(within(screen.getByRole("group", { name: "Bulk actions" })).getByRole("button", { name: "Reject" }));
    expect(screen.queryByRole("alertdialog")).toBeNull();
    expect(rowText(request.id)).toContain("Rejected");

    await user.click(within(table).getByRole("button", { name: `Show details for ${request.id}` }));
    const panel = screen.getByRole("region", { name: `Details for ${request.id}` });
    expect(panel.textContent).toContain(request.approver);
    expect(panel.textContent).toContain(approvalTypeLabel(request.type));
    expect(errors).not.toHaveBeenCalled();
  });
});

describe("E8's handlers", () => {
  const initial: ApprovalQueueState = { requests: REQUESTS, last: null };
  const decided = firstWith("approved");
  const pending = firstWith("pending");
  const escalated = firstWith("escalated");

  it("decides only the requests still waiting, and undoes exactly those", () => {
    const outcome = decideRequests(REQUESTS, [decided.id, pending.id, escalated.id], "rejected");
    expect(outcome.record.changed).toHaveLength(2);
    expect(outcome.record.changed).toContainEqual({ id: pending.id, status: "pending" });
    expect(outcome.record.changed).toContainEqual({ id: escalated.id, status: "escalated" });
    const after = executeApprovalCommand(initial, commandFor("reject", { kind: "rows", rowIds: [pending.id, escalated.id] }));
    expect(after.result).toEqual({ kind: "applied", commandId: "command-1" });
    expect(after.state.requests.find((r) => r.id === pending.id)?.status).toBe("rejected");
    expect(undoLabel(after.state.last)).toBe("Undo rejecting 2 requests");
    expect(undoLastDecision(after.state).requests).toEqual(REQUESTS);
    expect(undoLastDecision(initial)).toBe(initial);
  });

  it("refuses an unknown action, a target with no waiting request, and a count that no longer matches", () => {
    expect(executeApprovalCommand(initial, commandFor("archive", { kind: "rows", rowIds: [pending.id] })).result.kind).toBe(
      "rejected",
    );
    const none = executeApprovalCommand(initial, commandFor("approve", { kind: "rows", rowIds: [decided.id, "APR-none"] }));
    expect(none.result).toMatchObject({ kind: "rejected", reason: "None of these requests is waiting for a decision." });
    expect(none.state).toBe(initial);
    const stale = executeApprovalCommand(
      initial,
      commandFor("approve", {
        kind: "all-matching",
        queryKey: "q",
        filter: null,
        search: "",
        excludedRowIds: [],
        count: 1,
      }),
    );
    expect(stale.result).toMatchObject({ kind: "rejected" });
  });

  it("finds every matching row from the target's filter and search, less the unticked ones", () => {
    const filter: GridAllMatchingTarget["filter"] = {
      kind: "group",
      combinator: "and",
      children: [{ kind: "condition", field: "status", operator: "in", values: ["pending"] }],
    };
    const all = resolveBulkTarget(
      REQUESTS,
      { kind: "all-matching", queryKey: "q", filter, search: "", excludedRowIds: [pending.id], count: null },
      APPROVAL_CATALOG,
      (request) => request.id,
    );
    expect(all).toEqual({ ok: true, ids: PENDING.map((request) => request.id).filter((id) => id !== pending.id) });

    // The type and priority selects and the search reach the same fields the table shows.
    const narrowed = resolveBulkTarget(
      REQUESTS,
      {
        kind: "all-matching",
        queryKey: "q",
        filter: {
          kind: "group",
          combinator: "and",
          children: [
            { kind: "condition", field: "type", operator: "in", values: [pending.type] },
            { kind: "condition", field: "priority", operator: "in", values: [pending.priority] },
          ],
        },
        search: pending.id,
        excludedRowIds: [],
        count: 1,
      },
      APPROVAL_CATALOG,
      (request) => request.id,
    );
    expect(narrowed).toEqual({ ok: true, ids: [pending.id] });
    const refused = resolveBulkTarget(
      REQUESTS,
      {
        kind: "all-matching",
        queryKey: "q",
        filter: {
          kind: "group",
          combinator: "and",
          children: [{ kind: "condition", field: "amountX", operator: "eq", value: 1 }],
        },
        search: "",
        excludedRowIds: [],
        count: null,
      },
      APPROVAL_CATALOG,
      (request) => request.id,
    );
    expect(refused.ok).toBe(false);
  });

  it("names decisions, types and priorities", () => {
    expect(decisionOf("approve")).toBe("approved");
    expect(decisionOf("reject")).toBe("rejected");
    expect(decisionOf("other")).toBeNull();
    expect(undoLabel({ decision: "approved", changed: [{ id: pending.id, status: "pending" }] })).toBe(
      "Undo approving 1 request",
    );
    expect(approvalTypeLabel("leave")).toBe("Leave");
    expect(waitingText(1)).toBe("1 day");
    expect(waitingText(4)).toBe("4 days");
    expect(approvalPanel(undefined)).toBeNull();
    expect(priorityVariant("Urgent")).toBe("red");
    expect(priorityVariant("Normal")).toBe("secondary");
    expect(priorityVariant("Low")).toBe("outline");
  });

  it("keeps a store's listeners until they unsubscribe, and indexes rows once per array", () => {
    const store = createScenarioStore(1);
    const listener = vi.fn();
    const unsubscribe = store.subscribe(listener);
    store.set(2);
    unsubscribe();
    store.set(3);
    expect(listener).toHaveBeenCalledTimes(1);
    expect(store.get()).toBe(3);
    const lookup = rowLookup((request: ApprovalRequest) => request.id);
    expect(lookup(REQUESTS, pending.id)).toBe(pending);
    expect(lookup(REQUESTS, "APR-none")).toBeUndefined();
  });
});
