import { fireEvent, screen } from "@testing-library/react-native";

import { fakeDeviceBoundaries, renderShowcaseExample, settle } from "../../../../../../test/showcase-example";
import { CUSTOMER_COLUMNS, DataTableExtraE01Example, moveCustomerTier } from "../data-table-extra-e01";
import { APPROVAL_COLUMNS, DataTableExtraE08Example, decideApprovals, isOpenRequest, waitingText } from "../data-table-extra-e08";
import {
  byDeadline,
  CONTROL_COLUMNS,
  controlLook,
  DataTableExtraE10Example,
  evidenceText,
  markControlReviewed,
} from "../data-table-extra-e10";
import {
  addDays,
  controlStatusOf,
  EXTRA_AS_OF_MS,
  extraApprovals,
  extraControls,
  extraCustomers,
  extraDateText,
  extraInstantText,
  extraMoneyText,
  extraRandom,
  integerBetween,
} from "../data-table-extra-sample";

/** The seeds the examples use, so the tests read the rows the examples draw. */
const CUSTOMERS = extraCustomers(0x0e_01, 24);
const APPROVALS = extraApprovals(0x0e_08, 18);

/** The first item of a list a test needs to exist. */
function firstOf<T>(list: readonly T[]): T {
  const [item] = list;
  if (item === undefined) {
    throw new Error("The list is empty");
  }
  return item;
}

beforeEach((): void => {
  jest.useFakeTimers();
  fakeDeviceBoundaries();
});

afterEach((): void => {
  jest.useRealTimers();
});

describe("the mobile business scenarios' sample", () => {
  it("makes the same rows from the same seed, and other rows from another", () => {
    expect(extraCustomers(0x0e_01, 24)).toEqual(CUSTOMERS);
    expect(extraCustomers(7, 3)).not.toEqual(CUSTOMERS.slice(0, 3));
  });

  it("draws whole numbers inside their bounds", () => {
    const random = extraRandom(42);
    const draws = Array.from({ length: 200 }, (): number => integerBetween(random, 3, 5));
    expect(new Set(draws)).toEqual(new Set([3, 4, 5]));
  });

  it("asks no money for leave and access, and computes each request's age from its submission", () => {
    const requests = extraApprovals(3, 60);
    for (const request of requests) {
      expect(request.amount === null).toBe(request.type === "leave" || request.type === "access");
      expect(request.ageDays).toBe(Math.floor((EXTRA_AS_OF_MS - request.submittedAt) / 86_400_000));
    }
  });

  it("marks a control overdue only when its deadline has passed and its evidence is incomplete", () => {
    for (const control of extraControls(5, 60)) {
      expect(control.status).toBe(controlStatusOf(control.evidenceCount, control.evidenceRequired));
      expect(control.overdue).toBe(control.deadline < "2027-01-01" && control.status !== "complete");
    }
    expect(controlStatusOf(0, 3)).toBe("not-started");
    expect(controlStatusOf(2, 3)).toBe("in-progress");
    expect(controlStatusOf(3, 3)).toBe("complete");
  });

  it("writes money, calendar days and instants in en-MY", () => {
    expect(extraMoneyText(123_450)).toBe("RM 1,234.50");
    expect(extraMoneyText(null)).toBe("—");
    expect(addDays("2026-12-31", 1)).toBe("2027-01-01");
    expect(extraDateText("2027-01-01")).toBe("1 Jan 2027");
    // 1 January 2027 00:00 in Kuala Lumpur is still 31 December 2026 in New York.
    expect(extraInstantText(EXTRA_AS_OF_MS, "Asia/Kuala_Lumpur")).toBe("1 Jan 2027");
    expect(extraInstantText(EXTRA_AS_OF_MS, "America/New_York")).toBe("31 Dec 2026");
  });
});

