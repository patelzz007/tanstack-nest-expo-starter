// Seeded sample rows for the phone's versions of three business scenarios (issue #51, PRESETS.md "Mobile showcase"):
// E1 customer management, E8 approval queue and E10 compliance tracker. The admin showcase has the same scenarios with
// a larger generator; an app never imports another app, so this is the phone's own small one, with the same row
// shapes. Seeded and generated, never real people (answer 25): names are invented syllable words, e-mail addresses are
// on example.com, and "now" is fixed at 1 January 2027 00:00 in Kuala Lumpur, so the rows never change with the day.

import {
  CurrencyFormatSpecSchema,
  formatCurrencyValue,
  formatInstantValue,
  formatLocalDateValue,
  formatResultText,
  resolveDisplayRegion,
} from "@repo/ui-kit-logic";
import { z } from "zod";

import { itemAt, type NonEmpty } from "../example-support";

/** The demos' "now": 2027-01-01 00:00 in Kuala Lumpur (UTC+8), as the admin showcase's sample data has it. */
export const EXTRA_AS_OF_MS = Date.UTC(2026, 11, 31, 16, 0);
/** The as-of moment's calendar day in Kuala Lumpur. */
export const EXTRA_AS_OF_DATE = "2027-01-01";
/** The demos' locale and currency (answer 27). */
export const EXTRA_LOCALE = "en-MY";
export const EXTRA_CURRENCY = "MYR";

const DAY_MS = 86_400_000;
/** mulberry32's increment. */
const MULBERRY_INCREMENT = 0x6d_2b_79_f5;
/** 2^32, to turn a 32-bit integer into a fraction in [0, 1). */
const UINT32_RANGE = 4_294_967_296;

/** A seeded stream of numbers in [0, 1) (mulberry32): the same seed gives the same rows on every phone. */
export interface ExtraRandom {
  readonly next: () => number;
}

/** A stream seeded by `seed`. */
export function extraRandom(seed: number): ExtraRandom {
  let state = seed >>> 0;
  return {
    next: (): number => {
      state = (state + MULBERRY_INCREMENT) >>> 0;
      let mixed = Math.imul(state ^ (state >>> 15), state | 1);
      mixed ^= mixed + Math.imul(mixed ^ (mixed >>> 7), mixed | 61);
      return ((mixed ^ (mixed >>> 14)) >>> 0) / UINT32_RANGE;
    },
  };
}

/** A whole number from `low` to `high`, both included. */
export function integerBetween(random: ExtraRandom, low: number, high: number): number {
  return low + Math.floor(random.next() * (high - low + 1));
}

/** One item of a list. */
export function pick<T>(random: ExtraRandom, list: NonEmpty<T>): T {
  return itemAt(list, integerBetween(random, 0, list.length - 1));
}

const GIVEN_STARTS: NonEmpty<string> = ["Avel", "Dovra", "Elyth", "Fenwy", "Galdo", "Nevra", "Rovha", "Ulvra", "Xanthe", "Zevra"];
const GIVEN_ENDS: NonEmpty<string> = ["rin", "dax", "mon", "lix", "quen", "bek"];
const FAMILY_STARTS: NonEmpty<string> = ["Thal", "Vorq", "Kesh", "Odav", "Quel", "Sunv", "Yarr", "Zelv"];
const FAMILY_ENDS: NonEmpty<string> = ["avin", "oro", "eth", "indo", "athi"];
const COMPANY_WORDS: NonEmpty<string> = ["Velmora", "Quorvi", "Taskel", "Brindo", "Ozvara", "Lumeth", "Kestra"];
const COMPANY_TRADES: NonEmpty<string> = ["Trading", "Logistics", "Foods", "Textiles", "Digital", "Supplies"];
const STATES: NonEmpty<string> = ["Selangor", "Johor", "Penang", "Sabah", "Sarawak", "Perak", "Kedah", "Melaka"];

/** An invented person: a given and a family name, each two syllables no common real name has. */
export function extraPersonName(random: ExtraRandom): string {
  return `${pick(random, GIVEN_STARTS)}${pick(random, GIVEN_ENDS)} ${pick(random, FAMILY_STARTS)}${pick(random, FAMILY_ENDS)}`;
}

/** An invented company. */
function companyName(random: ExtraRandom): string {
  return `${pick(random, COMPANY_WORDS)} ${pick(random, COMPANY_TRADES)} Sdn Bhd`;
}

