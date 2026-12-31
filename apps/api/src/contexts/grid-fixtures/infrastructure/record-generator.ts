// The generated records (answer 34): each is a pure function of its index and a fixed seed, so a million of them are
// never stored, and the same index gives the same record on every run and machine. The names are made of syllables;
// none is a real person's or company's.
import type { GeneratedRecord } from "@repo/contracts";

/** The seed of every record. Changing it changes every record. */
export const GENERATED_RECORDS_SEED = 0x51_20_27;
/** When the first record was made. Each next one is a minute later, so `createdAt` follows the index. */
export const FIRST_RECORD_AT = Date.UTC(2026, 0, 1);
const MINUTE_MS = 60_000;

const SYLLABLES: readonly string[] = [
  "ka",
  "ve",
  "lo",
  "ri",
  "tan",
  "mi",
  "so",
  "ber",
  "dun",
  "el",
  "qua",
  "zor",
  "nim",
  "pa",
  "shu",
  "ted",
];
const REGIONS: readonly GeneratedRecord["region"][] = ["APAC", "EMEA", "NA", "LATAM"];
const STATUSES: readonly GeneratedRecord["status"][] = ["ACTIVE", "PAUSED", "CLOSED"];
const MAX_AMOUNT = 1_000_000;
const MAX_QUANTITY = 500;
const SCORE_STEPS = 10_001;
const NO_SCORE_EVERY = 20;
const INACTIVE_EVERY = 3;

/** A well-mixed 32-bit number for an index and a salt (a step of splitmix32), the same for the same input. */
function mix(index: number, salt: number): number {
  let value = (GENERATED_RECORDS_SEED ^ Math.imul(salt + 1, 0x9e_37_79_b9) ^ index) >>> 0;
  value = Math.imul(value ^ (value >>> 16), 0x85_eb_ca_6b);
  value = Math.imul(value ^ (value >>> 13), 0xc2_b2_ae_35);
  return (value ^ (value >>> 16)) >>> 0;
}

/** One of the items, chosen by a number, or the fallback when there are none. */
export function choose<TItem>(items: readonly TItem[], value: number, fallback: TItem): TItem {
  return items.at(value % items.length) ?? fallback;
}

/** A made-up word of two or three syllables, with a capital. */
function word(index: number, salt: number): string {
  const value = mix(index, salt);
  const count = 2 + (value % 2);
  const text = Array.from({ length: count }, (_: undefined, at: number): string =>
    choose(SYLLABLES, value >>> (4 + at * 4), "ka"),
  ).join("");
  return text.charAt(0).toUpperCase() + text.slice(1);
}

/** The record at an index, from 0. */
export function generatedRecord(index: number): GeneratedRecord {
  const score = mix(index, 5);
  return {
    id: `GR-${String(index + 1).padStart(7, "0")}`,
    index,
    name: `${word(index, 0)} ${word(index, 1)}`,
    region: choose(REGIONS, mix(index, 2), "APAC"),
    status: choose(STATUSES, mix(index, 3), "ACTIVE"),
    amount: mix(index, 4) % MAX_AMOUNT,
    quantity: 1 + (mix(index, 6) % MAX_QUANTITY),
    score: score % NO_SCORE_EVERY === 0 ? null : (score % SCORE_STEPS) / 100,
    active: mix(index, 7) % INACTIVE_EVERY !== 0,
    createdAt: FIRST_RECORD_AT + index * MINUTE_MS,
  };
}
