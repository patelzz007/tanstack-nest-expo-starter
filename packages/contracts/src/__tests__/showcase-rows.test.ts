import { describe, expect, it } from "vite-plus/test";

import {
  FREIGHT_DESTINATIONS,
  type FreightLane,
  freightLaneField,
  FreightRecordSchema,
  FreightRowSchema,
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
