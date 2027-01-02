import { MobileApprovalRowSchema, MobileControlRowSchema, MobileCustomerRowSchema } from "@repo/contracts/showcase/mobile";
import { fireEvent, screen } from "@testing-library/react-native";

import { type ShowcaseApiRecord, storedRows } from "../../../../../../test/fake-showcase-api";
import { fakeDeviceBoundaries, renderShowcaseExample, settle } from "../../../../../../test/showcase-example";
import { CUSTOMER_COLUMNS, DataTableExtraE01Example, tierChange } from "../data-table-extra-e01";
import {
  APPROVAL_COLUMNS,
  DataTableExtraE08Example,
  decidedRequestIds,
  isOpenRequest,
  waitingText,
} from "../data-table-extra-e08";
import { CONTROL_COLUMNS, controlLook, DataTableExtraE10Example, evidenceText, reviewChange } from "../data-table-extra-e10";
import {
  type ExtraApproval,
  EXTRA_AS_OF_MS,
  type ExtraControl,
  type ExtraCustomer,
  extraDateText,
  extraInstantText,
  extraMoneyText,
} from "../data-table-extra-sample";

/** The rows the API holds for each example, read through the example's own schema. */
const CUSTOMERS: readonly ExtraCustomer[] = (storedRows("mobile-customers") ?? []).map((row) =>
  MobileCustomerRowSchema.parse(row),
);
const APPROVALS: readonly ExtraApproval[] = (storedRows("mobile-approvals") ?? []).map((row) =>
  MobileApprovalRowSchema.parse(row),
);
const CONTROLS: readonly ExtraControl[] = (storedRows("mobile-controls") ?? []).map((row) => MobileControlRowSchema.parse(row));

/** The first item of a list a test needs to exist. */
function firstOf<T>(list: readonly T[]): T {
  const [item] = list;
  if (item === undefined) {
    throw new Error("The list is empty");
  }
  return item;
}

/** A fake API's record, caught when the example mounts. */
function recorder(): { readonly take: (record: ShowcaseApiRecord) => void; readonly record: () => ShowcaseApiRecord } {
  const held: ShowcaseApiRecord[] = [];
  return {
    take: (record: ShowcaseApiRecord): void => {
      held.push(record);
    },
    record: (): ShowcaseApiRecord => firstOf(held),
  };
}

beforeEach((): void => {
  jest.useFakeTimers();
  fakeDeviceBoundaries();
});

afterEach((): void => {
  jest.useRealTimers();
});

describe("the mobile business scenarios' sample", () => {
  it("holds the phone's own rows in the API, each read by its schema", () => {
    expect([CUSTOMERS.length, APPROVALS.length, CONTROLS.length]).toEqual([24, 18, 16]);
  });

  it("writes money, calendar days and instants in en-MY", () => {
    expect(extraMoneyText(123_450)).toBe("RM 1,234.50");
    expect(extraMoneyText(null)).toBe("—");
    expect(extraDateText("2027-01-01")).toBe("1 Jan 2027");
    // 1 January 2027 00:00 in Kuala Lumpur is still 31 December 2026 in New York.
    expect(extraInstantText(EXTRA_AS_OF_MS, "Asia/Kuala_Lumpur")).toBe("1 Jan 2027");
    expect(extraInstantText(EXTRA_AS_OF_MS, "America/New_York")).toBe("31 Dec 2026");
  });
});

describe("the columns the table shows and the server sorts", () => {
  it("reads each column's value from a row", () => {
    const customer = firstOf(CUSTOMERS);
    expect(CUSTOMER_COLUMNS.map((column) => column.value(customer))).toEqual([
      customer.name,
      customer.company,
      customer.segment,
      customer.tier,
      customer.status,
      customer.lifetimeValue,
      customer.lastOrderAt,
    ]);
    const request = firstOf(APPROVALS);
    expect(APPROVAL_COLUMNS.map((column) => column.value(request))).toEqual([
      `${request.title} ${request.id}`,
      request.requester,
      request.status,
      request.priority,
      request.amount,
      request.dueOn,
    ]);
    const control = firstOf(CONTROLS);
    expect(CONTROL_COLUMNS.map((column) => column.value(control))).toEqual([
      control.control,
      control.framework,
      controlLook(control).label,
      control.deadline,
      control.evidenceProgress,
      control.owner,
    ]);
  });
});

describe("the commands' handlers", () => {
  it("changes a customer's tier", () => {
    expect(tierChange({ kind: "customer.move-tier", customerId: "CUS-0001", tier: "Gold" })).toEqual({ tier: "Gold" });
  });

  it("decides only the open requests it names", () => {
    const open = firstOf(APPROVALS.filter(isOpenRequest));
    const decided = firstOf(APPROVALS.filter((row) => !isOpenRequest(row)));
    const unnamed = firstOf(APPROVALS.filter((row) => isOpenRequest(row) && row.id !== open.id));
    expect(
      decidedRequestIds([open, decided, unnamed], {
        kind: "approval.decide",
        requestIds: [open.id, decided.id],
        decision: "rejected",
      }),
    ).toEqual([open.id]);
  });

  it("says how long a request has waited", () => {
    expect(waitingText(0)).toBe("Today");
    expect(waitingText(1)).toBe("1 day");
    expect(waitingText(9)).toBe("9 days");
  });

  it("records a review, and reads each control's state and evidence", () => {
    const control = firstOf(CONTROLS);
    expect(reviewChange({ kind: "control.mark-reviewed", controlId: control.id, reviewedAt: 5 })).toEqual({ lastReviewedAt: 5 });
    expect(controlLook({ ...control, overdue: true }).label).toBe("Overdue");
    expect(controlLook({ ...control, overdue: false, status: "complete" }).label).toBe("Complete");
    expect(controlLook({ ...control, overdue: false, status: "in-progress" }).label).toBe("In progress");
    expect(controlLook({ ...control, overdue: false, status: "not-started" }).label).toBe("Not started");
    expect(evidenceText({ ...control, evidenceCount: 3, evidenceRequired: 5 })).toBe("3 of 5");
  });
});

