// An instant as a spreadsheet's date: a serial number of days since 1899-12-30 (the 1900 date system) of the wall clock
// in a time zone, since a spreadsheet's dates have no zone. Outside the years a spreadsheet holds, there is none.

/** Milliseconds in a day. */
const DAY_MS = 86_400_000;
/** The serial of 1970-01-01, the Unix epoch, in the 1900 date system. */
const EPOCH_SERIAL = 25_569;
/** The first and last days a spreadsheet's 1900 date system holds: 1900-01-01 and 9999-12-31. */
const FIRST_SERIAL = 1;
const LAST_SERIAL = 2_958_465;

/** The wall clock's fields in a zone, as numbers by their part type. */
function wallClock(epochMs: number, timeZone: string): ReadonlyMap<string, number> {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone,
    hourCycle: "h23",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  }).formatToParts(epochMs);
  return new Map(parts.map((part): [string, number] => [part.type, Number(part.value)]));
}

/**
 * The serial of the wall clock at `epochMs` in `timeZone`, with its milliseconds, or `null` when it falls outside the
 * years a spreadsheet holds.
 */
export function excelSerial(epochMs: number, timeZone: string): number | null {
  const clock = wallClock(epochMs, timeZone);
  const part = (type: string): number => Number(clock.get(type));
  const wall = Date.UTC(part("year"), part("month") - 1, part("day"), part("hour"), part("minute"), part("second"));
  const serial = (wall + (((epochMs % 1000) + 1000) % 1000)) / DAY_MS + EPOCH_SERIAL;
  return serial >= FIRST_SERIAL && serial < LAST_SERIAL + 1 ? serial : null;
}
