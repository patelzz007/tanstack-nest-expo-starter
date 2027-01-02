import * as fc from "fast-check";
import { describe, expect, it } from "vite-plus/test";

import {
  formatInstantValue,
  formatLocalDateValue,
  formatRelativeInstantValue,
  instantToIsoString,
  isKnownTimeZone,
  isRepresentableInstant,
  type DateStyle,
} from "../date-format";
import { formatResultText } from "../format-result";

/** 1:00 am on 1 January 2027 in Kuala Lumpur: 12:00 pm on 31 December 2026 in New York. */
const NEW_YEAR_IN_KL = Date.UTC(2026, 11, 31, 17, 0, 0);

const KL = { locale: "en-MY", timeZone: "Asia/Kuala_Lumpur" };
const NEW_YORK = { locale: "en-US", timeZone: "America/New_York" };

/** The text of an instant in `region`. */
function instant(epochMs: number, style: DateStyle, region: { locale: string; timeZone: string }): string {
  return formatResultText(formatInstantValue(epochMs, style, region), "<none>");
}

describe("formatInstantValue", () => {
  it("shows one instant on each viewer's own wall clock", () => {
    expect(instant(NEW_YEAR_IN_KL, "dateTime", KL)).toBe("1 Jan 2027, 01:00");
    expect(instant(NEW_YEAR_IN_KL, "dateTime", NEW_YORK)).toBe("Dec 31, 2026, 12:00 PM");
    expect(instant(NEW_YEAR_IN_KL, "dateTime", { locale: "en-MY", timeZone: "America/New_York" })).toBe("31 Dec 2026, 12:00");
    expect(instant(NEW_YEAR_IN_KL, "date", { locale: "en-MY", timeZone: "UTC" })).toBe("31 Dec 2026");
  });

  it.each<[DateStyle, string]>([
    ["date", "1 Jan 2027"],
    ["dateTime", "1 Jan 2027, 01:00"],
    ["fullDate", "Friday, 1 January 2027"],
    ["dayMonth", "1 Jan"],
    ["monthYear", "Jan 2027"],
    ["time", "01:00"],
    ["timeWithSeconds", "01:00:00"],
  ])("writes the %s style", (style, text) => {
    expect(instant(NEW_YEAR_IN_KL, style, KL)).toBe(text);
  });

  it("writes in each supported locale, falling back by language and then to American English", () => {
    expect(instant(NEW_YEAR_IN_KL, "date", { locale: "de-DE", timeZone: "Europe/Berlin" })).toBe("31. Dez. 2026");
    expect(instant(NEW_YEAR_IN_KL, "dayMonth", { locale: "de-AT", timeZone: "Europe/Berlin" })).toBe("31. Dez.");
    expect(instant(NEW_YEAR_IN_KL, "dayMonth", { locale: "ms-MY", timeZone: "Asia/Kuala_Lumpur" })).toBe("1 Jan");
    expect(instant(NEW_YEAR_IN_KL, "dayMonth", { locale: "zh-Hans-MY", timeZone: "Asia/Kuala_Lumpur" })).toBe("1月1日");
    expect(instant(NEW_YEAR_IN_KL, "monthYear", { locale: "ta-MY", timeZone: "Asia/Kuala_Lumpur" })).not.toBe("");
    expect(instant(NEW_YEAR_IN_KL, "monthYear", { locale: "ar", timeZone: "Asia/Kuala_Lumpur" })).not.toBe("");
    expect(instant(NEW_YEAR_IN_KL, "date", { locale: "xx-YY", timeZone: "UTC" })).toBe("Dec 31, 2026");
    expect(instant(NEW_YEAR_IN_KL, "date", { locale: "__proto__", timeZone: "UTC" })).toBe("Dec 31, 2026");
  });

  it("follows daylight saving in New York, both ways", () => {
    const springForward = Date.UTC(2026, 2, 8, 7, 0, 0);
    expect(instant(springForward - 1000, "timeWithSeconds", NEW_YORK)).toBe("1:59:59 AM");
    expect(instant(springForward, "timeWithSeconds", NEW_YORK)).toBe("3:00:00 AM");
    const fallBack = Date.UTC(2026, 10, 1, 6, 0, 0);
    expect(instant(fallBack - 30 * 60_000, "time", NEW_YORK)).toBe("1:30 AM");
    expect(instant(fallBack + 30 * 60_000, "time", NEW_YORK)).toBe("1:30 AM");
    expect(instant(fallBack + 30 * 60_000, "time", KL)).toBe("14:30");
  });

  it("follows daylight saving in London", () => {
    const london = { locale: "en-GB", timeZone: "Europe/London" };
    expect(instant(Date.UTC(2026, 2, 29, 0, 59, 0), "time", london)).toBe("00:59");
    expect(instant(Date.UTC(2026, 2, 29, 1, 0, 0), "time", london)).toBe("02:00");
  });

  it("reports empty values, non-numbers, unrepresentable instants and unknown zones", () => {
    expect(formatInstantValue(null, "date", KL)).toEqual({ kind: "empty" });
    expect(formatInstantValue(undefined, "date", KL)).toEqual({ kind: "empty" });
    expect(formatInstantValue("2026-12-31", "date", KL)).toEqual({ kind: "invalid", reason: "invalid-date" });
    expect(formatInstantValue(Number.NaN, "date", KL)).toEqual({ kind: "invalid", reason: "invalid-date" });
    expect(formatInstantValue(9e15, "date", KL)).toEqual({ kind: "invalid", reason: "invalid-date" });
    expect(formatInstantValue(0, "date", { locale: "en", timeZone: "Mars/Olympus_Mons" })).toEqual({
      kind: "invalid",
      reason: "invalid-date",
    });
  });

  it("writes any representable instant deterministically, in any zone it knows", () => {
    fc.assert(
      fc.property(
        fc.integer({ min: -8_640_000_000_000, max: 8_640_000_000_000 }),
        fc.constantFrom("Asia/Kuala_Lumpur", "America/New_York", "Europe/London", "UTC", "Pacific/Chatham"),
        (epochMs, timeZone) => {
          const text = instant(epochMs, "dateTime", { locale: "en-MY", timeZone });
          expect(text).not.toBe("<none>");
          expect(instant(epochMs, "dateTime", { locale: "en-MY", timeZone })).toBe(text);
        },
      ),
    );
  });
});

