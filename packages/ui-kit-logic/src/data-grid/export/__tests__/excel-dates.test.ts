import * as fc from "fast-check";
import { describe, expect, it } from "vite-plus/test";

import { END_EXCEL_SERIAL, epochToExcelSerial, excelSerialToEpoch, MIN_EXCEL_SERIAL, serialOfLibraryDate } from "../excel-dates";

/** The first and last instants a spreadsheet date holds, in UTC. */
const FIRST_INSTANT = Date.UTC(1900, 0, 1);
const LAST_INSTANT = Date.UTC(9999, 11, 31, 23, 59, 59, 999);

describe("epochToExcelSerial", () => {
  it("counts days from 1900 as spreadsheets do, with the fictional 29 February 1900", () => {
    expect(epochToExcelSerial(Date.UTC(1970, 0, 1))).toBe(25_569);
    expect(epochToExcelSerial(Date.UTC(2027, 0, 1))).toBe(46_388);
    expect(epochToExcelSerial(Date.UTC(1900, 0, 1))).toBe(1);
    expect(epochToExcelSerial(Date.UTC(1900, 1, 28))).toBe(59);
    expect(epochToExcelSerial(Date.UTC(1900, 2, 1))).toBe(61);
    expect(epochToExcelSerial(Date.UTC(2027, 0, 1, 12))).toBe(46_388.5);
  });

  it("writes the wall clock of the given zone: 1 a.m. on 1 January 2027 in Kuala Lumpur is 31 December in New York", () => {
    const instant = Date.UTC(2026, 11, 31, 17);
    expect(epochToExcelSerial(instant, "Asia/Kuala_Lumpur")).toBeCloseTo(46_388 + 1 / 24, 10);
    expect(epochToExcelSerial(instant, "America/New_York")).toBeCloseTo(46_387 + 12 / 24, 10);
  });

  it("has no serial before 1900 or after 9999", () => {
    expect(epochToExcelSerial(FIRST_INSTANT - 1)).toBeNull();
    expect(epochToExcelSerial(LAST_INSTANT + 1)).toBeNull();
  });
});

describe("excelSerialToEpoch", () => {
  it("reads serials back, the fictional leap day as 1 March", () => {
    expect(excelSerialToEpoch(25_569)).toBe(Date.UTC(1970, 0, 1));
    expect(excelSerialToEpoch(1)).toBe(FIRST_INSTANT);
    expect(excelSerialToEpoch(60)).toBe(Date.UTC(1900, 2, 1));
    expect(excelSerialToEpoch(60.5)).toBe(Date.UTC(1900, 2, 1));
    expect(excelSerialToEpoch(46_388 + 1 / 24, "Asia/Kuala_Lumpur")).toBe(Date.UTC(2026, 11, 31, 17));
  });

  it("has no instant outside the serial range", () => {
    expect(excelSerialToEpoch(MIN_EXCEL_SERIAL - 0.5)).toBeNull();
    expect(excelSerialToEpoch(END_EXCEL_SERIAL)).toBeNull();
    expect(excelSerialToEpoch(Number.NaN)).toBeNull();
  });

  it("round-trips every instant of the range to the millisecond in UTC (property)", () => {
    fc.assert(
      fc.property(fc.integer({ min: FIRST_INSTANT, max: LAST_INSTANT }), (instant: number) => {
        const serial = epochToExcelSerial(instant);
        expect(serial).not.toBeNull();
        expect(excelSerialToEpoch(serial ?? Number.NaN)).toBe(instant);
      }),
    );
  });

  it("round-trips in a zone wherever its wall clock never repeats: Kuala Lumpur since 1982 (property)", () => {
    // Before 1982 Kuala Lumpur's offset moved back several times, so some wall-clock readings stand for two instants.
    fc.assert(
      fc.property(fc.integer({ min: Date.UTC(1982, 0, 1), max: Date.UTC(9999, 11, 30) }), (instant: number) => {
        const serial = epochToExcelSerial(instant, "Asia/Kuala_Lumpur");
        expect(excelSerialToEpoch(serial ?? Number.NaN, "Asia/Kuala_Lumpur")).toBe(instant);
      }),
    );
  });
});

describe("serialOfLibraryDate", () => {
  it("recovers the serial a library turned into a Date by counting days from 1970", () => {
    expect(serialOfLibraryDate(Date.UTC(1970, 0, 2))).toBe(25_570);
  });
});
