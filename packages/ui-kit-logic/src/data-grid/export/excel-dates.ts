// Instants as spreadsheet date serials and back. A spreadsheet date has no time zone: it is a wall-clock reading,
// counted in days from 1900 (the "1900 date system"), with Lotus 1-2-3's fictional 29 February 1900 at serial 60.
// The grid stores instants (epoch milliseconds), so a date goes out as the wall clock of a chosen zone — UTC by
// default, or the viewer's zone so the sheet shows the time they saw — and comes back through the same zone.

import { MS_PER_DAY, MS_PER_SECOND } from "../../time/units";
import { instantOfWallClock, wallClockAsUtcMs } from "../../time/wall-clock";

/** The serial of 1970-01-01 in the 1900 date system, counting the fictional 29 February 1900. */
const SERIAL_OF_UNIX_EPOCH = 25_569;
/** The serial of 1900-03-01, the first day after the fictional 29 February. */
const FIRST_SERIAL_AFTER_LEAP_BUG = 61;
/** The serial of the fictional 29 February 1900. */
const FICTIONAL_LEAP_DAY_SERIAL = 60;
/** The serial of 1900-01-01, the first day a spreadsheet date can hold. */
export const MIN_EXCEL_SERIAL = 1;
/** The serial after 9999-12-31, the last day a spreadsheet date can hold. */
export const END_EXCEL_SERIAL = 2_958_466;

/** The zone whose wall clock is the instant itself. */
const UTC = "UTC";

/** The milliseconds past the whole second, always positive. */
function millisecondsPastSecond(epochMs: number): number {
  return ((epochMs % MS_PER_SECOND) + MS_PER_SECOND) % MS_PER_SECOND;
}

/** The wall-clock reading of an instant in `timeZone`, as UTC milliseconds, keeping its milliseconds. */
function wallClockMs(epochMs: number, timeZone: string): number {
  if (timeZone === UTC) {
    return epochMs;
  }
  const subsecond = millisecondsPastSecond(epochMs);
  return wallClockAsUtcMs(epochMs - subsecond, timeZone) + subsecond;
}

/** The instant whose wall-clock reading in `timeZone` is `wallMs`. */
function instantOfWallMs(wallMs: number, timeZone: string): number {
  if (timeZone === UTC) {
    return wallMs;
  }
  const subsecond = millisecondsPastSecond(wallMs);
  return instantOfWallClock(wallMs - subsecond, timeZone) + subsecond;
}

/**
 * The 1900-system serial of an instant as read on a wall clock in `timeZone` (`"UTC"` by default), or `null` when
 * the date falls before 1900-01-01 or after 9999-12-31, which no spreadsheet date holds.
 *
 * **How to use:** `epochToExcelSerial(Date.UTC(2027, 0, 1), "Asia/Kuala_Lumpur")` → `46388.333…` (8 a.m.).
 * **Design:** pure function.
 */
export function epochToExcelSerial(epochMs: number, timeZone: string = UTC): number | null {
  const counted = SERIAL_OF_UNIX_EPOCH + wallClockMs(epochMs, timeZone) / MS_PER_DAY;
  // Before 1 March 1900 the count above includes the fictional 29 February, which these days precede.
  const serial = counted < FIRST_SERIAL_AFTER_LEAP_BUG ? counted - 1 : counted;
  return serial >= MIN_EXCEL_SERIAL && serial < END_EXCEL_SERIAL ? serial : null;
}

/**
 * The instant of a 1900-system serial read as a wall clock in `timeZone`, or `null` outside 1900-01-01 to
 * 9999-12-31. The fictional 29 February 1900 reads as 1 March. Milliseconds are rounded.
 *
 * **Design:** pure function; the inverse of {@link epochToExcelSerial} on its range.
 */
export function excelSerialToEpoch(serial: number, timeZone: string = UTC): number | null {
  if (!Number.isFinite(serial) || serial < MIN_EXCEL_SERIAL || serial >= END_EXCEL_SERIAL) {
    return null;
  }
  const counted =
    serial < FICTIONAL_LEAP_DAY_SERIAL ? serial + 1 : serial < FIRST_SERIAL_AFTER_LEAP_BUG ? FIRST_SERIAL_AFTER_LEAP_BUG : serial;
  return instantOfWallMs(Math.round((counted - SERIAL_OF_UNIX_EPOCH) * MS_PER_DAY), timeZone);
}

/**
 * The 1900-system serial of a JavaScript `Date` that a spreadsheet library made from a serial by counting days from
 * 1970 (ExcelJS does, in UTC, without the leap-day correction): the serial it was made from.
 */
export function serialOfLibraryDate(epochMs: number): number {
  return SERIAL_OF_UNIX_EPOCH + epochMs / MS_PER_DAY;
}