describe("the columns the search, the filters and the sort read", () => {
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
    const control = firstOf(extraControls(0x0e_10, 1));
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
  it("moves one customer to a tier and keeps every other customer", () => {
    const customer = firstOf(CUSTOMERS.filter((row) => row.tier !== "Gold"));
    const moved = moveCustomerTier(CUSTOMERS, { kind: "customer.move-tier", customerId: customer.id, tier: "Gold" });
    expect(moved.find((row) => row.id === customer.id)?.tier).toBe("Gold");
    expect(moved.filter((row) => row.id !== customer.id)).toEqual(CUSTOMERS.filter((row) => row.id !== customer.id));
  });

  it("decides only the open requests it names", () => {
    const open = firstOf(APPROVALS.filter(isOpenRequest));
    const decided = firstOf(APPROVALS.filter((row) => !isOpenRequest(row)));
    const after = decideApprovals(APPROVALS, {
      kind: "approval.decide",
      requestIds: [open.id, decided.id],
      decision: "rejected",
    });
    expect(after.find((row) => row.id === open.id)?.status).toBe("rejected");
    expect(after.find((row) => row.id === decided.id)).toBe(decided);
  });

  it("says how long a request has waited", () => {
    expect(waitingText(0)).toBe("Today");
    expect(waitingText(1)).toBe("1 day");
    expect(waitingText(9)).toBe("9 days");
  });

  it("records a review, orders by deadline and counts the evidence", () => {
    const controls = extraControls(0x0e_10, 16);
    const control = firstOf(controls);
    const reviewed = markControlReviewed(controls, { kind: "control.mark-reviewed", controlId: control.id, reviewedAt: 5 });
    expect(reviewed.find((row) => row.id === control.id)?.lastReviewedAt).toBe(5);
    const deadlines = byDeadline(controls).map((row) => row.deadline);
    expect(deadlines.every((deadline, index) => index === 0 || (deadlines.at(index - 1) ?? "") <= deadline)).toBe(true);
    expect(controlLook({ ...control, overdue: true }).label).toBe("Overdue");
    expect(controlLook({ ...control, overdue: false, status: "complete" }).label).toBe("Complete");
    expect(controlLook({ ...control, overdue: false, status: "in-progress" }).label).toBe("In progress");
    expect(controlLook({ ...control, overdue: false, status: "not-started" }).label).toBe("Not started");
    expect(evidenceText({ ...control, evidenceCount: 3, evidenceRequired: 5 })).toBe("3 of 5");
  });
});

describe("the mobile business scenarios, used", () => {
  it("moves a customer to Gold from its card", async () => {
    await renderShowcaseExample(<DataTableExtraE01Example />);
    const customer = firstOf(CUSTOMERS);
    expect(screen.getByText(customer.name)).toBeOnTheScreen();
    const [moveToGold] = screen.getAllByRole("button", { name: "Move to Gold" });
    if (moveToGold === undefined) {
      throw new Error("No card has the action");
    }
    await fireEvent.press(moveToGold);
    await settle();
    expect(screen.getAllByLabelText(`Segment: ${customer.segment}, Gold`).length).toBeGreaterThan(0);
  });

  it("approves a request from its card, and rejects the selected ones", async () => {
    await renderShowcaseExample(<DataTableExtraE08Example />);
    const shown = APPROVALS.slice(0, 5);
    const openCount = shown.filter(isOpenRequest).length;
    expect(screen.getAllByRole("button", { name: "Approve" })).toHaveLength(openCount);

    const [approve] = screen.getAllByRole("button", { name: "Approve" });
    if (approve === undefined) {
      throw new Error("No open request on the first page");
    }
    await fireEvent.press(approve);
    await settle();
    expect(screen.queryAllByRole("button", { name: "Approve" })).toHaveLength(openCount - 1);

    // The rest of the page: the first still open one rejected, then every one on the page approved.
    const stillOpen = shown.filter(isOpenRequest).slice(1);
    const [rejected, ...approved] = stillOpen;
    if (rejected === undefined) {
      throw new Error("Only one open request on the first page");
    }
    await fireEvent.press(screen.getByRole("checkbox", { name: `Select ${rejected.title} ${rejected.id}` }));
    await fireEvent.press(screen.getByRole("button", { name: "Reject selected" }));
    await settle();
    expect(screen.queryAllByRole("button", { name: "Reject" })).toHaveLength(approved.length);
    const [reject] = screen.getAllByRole("button", { name: "Reject" });
    if (reject !== undefined) {
      await fireEvent.press(reject);
      await settle();
    }

    for (const request of shown) {
      await fireEvent.press(screen.getByRole("checkbox", { name: `Select ${request.title} ${request.id}` }));
    }
    await fireEvent.press(screen.getByRole("button", { name: "Approve selected" }));
    await settle();
    expect(screen.queryAllByRole("button", { name: "Approve" })).toHaveLength(0);
  });

  it("shows the nearest deadline first and records a review from the card", async () => {
    await renderShowcaseExample(<DataTableExtraE10Example />);
    const first = firstOf(byDeadline(extraControls(0x0e_10, 16)));
    expect(screen.getAllByLabelText(`Deadline: ${extraDateText(first.deadline)}`).length).toBeGreaterThan(0);
    const [markReviewed] = screen.getAllByRole("button", { name: "Mark reviewed" });
    if (markReviewed === undefined) {
      throw new Error("No card has the action");
    }
    await fireEvent.press(markReviewed);
    await settle();
    const zone = Intl.DateTimeFormat().resolvedOptions().timeZone;
    expect(screen.getAllByLabelText(`Last reviewed: ${extraInstantText(EXTRA_AS_OF_MS, zone)}`).length).toBeGreaterThan(0);
  });
});
