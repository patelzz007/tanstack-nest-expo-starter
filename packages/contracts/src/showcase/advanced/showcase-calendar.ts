// What the advanced datasets share (#51): the currency their money is in and the twelve months of the showcase's
// year, which their month-keyed fields (`revenue["2026-01"]`) and their month columns use.

/** The currency of every amount, in its minor units (sen). */
export const SHOWCASE_CURRENCY = "MYR";

/** A month of the showcase's year: its id (`2026-01`), its short label (`Jan`) and its first day. */
export interface ShowcaseMonth {
  readonly id: string;
  readonly label: string;
  readonly firstDay: string;
}

const MONTH_LABELS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/** The twelve months of 2026. */
export const SHOWCASE_MONTHS: readonly ShowcaseMonth[] = MONTH_LABELS.map((label: string, month: number): ShowcaseMonth => {
  const id = `2026-${String(month + 1).padStart(2, "0")}`;
  return { id, label, firstDay: `${id}-01` };
});

/** A day in milliseconds. */
const DAY_MS = 86_400_000;

/** `count` calendar days from `first` (a local date, `2026-12-01`), one after another, as local dates. */
export function showcaseDays(first: string, count: number): string[] {
  const start = Date.parse(`${first}T00:00:00Z`);
  return Array.from({ length: count }, (_value, day: number): string =>
    new Date(start + day * DAY_MS).toISOString().slice(0, 10),
  );
}
