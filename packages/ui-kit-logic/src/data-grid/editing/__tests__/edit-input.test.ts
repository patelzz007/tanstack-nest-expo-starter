import * as fc from "fast-check";
import { describe, expect, it } from "vite-plus/test";

import { iso4217CurrencyMinorUnitLookup } from "../../adapters/iso-4217-currency-lookup";
import {
  GRID_MAX_NUMBER_INPUT_LENGTH,
  GRID_PLAIN_SEPARATORS,
  gridDateDraft,
  gridEditCurrencyUnit,
  gridMoneyDraft,
  gridNumberDraft,
  gridPercentDraft,
  normalizeGridNumberText,
  parseGridDateInput,
  parseGridMoneyInput,
  parseGridNumberInput,
  parseGridPercentInput,
  parseGridTextInput,
} from "../edit-input";

const EN = GRID_PLAIN_SEPARATORS;
const DE = { decimal: ",", group: "." };
const FR = { decimal: ",", group: "\u202f" };
const MYR = { code: "MYR", exponent: 2 };
const JPY = { code: "JPY", exponent: 0 };

describe("typed numbers", () => {
  it("read the viewer's marks, spaces, signs and a unicode minus", () => {
    expect(normalizeGridNumberText("1,234.5", EN)).toBe("1234.5");
    expect(normalizeGridNumberText("1.234,5", DE)).toBe("1234.5");
    expect(normalizeGridNumberText("1 234,5", FR)).toBe("1234.5");
    expect(normalizeGridNumberText("+7", EN)).toBe("+7");
    expect(normalizeGridNumberText("\u22123", EN)).toBe("-3");
    expect(normalizeGridNumberText("1.5", { decimal: ".", group: "." })).toBe("1.5");
    expect(normalizeGridNumberText("1.5", { decimal: ".", group: "" })).toBe("1.5");
    expect(normalizeGridNumberText("9".repeat(GRID_MAX_NUMBER_INPUT_LENGTH + 1), EN)).toBeNull();
  });

  it("are numbers, empty cells, or refused", () => {
    expect(parseGridNumberInput("1,234.5", EN)).toEqual({ ok: true, value: 1234.5 });
    expect(parseGridNumberInput("  ", EN)).toEqual({ ok: true, value: null });
    expect(parseGridNumberInput("abc", EN)).toEqual({ ok: false, error: { code: "not-a-number" } });
    expect(parseGridNumberInput("9".repeat(GRID_MAX_NUMBER_INPUT_LENGTH + 1), EN)).toEqual({
      ok: false,
      error: { code: "not-a-number" },
    });
    expect(parseGridNumberInput("+7", EN)).toEqual({ ok: true, value: 7 });
    expect(parseGridNumberInput("1.5", EN, { integer: true })).toEqual({ ok: false, error: { code: "not-whole" } });
    expect(parseGridNumberInput("2.0", EN, { integer: true })).toEqual({ ok: true, value: 2 });
    expect(parseGridNumberInput("1e400", EN)).toEqual({ ok: false, error: { code: "not-a-number" } });
  });

  it("open with text that reads back as the same number", () => {
    expect(gridNumberDraft(1234.5, DE)).toBe("1234,5");
    expect(gridNumberDraft(null, EN)).toBe("");
    expect(gridNumberDraft(Number.NaN, EN)).toBe("");
    fc.assert(
      fc.property(fc.integer({ min: -1e12, max: 1e12 }), fc.integer({ min: 0, max: 6 }), (units: number, places: number) => {
        const value = units / 10 ** places;
        const read = parseGridNumberInput(gridNumberDraft(value, DE), DE);
        expect(read).toEqual({ ok: true, value: Object.is(value, -0) ? 0 : value });
      }),
    );
  });
});

describe("typed percentages", () => {
  it("are stored in percent units or as a ratio", () => {
    expect(parseGridPercentInput("12.5 %", EN, "percent")).toEqual({ ok: true, value: 12.5 });
    expect(parseGridPercentInput("12.5%", EN, "ratio")).toEqual({ ok: true, value: 0.125 });
    expect(parseGridPercentInput("", EN, "ratio")).toEqual({ ok: true, value: null });
    expect(parseGridPercentInput("x", EN, "ratio")).toEqual({ ok: false, error: { code: "not-a-number" } });
  });

  it("open in percent units", () => {
    expect(gridPercentDraft(0.125, EN, "ratio")).toBe("12.5");
    expect(gridPercentDraft(12.5, DE, "percent")).toBe("12,5");
    expect(gridPercentDraft(null, EN, "percent")).toBe("");
    expect(gridPercentDraft(Number.POSITIVE_INFINITY, EN, "percent")).toBe("");
  });
});

