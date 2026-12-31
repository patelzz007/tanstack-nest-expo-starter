import { parseOptionalDate, useCalendarBounds } from "@repo/ui/lib/form/calendar-bounds";
import { renderHook } from "@testing-library/react";

describe("parseOptionalDate", () => {
  it("reads a date input value, and nothing from a missing or empty one", () => {
    expect(parseOptionalDate("2026-03-05")).toStrictEqual(new Date(2026, 2, 5));
    expect(parseOptionalDate("")).toBeUndefined();
    expect(parseOptionalDate(undefined)).toBeUndefined();
  });
});

describe("useCalendarBounds", () => {
  it("bounds the calendar by whole days", () => {
    const { result } = renderHook(() => useCalendarBounds("2026-03-05", "2026-03-10"));

    expect(result.current.boundsProps).toStrictEqual({ startMonth: new Date(2026, 2, 5), endMonth: new Date(2026, 2, 10) });
    expect(result.current.isDateDisabled(new Date(2026, 2, 4, 23))).toBe(true);
    expect(result.current.isDateDisabled(new Date(2026, 2, 5, 0))).toBe(false);
    expect(result.current.isDateDisabled(new Date(2026, 2, 10, 23))).toBe(false);
    expect(result.current.isDateDisabled(new Date(2026, 2, 11))).toBe(true);
  });

  it("leaves an open calendar unbounded", () => {
    const { result } = renderHook(() => useCalendarBounds(undefined, undefined));

    expect(result.current.boundsProps).toStrictEqual({});
    expect(result.current.isDateDisabled(new Date(1900, 0, 1))).toBe(false);
  });
});
