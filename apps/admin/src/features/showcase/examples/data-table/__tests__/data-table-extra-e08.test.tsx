// @vitest-environment jsdom
// Extra scenario E8, Approval queue, over the API's stored requests: every pending request the filter matches approved
// after its count is confirmed (one change of those requests, sent to the API), the decision undone, one request
// rejected, a request's details opened, and an axe scan with no console error; then the queue's parts on their own.
import { type ApprovalRequest, ApprovalRequestSchema } from "@repo/contracts/showcase";
import { gridRejected, type GridBulkActionCommand, type GridCommandResult, type GridRecordTarget } from "@repo/ui-kit-logic";
import type { GridQueryPort } from "@repo/ui/components/data-table";
import { act, cleanup, fireEvent, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vite-plus/test";

import {
  approvalPanel,
  approvalPort,
  APPROVALS_DATASET,
  approvalTypeLabel,
  DataTableExtraE08Example,
  decisionOf,
  decisionRecordOf,
  decisionWrites,
  priorityVariant,
  undoLabel,
  undoWrites,
  waitingText,
} from "@/features/showcase/examples/data-table/data-table-extra-e08";
import type { RowChangesCommand } from "@/features/showcase/examples/data-table/data-table-extra-shared";

import { servedDataset, storedRows, type ServedDataset } from "./data-table-extra-fixtures";
import { pageOf } from "./data-table-free-fixtures";
import { expectAccessible, type RenderedFree, renderServed, watchFreeExamples } from "./data-table-free-harness";

const REQUESTS: readonly ApprovalRequest[] = storedRows(APPROVALS_DATASET, ApprovalRequestSchema);
const PENDING: readonly ApprovalRequest[] = REQUESTS.filter((request) => request.status === "pending");
const TABLE = "Approval requests";

/** The first request with `status` on the first page of ten. */
function firstOnPageWith(status: ApprovalRequest["status"]): ApprovalRequest {
  const request = REQUESTS.slice(0, 10).find((candidate) => candidate.status === status);
  if (request === undefined) {
    throw new Error(`no ${status} request on the first page`);
  }
  return request;
}

/** The first stored request with `status`. */
function firstWith(status: ApprovalRequest["status"]): ApprovalRequest {
  const request = REQUESTS.find((candidate) => candidate.status === status);
  if (request === undefined) {
    throw new Error(`no ${status} request`);
  }
  return request;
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

/** Renders E8 over the stored requests, changes kept. */
async function renderE8(): Promise<RenderedFree & { readonly api: ServedDataset }> {
  const api = servedDataset(APPROVALS_DATASET);
  const rendered = await renderServed(DataTableExtraE08Example, TABLE, api.answer, api.answers);
  return { ...rendered, api };
}

/** The statuses the API holds now for `ids`. */
function statusesOf(api: ServedDataset, ids: readonly string[]): readonly string[] {
  return ids.map((id): string => String(api.rows().find((row) => row["id"] === id)?.["status"]));
}

afterEach((): void => {
  cleanup();
});

describe("E8 approval queue", () => {
  watchFreeExamples();

  it("approves every pending request the filter matches after the count is confirmed, and undoes it", async () => {
    const user = userEvent.setup();
    const { api } = await renderE8();
    expect(document.querySelector('[data-kpi-id="pending"]')).not.toBeNull();
    expect(screen.getByRole("button", { name: "Nothing to undo" }).hasAttribute("disabled")).toBe(true);

    act(() => fireEvent.click(screen.getByRole("combobox", { name: /Status/u })));
    pick("Pending");
    await user.click(screen.getByRole("checkbox", { name: "Select all rows on this page" }));
    await user.click(await screen.findByRole("button", { name: `Select all ${String(PENDING.length)} matching rows` }));
    const bar = screen.getByRole("group", { name: "Bulk actions" });
    expect(bar.textContent).toContain(`All ${String(PENDING.length)} selected`);
    await user.click(within(bar).getByRole("button", { name: "Approve" }));
    const dialog = await screen.findByRole("alertdialog", { name: `Approve ${String(PENDING.length)} rows?` });
    await user.click(within(dialog).getByRole("button", { name: "Approve" }));

    const ids = PENDING.map((request) => request.id);
    const undo = await screen.findByRole("button", { name: `Undo approving ${String(PENDING.length)} requests` });
    expect(api.matching).toHaveLength(1);
    expect(statusesOf(api, ids).every((status) => status === "approved")).toBe(true);
    await user.click(undo);
    await screen.findByRole("button", { name: "Nothing to undo" });
    expect(statusesOf(api, ids).every((status) => status === "pending")).toBe(true);
    await expectAccessible();
  });

  it("keeps Undo when the API will not put the requests back", async () => {
    const user = userEvent.setup();
    const api = servedDataset(APPROVALS_DATASET);
    const request = firstOnPageWith("pending");
    const { changeMatching } = api.answers;
    let writes = 0;
    await renderServed(DataTableExtraE08Example, TABLE, api.answer, {
      ...api.answers,
      changeMatching: (asked) => {
        writes += 1;
        return writes === 1 && changeMatching !== undefined ? changeMatching(asked) : "VALIDATION_FAILED";
      },
    });
    await user.click(
      within(screen.getByRole("grid", { name: TABLE })).getByRole("checkbox", { name: `Select row ${request.id}` }),
    );
    await user.click(within(screen.getByRole("group", { name: "Bulk actions" })).getByRole("button", { name: "Approve" }));
    const undo = await screen.findByRole("button", { name: "Undo approving 1 request" });
    await user.click(undo);
    await waitFor((): void => {
      expect(writes).toBe(2);
    });
    expect(screen.getByRole("button", { name: "Undo approving 1 request" })).toBeTruthy();
  });

  it("rejects one picked request at once, and opens a request's details", async () => {
    const user = userEvent.setup();
    await renderE8();
    const request = firstOnPageWith("pending");
    expect(rowText(request.id)).toContain("Pending");
    const table = screen.getByRole("grid", { name: TABLE });
    await user.click(within(table).getByRole("checkbox", { name: `Select row ${request.id}` }));
    await user.click(within(screen.getByRole("group", { name: "Bulk actions" })).getByRole("button", { name: "Reject" }));
    expect(screen.queryByRole("alertdialog")).toBeNull();
    await waitFor((): void => {
      expect(rowText(request.id)).toContain("Rejected");
    });

    await user.click(within(table).getByRole("button", { name: `Show details for ${request.id}` }));
    const panel = screen.getByRole("region", { name: `Details for ${request.id}` });
    expect(panel.textContent).toContain(request.approver);
    expect(panel.textContent).toContain(approvalTypeLabel(request.type));
  });
});

describe("E8's parts", () => {
  const decided = firstWith("approved");
  const pending = firstWith("pending");
  const escalated = firstWith("escalated");

  /** A port over the stored requests whose changes answer `result`. */
  function portFor(result: GridCommandResult, source?: GridQueryPort<ApprovalRequest>) {
    const sent: RowChangesCommand[] = [];
    const recorded = vi.fn();
    const requests: GridQueryPort<ApprovalRequest> = source ?? {
      capabilities: { sorting: true, filtering: true, search: true, grouping: false, totals: true },
      load: (query) => {
        const page = pageOf(
          REQUESTS.map((request) => ({ ...request })),
          query,
        );
        return Promise.resolve({ ok: true, value: { ...page, rows: page.rows.map((row) => ApprovalRequestSchema.parse(row)) } });
      },
    };
    const port = approvalPort({
      source: requests,
      changes: {
        execute: (command) => {
          sent.push(command);
          return Promise.resolve(result);
        },
      },
      decided: recorded,
    });
    return { port, sent, recorded };
  }

  it("records only the requests still waiting, and writes the decision and its undoing as changes of them", () => {
    const record = decisionRecordOf([decided, pending, escalated], "rejected");
    expect(record.changed).toEqual([
      { id: pending.id, status: "pending" },
      { id: escalated.id, status: "escalated" },
    ]);
    expect(decisionWrites(record)).toEqual([
      {
        kind: "changeMatching",
        datasetId: APPROVALS_DATASET,
        match: {
          filter: {
            kind: "group",
            combinator: "and",
            children: [
              { kind: "condition", field: "id", operator: "in", values: [pending.id, escalated.id] },
              { kind: "condition", field: "status", operator: "in", values: ["pending", "escalated"] },
            ],
          },
          search: "",
        },
        changes: { status: "rejected" },
      },
    ]);
    expect(undoWrites(record).map((write) => write.kind === "changeMatching" && write.changes)).toEqual([
      { status: "pending" },
      { status: "escalated" },
    ]);
    expect(undoWrites({ decision: "approved", changed: [{ id: pending.id, status: "pending" }] })).toHaveLength(1);
  });

  it("sends a decision the API makes and tells of it, and refuses an unknown action, a target it cannot read, or no waiting request", async () => {
    const applied = portFor({ kind: "applied", commandId: "command-1" });
    expect(await applied.port.execute(commandFor("reject", { kind: "rows", rowIds: [pending.id, escalated.id] }), {})).toEqual({
      kind: "applied",
      commandId: "command-1",
    });
    expect(applied.recorded).toHaveBeenCalledWith(decisionRecordOf([pending, escalated], "rejected"));
    const refused = portFor(gridRejected("command-1", "no"));
    expect((await refused.port.execute(commandFor("approve", { kind: "rows", rowIds: [pending.id] }), {})).kind).toBe("rejected");
    expect(refused.recorded).not.toHaveBeenCalled();

    expect((await applied.port.execute(commandFor("archive", { kind: "rows", rowIds: [pending.id] }), {})).kind).toBe("rejected");
    const none = await applied.port.execute(commandFor("approve", { kind: "rows", rowIds: [decided.id] }), {});
    expect(none).toMatchObject({ kind: "rejected", reason: "None of these requests is waiting for a decision." });
    const unread = portFor(
      { kind: "applied", commandId: "command-1" },
      {
        capabilities: { sorting: true, filtering: true, search: true, grouping: false, totals: true },
        load: () => Promise.resolve({ ok: false, error: { code: "unavailable", message: "down" } }),
      },
    );
    expect(await unread.port.execute(commandFor("approve", { kind: "rows", rowIds: [pending.id] }), {})).toMatchObject({
      kind: "rejected",
      reason: "down",
    });
    expect(applied.sent).toHaveLength(1);
  });

  it("names decisions, types and priorities, and draws no panel for a row that is not a request", () => {
    expect(decisionOf("approve")).toBe("approved");
    expect(decisionOf("reject")).toBe("rejected");
    expect(decisionOf("other")).toBeNull();
    expect(undoLabel(null)).toBe("Nothing to undo");
    expect(undoLabel({ decision: "approved", changed: [{ id: pending.id, status: "pending" }] })).toBe(
      "Undo approving 1 request",
    );
    expect(undoLabel({ decision: "rejected", changed: [] })).toBe("Undo rejecting 0 requests");
    expect(approvalTypeLabel("leave")).toBe("Leave");
    expect(waitingText(1)).toBe("1 day");
    expect(waitingText(4)).toBe("4 days");
    expect(approvalPanel({ id: "not a request" })).toBeNull();
    expect(priorityVariant("Urgent")).toBe("red");
    expect(priorityVariant("Normal")).toBe("secondary");
    expect(priorityVariant("Low")).toBe("outline");
  });
});