describe("formatLocalDateValue", () => {
  it("never moves a calendar date to another day, whatever the viewer's zone", () => {
    expect(formatResultText(formatLocalDateValue("2026-12-31", "date", "en-MY"), "")).toBe("31 Dec 2026");
    expect(formatResultText(formatLocalDateValue("2026-12-31", "date", "en-US"), "")).toBe("Dec 31, 2026");
    expect(formatResultText(formatLocalDateValue("2027-01-01", "fullDate", "en-MY"), "")).toBe("Friday, 1 January 2027");
  });

  it("reports empty values and anything that is not a calendar date", () => {
    expect(formatLocalDateValue(null, "date", "en-MY")).toEqual({ kind: "empty" });
    expect(formatLocalDateValue(undefined, "date", "en-MY")).toEqual({ kind: "empty" });
    expect(formatLocalDateValue("2026-02-30", "date", "en-MY")).toEqual({ kind: "invalid", reason: "invalid-date" });
    expect(formatLocalDateValue(1_767_225_600_000, "date", "en-MY")).toEqual({ kind: "invalid", reason: "invalid-date" });
  });

  it("writes every calendar date as the day it names", () => {
    fc.assert(
      fc.property(
        fc.date({ min: new Date(Date.UTC(1900, 0, 1)), max: new Date(Date.UTC(2200, 0, 1)), noInvalidDate: true }),
        (date) => {
          const localDate = date.toISOString().slice(0, 10);
          const text = formatResultText(formatLocalDateValue(localDate, "date", "en-MY"), "");
          expect(text.startsWith(`${String(date.getUTCDate())} `)).toBe(true);
          expect(text.endsWith(String(date.getUTCFullYear()))).toBe(true);
        },
      ),
    );
  });
});

describe("formatRelativeInstantValue", () => {
  const now = Date.UTC(2027, 0, 1, 12, 0, 0);

  it("writes past and future times against the given clock, truncating toward zero", () => {
    expect(formatResultText(formatRelativeInstantValue(now - 5 * 60_000, now, "en-MY"), "")).toBe("5 minutes ago");
    expect(formatResultText(formatRelativeInstantValue(now - 119_000, now, "en-MY"), "")).toBe("1 minute ago");
    expect(formatResultText(formatRelativeInstantValue(now + 2 * 3_600_000, now, "en-MY"), "")).toBe("in 2 hours");
    expect(formatResultText(formatRelativeInstantValue(now - 86_400_000, now, "ms-MY"), "")).not.toBe("");
  });

  it("reports empty and invalid values", () => {
    expect(formatRelativeInstantValue(null, now, "en")).toEqual({ kind: "empty" });
    expect(formatRelativeInstantValue(undefined, now, "en")).toEqual({ kind: "empty" });
    expect(formatRelativeInstantValue("yesterday", now, "en")).toEqual({ kind: "invalid", reason: "invalid-date" });
    expect(formatRelativeInstantValue(9e15, now, "en")).toEqual({ kind: "invalid", reason: "invalid-date" });
    expect(formatRelativeInstantValue(now, Number.NaN, "en")).toEqual({ kind: "invalid", reason: "invalid-date" });
  });
});

describe("instants and zones", () => {
  it("writes an instant as ISO 8601 in UTC", () => {
    expect(instantToIsoString(NEW_YEAR_IN_KL)).toBe("2026-12-31T17:00:00.000Z");
  });

  it("knows which instants a Date can hold", () => {
    expect(isRepresentableInstant(8_640_000_000_000_000)).toBe(true);
    expect(isRepresentableInstant(8_640_000_000_000_001)).toBe(false);
    expect(isRepresentableInstant(Number.POSITIVE_INFINITY)).toBe(false);
  });

  it("knows which zones the runtime accepts, and remembers within a bound", () => {
    expect(isKnownTimeZone("Asia/Kuala_Lumpur")).toBe(true);
    expect(isKnownTimeZone("Asia/Kuala_Lumpur")).toBe(true);
    expect(isKnownTimeZone("+08:00")).toBe(true);
    expect(isKnownTimeZone("Nowhere/Never")).toBe(false);
    for (let offset = 0; offset < 70; offset += 1) {
      isKnownTimeZone(`Etc/GMT+${String(offset % 12)}${offset >= 12 ? "x" : ""}${String(offset)}`);
    }
    expect(isKnownTimeZone("America/New_York")).toBe(true);
  });
});
