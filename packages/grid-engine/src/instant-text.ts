// An instant as text in a time zone (ADR-0038): the viewer's own wall-clock time with its offset, such as
// `2027-01-01T01:00:00.000+08:00`, so a file says both what the viewer saw and which moment that was.

const MS_PER_MINUTE = 60_000;
const MINUTES_PER_HOUR = 60;

/** The calendar fields of an instant in a time zone, as text by their type. */
function wallClock(at: number, timeZone: string): Map<string, string> {
  const format = new Intl.DateTimeFormat("en-US", {
    timeZone,
    hourCycle: "h23",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  });

  return new Map(format.formatToParts(at).map(({ type, value }): [string, string] => [type, value]));
}

/** A number with leading zeros. */
const padded = (value: number, length = 2): string => String(value).padStart(length, "0");

/** An instant in epoch milliseconds as ISO 8601 text in a time zone, with that zone's offset at that instant. */
export function instantText(at: number, timeZone: string): string {
  const parts = wallClock(at, timeZone);
  const part = (type: string): number => Number(parts.get(type));
  const millisecond = ((at % 1000) + 1000) % 1000;
  const local = Date.UTC(part("year"), part("month") - 1, part("day"), part("hour"), part("minute"), part("second"), millisecond);
  const offset = Math.round((local - at) / MS_PER_MINUTE);
  const sign = offset < 0 ? "-" : "+";
  const size = Math.abs(offset);

  return (
    `${padded(part("year"), 4)}-${padded(part("month"))}-${padded(part("day"))}` +
    `T${padded(part("hour"))}:${padded(part("minute"))}:${padded(part("second"))}.${padded(millisecond, 3)}` +
    `${sign}${padded(Math.floor(size / MINUTES_PER_HOUR))}:${padded(size % MINUTES_PER_HOUR)}`
  );
}
