// Time in the generated datasets. Every instant is epoch milliseconds, drawn from one fixed window (2026 in Kuala
// Lumpur, UTC+8 all year) so a screenshot never changes with the day it is taken.

import type { SampleRandom } from "./sample-random.js";

/** Milliseconds in a minute and an hour. */
export const MINUTE_MS = 60_000;
export const HOUR_MS = 60 * MINUTE_MS;
/** Malaysia's offset from UTC. */
const MALAYSIA_OFFSET_MS = 8 * HOUR_MS;

/** 2026-01-01 00:00 in Kuala Lumpur: where the sample window starts. */
export const SAMPLE_WINDOW_START_MS = Date.UTC(2026, 0, 1) - MALAYSIA_OFFSET_MS;
/** 2027-01-01 00:00 in Kuala Lumpur: where it ends (excluded), and the demos' fixed "as of" moment. */
export const SAMPLE_WINDOW_END_MS = Date.UTC(2027, 0, 1) - MALAYSIA_OFFSET_MS;
/** The demos' "now": the end of the window. A relative time ("3 days ago") is measured from here. */
export const SAMPLE_AS_OF_MS = SAMPLE_WINDOW_END_MS;

/** An instant between `startMs` (included) and `endMs` (excluded), on a whole minute. */
export function instantBetween(random: SampleRandom, startMs: number, endMs: number): number {
  const minutes = Math.max(1, Math.floor((endMs - startMs) / MINUTE_MS));
  return startMs + random.integer(0, minutes - 1) * MINUTE_MS;
}
