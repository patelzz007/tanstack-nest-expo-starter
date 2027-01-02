import { describe, expect, it } from "vite-plus/test";

import {
  CATEGORY_MARGIN_MONTHS,
  CategoryMarginRecordSchema,
  CategoryMarginRowSchema,
  marginMonthField,
  revenueMonthField,
  FREIGHT_DESTINATIONS,
  type FreightLane,
  freightLaneField,
  FreightRecordSchema,
  FreightRowSchema,
  SERVICE_VISIT_DAYS,
  serviceVisitField,
  ServiceVisitRowSchema,
  TechnicianCapacityRecordSchema,
  flatField,
  TeamMemberRowSchema,
  TECHNICIAN_CAPACITY_DAYS,
  TechnicianCapacityRowSchema,
  technicianHoursField,
} from "../showcase/index.js";

const MEMBER = {
  id: "MEM-001",
  name: "Aina Rahman",
  initials: "AR",
  email: "aina@example.com",
  company: "Orthavi Foods",
  department: "Engineering",
  team: "Platform",
  role: "Software engineer",
  country: "Malaysia",
  countryCode: "MY",
  flag: "🇲🇾",
  status: "active",
  presence: "online",
  balance: 125_000,
  transactions: 12,
  joinedAt: 1_700_000_000_000,
  lastActiveAt: 1_700_000_000_000,
  bio: "Looks after the release pipeline.",
};

describe("the showcase datasets' rows", () => {
  it("read a team member as the API stores it", () => {
    expect(TeamMemberRowSchema.parse(MEMBER)).toEqual(MEMBER);
  });

  it("refuse a member of another status, or with a balance below zero", () => {
    expect(TeamMemberRowSchema.safeParse({ ...MEMBER, status: "retired" }).success).toBe(false);
    expect(TeamMemberRowSchema.safeParse({ ...MEMBER, balance: -1 }).success).toBe(false);
  });
});

describe("a showcase row with a map stored as flat fields", () => {
  const stored = {
    id: "TECH-001",
    name: "Aina Rahman",
    skill: "HVAC",
    base: "Johor",
    ...Object.fromEntries(TECHNICIAN_CAPACITY_DAYS.map((day: string): [string, number] => [technicianHoursField(day), 8])),
    dayStates: { "2026-12-01": "booked" },
    bookedHours: 248,
    capacityHours: 184,
    utilisation: 134.8,
  };

  it("reads each day's field back into the day's hours", () => {
    const row = TechnicianCapacityRowSchema.parse(stored);

    expect(row.hours["2026-12-01"]).toBe(8);
    expect(Object.keys(row.hours)).toEqual(TECHNICIAN_CAPACITY_DAYS);
    expect(flatField("hours", "2026-12-31")).toBe("hours-2026-12-31");
  });

  it("refuses a day's field that does not fit, on the field's own path", () => {
    const read = TechnicianCapacityRowSchema.safeParse({ ...stored, [technicianHoursField("2026-12-02")]: 13 });

    expect(read.success).toBe(false);
    expect(read.error?.issues.map((issue) => issue.path)).toEqual([["hours-2026-12-02"]]);
  });
});

describe("a freight origin with its lanes stored as flat fields", () => {
  const lane: FreightLane = { headhaul: 1105, backhaul: 807, rate: 123_507, transitDays: 7 };
  const parts: readonly (keyof FreightLane)[] = ["headhaul", "backhaul", "rate", "transitDays"];
  const stored = {
    id: "MYPKG",
    origin: "Port Klang",
    country: "Malaysia",
    ...Object.fromEntries(
      FREIGHT_DESTINATIONS.flatMap((destination: string): [string, number | null][] =>
        parts.map((part): [string, number | null] => [
          freightLaneField(part, destination),
          destination === "MYPKG" ? null : lane[part],
        ]),
      ),
    ),
    totalHeadhaul: 9945,
    totalBackhaul: 7263,
    imbalance: 27,
  };

  it("reads each destination's four fields back into its lane, and the port itself as no lane", () => {
    const row = FreightRowSchema.parse(stored);

    expect(row.lanes["MYPEN"]).toEqual(lane);
    expect(row.lanes["MYPKG"]).toBeNull();
    expect(FreightRecordSchema.parse(row)).toEqual(row);
    expect(TechnicianCapacityRecordSchema.safeParse(row).success).toBe(false);
  });

  it("refuses a lane with only some of its parts, on the destination's path", () => {
    const read = FreightRowSchema.safeParse({ ...stored, [freightLaneField("rate", "MYPEN")]: null });

    expect(read.success).toBe(false);
    expect(read.error?.issues.map((issue) => issue.path)).toEqual([["MYPEN"]]);
  });
});

describe("a serviced site with its visits stored as flat fields", () => {
  it("reads each day's field back into the day's visit", () => {
    const stored = {
      id: "SITE-001",
      site: "Kestora Supplies",
      state: "Pahang",
      town: "Kuantan",
      technician: "Aina Rahman",
      visitsDue: 1,
      ...Object.fromEntries(SERVICE_VISIT_DAYS.map((day: string): [string, string] => [serviceVisitField(day), "none"])),
      [serviceVisitField("2026-12-29")]: "unbooked",
      coverage: 0,
      unbooked: 1,
      missed: 0,
      history: [
        { date: "2026-09-17", outcome: "missed" },
        { date: "2026-10-15", outcome: "completed" },
        { date: "2026-11-12", outcome: "completed" },
      ],
    };
    const row = ServiceVisitRowSchema.parse(stored);

    expect(row.visits["2026-12-29"]).toBe("unbooked");
    expect(Object.keys(row.visits)).toEqual(SERVICE_VISIT_DAYS);
    expect(ServiceVisitRowSchema.safeParse({ ...stored, [serviceVisitField("2026-12-29")]: "late" }).success).toBe(false);
  });
});

describe("CategoryMarginRowSchema", () => {
  const stored = {
    id: "d1",
    parentId: null,
    depth: 0,
    path: ["Fresh"],
    name: "Fresh",
    grossProfit: { "2026-01": 30 },
    ...Object.fromEntries(CATEGORY_MARGIN_MONTHS.map((month: string): [string, number] => [marginMonthField(month), 30.5])),
    ...Object.fromEntries(CATEGORY_MARGIN_MONTHS.map((month: string): [string, number] => [revenueMonthField(month), 100])),
    yearRevenue: 1200,
    yearProfit: 360,
    marginRate: 30,
    priorYearRevenue: 1100,
    priorYearProfit: 330,
    momBps: -4,
    yoyBps: 12,
    promoWeeks: Array.from({ length: 52 }, (): number => 0),
  };

  it("reads each month's margin and revenue fields back by month", () => {
    const row = CategoryMarginRowSchema.parse(stored);

    expect(marginMonthField("2026-01")).toBe("margin-2026-01");
    expect(row.margin["2026-01"]).toBe(30.5);
    expect(row.revenue["2026-12"]).toBe(100);
    expect(Object.keys(row.revenue)).toEqual(CATEGORY_MARGIN_MONTHS);
    expect(CategoryMarginRecordSchema.parse(row)).toEqual(row);
  });

  it("refuses a month's field that is missing or does not fit, on the field's own path", () => {
    const read = CategoryMarginRowSchema.safeParse({ ...stored, [revenueMonthField("2026-05")]: -1 });

    expect(read.success).toBe(false);
    expect(read.error?.issues.at(0)?.path).toEqual(["revenue-2026-05"]);
  });
});
