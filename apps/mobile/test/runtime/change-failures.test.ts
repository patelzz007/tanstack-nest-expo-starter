import type { ChangeFailure } from "@repo/query";
import { RequestError } from "@repo/query";

import { TOAST_DURATION_MS } from "../../src/providers/toast/toast-host";
import { createFailureReport, MAX_REASONS } from "../../src/runtime/change-failures";

/** A refused change. */
function refused(action: string, message: string): ChangeFailure {
  const error = new RequestError("rejected", 409, { code: "CONFLICT", message, fieldErrors: {}, requestId: "1" });
  return { error, mutationKey: ["todos", action] };
}

/** Reports failures and returns the messages that were shown, each with its title. */
function setUp(): { report: (failure: ChangeFailure) => void; shown: [title: string | undefined, message: string][] } {
  const shown: [title: string | undefined, message: string][] = [];
  const report = createFailureReport((message, { title }) => void shown.push([title, message]));
  return { report, shown };
}

beforeEach(() => void jest.useFakeTimers());
afterEach(() => void jest.useRealTimers());

describe("createFailureReport", () => {
  it("shows a single failure by itself, and a later one too", () => {
    const { report, shown } = setUp();
    report(refused("update", "Locked"));
    jest.advanceTimersByTime(TOAST_DURATION_MS.error);
    report(refused("remove", "Gone"));

    expect(shown).toEqual([
      ["The todo was not changed", "Locked"],
      ["The todo was not deleted", "Gone"],
    ]);
  });

  it("names a change without a key only as a change", () => {
    const { report, shown } = setUp();
    report({ ...refused("update", "Locked"), mutationKey: undefined });

    expect(shown).toEqual([["A change was not saved", "Locked"]]);
  });

  it("adds a failure to the message that is still on screen, and says each reason once", () => {
    const { report, shown } = setUp();
    for (const failure of [refused("update", "Locked"), refused("update", "Locked"), refused("remove", "Gone")]) {
      report(failure);
      jest.advanceTimersByTime(TOAST_DURATION_MS.error - 1);
    }

    expect(shown.slice(1)).toEqual([
      ["2 changes were not saved", "The todo was not changed: Locked"],
      ["3 changes were not saved", "The todo was not changed: Locked\nThe todo was not deleted: Gone"],
    ]);
  });

  it("names only the first reasons when there are many", () => {
    const { report, shown } = setUp();
    for (let index = 0; index <= MAX_REASONS; index += 1) report(refused("update", `Reason ${index}`));

    const named = Array.from({ length: MAX_REASONS }, (_, index) => `The todo was not changed: Reason ${index}`);
    expect(shown.at(-1)).toEqual([`${MAX_REASONS + 1} changes were not saved`, [...named, "…"].join("\n")]);
  });
});