describe("the mobile business scenarios, used", () => {
  it("moves a customer to Gold from its card, on the server", async () => {
    const api = recorder();
    await renderShowcaseExample(<DataTableExtraE01Example />, "example", { record: api.take });
    await settle();
    const customer = firstOf(CUSTOMERS);
    expect(screen.getByText(customer.name)).toBeOnTheScreen();
    await fireEvent.press(firstOf(screen.getAllByRole("button", { name: "Move to Gold" })));
    await settle();
    expect(api.record().changes).toEqual([
      { path: `mobile-customers/${customer.id}`, body: expect.objectContaining({ changes: { tier: "Gold" } }) },
    ]);
    expect(screen.getAllByLabelText(`Segment: ${customer.segment}, Gold`).length).toBeGreaterThan(0);
  });

  it("approves a request from its card, and rejects the selected ones", async () => {
    const api = recorder();
    await renderShowcaseExample(<DataTableExtraE08Example />, "example", { record: api.take });
    await settle();
    const shown = APPROVALS.slice(0, 5);
    const open = shown.filter(isOpenRequest);
    expect(screen.getAllByRole("button", { name: "Approve" })).toHaveLength(open.length);

    await fireEvent.press(firstOf(screen.getAllByRole("button", { name: "Approve" })));
    await settle();
    expect(screen.queryAllByRole("button", { name: "Approve" })).toHaveLength(open.length - 1);

    const rejected = firstOf(open.slice(1));
    await fireEvent.press(screen.getByRole("checkbox", { name: `Select ${rejected.title} ${rejected.id}` }));
    await fireEvent.press(screen.getByRole("button", { name: "Reject selected" }));
    await settle();
    expect(api.record().changes.map((change) => change.path)).toEqual([
      `mobile-approvals/${firstOf(open).id}`,
      `mobile-approvals/${rejected.id}`,
    ]);

    // A decided request is not decided again: selecting only decided ones changes nothing.
    const decided = firstOf(shown.filter((row) => !isOpenRequest(row)));
    await fireEvent.press(screen.getByRole("checkbox", { name: `Select ${decided.title} ${decided.id}` }));
    await fireEvent.press(screen.getByRole("button", { name: "Approve selected" }));
    await settle();
    expect(api.record().changes).toHaveLength(2);
    expect(screen.getByText("Only pending and escalated requests can be decided.")).toBeOnTheScreen();
  });

  it("asks for the nearest deadline first, narrows to the overdue ones, and records a review", async () => {
    const api = recorder();
    await renderShowcaseExample(<DataTableExtraE10Example />, "example", { record: api.take });
    await settle();
    expect(api.record().asked.at(0)?.query.sorting).toEqual([{ field: "deadline", direction: "asc", nulls: "last" }]);

    await fireEvent.press(screen.getByRole("switch", { name: "Overdue only" }));
    await settle();
    expect(api.record().asked.at(-1)?.query.filter).toEqual({
      kind: "group",
      combinator: "and",
      children: [{ kind: "condition", field: "overdue", operator: "eq", value: true }],
    });
    await fireEvent.press(screen.getByRole("switch", { name: "Overdue only" }));
    await settle();

    await fireEvent.press(firstOf(screen.getAllByRole("button", { name: "Mark reviewed" })));
    await settle();
    const zone = Intl.DateTimeFormat().resolvedOptions().timeZone;
    expect(screen.getAllByLabelText(`Last reviewed: ${extraInstantText(EXTRA_AS_OF_MS, zone)}`).length).toBeGreaterThan(0);
  });
});

describe("the mobile business scenarios, when the server refuses the change", () => {
  it("says the customer keeps its tier", async () => {
    await renderShowcaseExample(<DataTableExtraE01Example />, "example", { refuseChanges: true });
    await settle();
    const customer = firstOf(CUSTOMERS);
    await fireEvent.press(firstOf(screen.getAllByRole("button", { name: "Move to Gold" })));
    await settle();
    expect(screen.getByText(`${customer.name} stays ${customer.tier}`)).toBeOnTheScreen();
  });

  it("says the decision was not saved", async () => {
    await renderShowcaseExample(<DataTableExtraE08Example />, "example", { refuseChanges: true });
    await settle();
    await fireEvent.press(firstOf(screen.getAllByRole("button", { name: "Approve" })));
    await settle();
    expect(screen.getByText("The decision was not saved")).toBeOnTheScreen();
  });

  it("says the review was not recorded", async () => {
    await renderShowcaseExample(<DataTableExtraE10Example />, "example", { refuseChanges: true });
    await settle();
    await fireEvent.press(firstOf(screen.getAllByRole("button", { name: "Mark reviewed" })));
    await settle();
    expect(screen.getByText("The review was not recorded")).toBeOnTheScreen();
  });
});