/** An id such as `CUS-0007`. */
function recordId(prefix: string, serial: number, width: number): string {
  return `${prefix}-${String(serial).padStart(width, "0")}`;
}

/** A calendar day `days` after `date` (`YYYY-MM-DD`), counted in UTC so no zone moves it. */
export function addDays(date: string, days: number): string {
  return new Date(Date.parse(`${date}T00:00:00Z`) + days * DAY_MS).toISOString().slice(0, 10);
}

/** Money in sen between two amounts in ringgit. */
function senBetween(random: ExtraRandom, lowRinggit: number, highRinggit: number): number {
  return integerBetween(random, lowRinggit * 100, highRinggit * 100);
}

/** One customer (the admin showcase's `CustomerRow`). Money is in sen. */
export const ExtraCustomerSchema = z.object({
  id: z.string(),
  name: z.string(),
  email: z.email(),
  company: z.string(),
  state: z.string(),
  segment: z.enum(["Enterprise", "SME", "Consumer", "Partner"]),
  tier: z.enum(["Gold", "Silver", "Bronze"]),
  status: z.enum(["active", "at-risk", "churned"]),
  accountManager: z.string(),
  orders: z.int().min(1),
  lifetimeValue: z.int().min(0),
  lastOrderAt: z.int(),
  signedUpOn: z.iso.date(),
});

/** One customer. */
export type ExtraCustomer = z.output<typeof ExtraCustomerSchema>;

/** One request (the admin showcase's `ApprovalRequest`). `amount` is in sen, or null when it asks for no money. */
export const ExtraApprovalSchema = z.object({
  id: z.string(),
  type: z.enum(["expense", "purchase", "refund", "leave", "access"]),
  title: z.string(),
  requester: z.string(),
  approver: z.string(),
  status: z.enum(["pending", "approved", "rejected", "escalated"]),
  priority: z.enum(["Low", "Normal", "Urgent"]),
  amount: z.int().min(0).nullable(),
  submittedAt: z.int().max(EXTRA_AS_OF_MS),
  ageDays: z.int().min(0),
  dueOn: z.iso.date(),
});

/** One request. */
export type ExtraApproval = z.output<typeof ExtraApprovalSchema>;

/** One control (the admin showcase's `ComplianceControl`). `evidenceProgress` is in percent. */
export const ExtraControlSchema = z.object({
  id: z.string(),
  framework: z.string(),
  control: z.string(),
  owner: z.string(),
  deadline: z.iso.date(),
  status: z.enum(["complete", "in-progress", "not-started"]),
  overdue: z.boolean(),
  evidenceCount: z.int().min(0),
  evidenceRequired: z.int().min(1),
  evidenceProgress: z.number().min(0).max(100),
  evidenceUrl: z.url(),
  lastReviewedAt: z.int().max(EXTRA_AS_OF_MS),
});

/** One control. */
export type ExtraControl = z.output<typeof ExtraControlSchema>;

/** `count` customers from `seed`. */
export function extraCustomers(seed: number, count: number): ExtraCustomer[] {
  const random = extraRandom(seed);
  const managers: NonEmpty<string> = [extraPersonName(random), extraPersonName(random), extraPersonName(random)];
  return Array.from({ length: count }, (_, index): ExtraCustomer => {
    const name = extraPersonName(random);
    const orders = integerBetween(random, 1, 60);
    return ExtraCustomerSchema.parse({
      id: recordId("CUS", index + 1, 4),
      name,
      email: `${name.toLowerCase().replaceAll(" ", ".")}.${String(index + 1)}@example.com`,
      company: companyName(random),
      state: pick(random, STATES),
      segment: pick(random, ["Enterprise", "SME", "SME", "Consumer", "Consumer", "Partner"]),
      tier: pick(random, ["Gold", "Silver", "Bronze", "Bronze"]),
      status: pick(random, ["active", "active", "active", "at-risk", "churned"]),
      accountManager: pick(random, managers),
      orders,
      lifetimeValue: orders * senBetween(random, 80, 4000),
      lastOrderAt: EXTRA_AS_OF_MS - integerBetween(random, 1, 180) * DAY_MS,
      signedUpOn: addDays("2026-01-01", -integerBetween(random, 0, 1800)),
    });
  });
}