describe("typed money", () => {
  it("is whole minor units of the currency, never rounded", () => {
    expect(parseGridMoneyInput("1,234.50", EN, MYR)).toEqual({ ok: true, value: 123_450 });
    expect(parseGridMoneyInput("100", EN, JPY)).toEqual({ ok: true, value: 100 });
    expect(parseGridMoneyInput("12.345", EN, MYR)).toEqual({ ok: false, error: { code: "too-precise", places: 2 } });
    expect(parseGridMoneyInput("", EN, MYR)).toEqual({ ok: true, value: null });
    expect(parseGridMoneyInput("RM 5", EN, MYR)).toEqual({ ok: false, error: { code: "not-a-number" } });
    expect(parseGridMoneyInput("9".repeat(GRID_MAX_NUMBER_INPUT_LENGTH + 1), EN, MYR)).toEqual({
      ok: false,
      error: { code: "not-a-number" },
    });
    expect(parseGridMoneyInput(".", EN, MYR)).toEqual({ ok: false, error: { code: "not-a-number" } });
    expect(parseGridMoneyInput("9".repeat(20), EN, MYR)).toEqual({ ok: false, error: { code: "not-a-number" } });
  });

  it("opens in major units with the currency's places", () => {
    expect(gridMoneyDraft(123_450, DE, MYR)).toBe("1234,50");
    expect(gridMoneyDraft(100, EN, JPY)).toBe("100");
    expect(gridMoneyDraft(null, EN, MYR)).toBe("");
    expect(gridMoneyDraft(1.5, EN, MYR)).toBe("");
    expect(gridMoneyDraft(2 ** 60, EN, MYR)).toBe("");
  });

  it("knows a currency's unit from the ISO 4217 table, or none", () => {
    expect(gridEditCurrencyUnit("KWD", iso4217CurrencyMinorUnitLookup)).toEqual({ code: "KWD", exponent: 3 });
    expect(gridEditCurrencyUnit("XXQ", iso4217CurrencyMinorUnitLookup)).toBeNull();
  });
});

describe("typed text", () => {
  it("is trimmed, and empty text is an empty cell unless the column keeps it", () => {
    expect(parseGridTextInput("  hi ")).toEqual({ ok: true, value: "hi" });
    expect(parseGridTextInput("  ")).toEqual({ ok: true, value: null });
    expect(parseGridTextInput("", { emptyAs: "text" })).toEqual({ ok: true, value: "" });
  });
});

describe("picked dates", () => {
  const KL = "Asia/Kuala_Lumpur";
  // 2026-03-10 14:30 in Kuala Lumpur (UTC+8).
  const meeting = Date.UTC(2026, 2, 10, 6, 30);

  it("open on the instant's day on the viewer's wall clock, or the calendar date", () => {
    expect(gridDateDraft(meeting, KL, false)).toBe("2026-03-10");
    expect(gridDateDraft(Date.UTC(2026, 2, 10, 20), KL, false)).toBe("2026-03-11");
    expect(gridDateDraft("2026-03-10", KL, true)).toBe("2026-03-10");
    expect(gridDateDraft("soon", KL, true)).toBeNull();
    expect(gridDateDraft(null, KL, false)).toBeNull();
  });

  it("keep the time of day when an instant moves to another day", () => {
    expect(parseGridDateInput("2026-03-12", { timeZone: KL, dateOnly: false, previous: meeting })).toEqual({
      ok: true,
      value: Date.UTC(2026, 2, 12, 6, 30),
    });
    expect(parseGridDateInput("2026-03-12", { timeZone: KL, dateOnly: false, previous: null })).toEqual({
      ok: true,
      value: Date.UTC(2026, 2, 11, 16),
    });
  });

  it("store a calendar date as it is, no date as empty, and refuse a malformed day", () => {
    expect(parseGridDateInput("2026-03-12", { timeZone: KL, dateOnly: true, previous: null })).toEqual({
      ok: true,
      value: "2026-03-12",
    });
    expect(parseGridDateInput(null, { timeZone: KL, dateOnly: true, previous: null })).toEqual({ ok: true, value: null });
    expect(parseGridDateInput("12/03/2026", { timeZone: KL, dateOnly: false, previous: null })).toEqual({
      ok: false,
      error: { code: "invalid-format" },
    });
  });
});