const REQUEST_TITLES: Readonly<Record<ExtraApproval["type"], string>> = {
  expense: "Travel claim",
  purchase: "Purchase order",
  refund: "Customer refund",
  leave: "Annual leave",
  access: "System access",
};

/** `count` requests from `seed`. Leave and access ask for no money. */
export function extraApprovals(seed: number, count: number): ExtraApproval[] {
  const random = extraRandom(seed);
  const approvers: NonEmpty<string> = [extraPersonName(random), extraPersonName(random)];
  return Array.from({ length: count }, (_, index): ExtraApproval => {
    const type = pick<ExtraApproval["type"]>(random, ["expense", "purchase", "refund", "leave", "access"]);
    const ageDays = integerBetween(random, 0, 29);
    const submittedAt = EXTRA_AS_OF_MS - ageDays * DAY_MS - integerBetween(random, 1, 80_000) * 1000;
    return ExtraApprovalSchema.parse({
      id: recordId("APR", index + 1, 4),
      type,
      title: REQUEST_TITLES[type],
      requester: extraPersonName(random),
      approver: pick(random, approvers),
      status: pick(random, ["pending", "pending", "pending", "approved", "rejected", "escalated"]),
      priority: pick(random, ["Low", "Normal", "Normal", "Urgent"]),
      amount: type === "leave" || type === "access" ? null : senBetween(random, 20, 25_000),
      submittedAt,
      ageDays: Math.floor((EXTRA_AS_OF_MS - submittedAt) / DAY_MS),
      dueOn: addDays(EXTRA_AS_OF_DATE, integerBetween(random, -10, 14)),
    });
  });
}

const FRAMEWORKS: NonEmpty<string> = ["ISO 27001", "PDPA 2010", "SOC 2", "PCI DSS"];
const CONTROLS: NonEmpty<string> = [
  "Access reviews",
  "Backup restore test",
  "Vendor due diligence",
  "Incident response drill",
  "Encryption at rest",
  "Consent records",
];

/** A control's status from its evidence. */
export function controlStatusOf(count: number, required: number): ExtraControl["status"] {
  if (count === required) {
    return "complete";
  }
  return count === 0 ? "not-started" : "in-progress";
}

/** `count` controls from `seed`. A control is overdue when its deadline has passed and its evidence is incomplete. */
export function extraControls(seed: number, count: number): ExtraControl[] {
  const random = extraRandom(seed);
  const owners: NonEmpty<string> = [extraPersonName(random), extraPersonName(random), extraPersonName(random)];
  return Array.from({ length: count }, (_, index): ExtraControl => {
    const id = recordId("CTL", index + 1, 3);
    const evidenceRequired = integerBetween(random, 1, 6);
    const evidenceCount = integerBetween(random, 0, evidenceRequired);
    const status = controlStatusOf(evidenceCount, evidenceRequired);
    const deadline = addDays(EXTRA_AS_OF_DATE, integerBetween(random, -60, 120));
    return ExtraControlSchema.parse({
      id,
      framework: pick(random, FRAMEWORKS),
      control: pick(random, CONTROLS),
      owner: pick(random, owners),
      deadline,
      status,
      overdue: deadline < EXTRA_AS_OF_DATE && status !== "complete",
      evidenceCount,
      evidenceRequired,
      evidenceProgress: Math.round((evidenceCount / evidenceRequired) * 100),
      evidenceUrl: `https://example.com/evidence/${id}`,
      lastReviewedAt: EXTRA_AS_OF_MS - integerBetween(random, 1, 120) * DAY_MS,
    });
  });
}

const MONEY = CurrencyFormatSpecSchema.parse({});

/** Sen as ringgit in the demos' locale: `RM 1,234.50`. */
export function extraMoneyText(sen: number | null): string {
  return formatResultText(formatCurrencyValue(sen, EXTRA_CURRENCY, MONEY, EXTRA_LOCALE), "—");
}

/** A calendar day (`YYYY-MM-DD`) as the demos' locale writes it, the same in every zone. */
export function extraDateText(date: string): string {
  return formatResultText(formatLocalDateValue(date, "date", EXTRA_LOCALE), "—");
}

/** An instant as a date on the wall clock of `timeZone` (the phone's own zone). */
export function extraInstantText(epochMs: number, timeZone: string): string {
  const region = resolveDisplayRegion({ locale: EXTRA_LOCALE, viewerTimeZone: timeZone });
  return formatResultText(formatInstantValue(epochMs, "date", region), "—");
}
