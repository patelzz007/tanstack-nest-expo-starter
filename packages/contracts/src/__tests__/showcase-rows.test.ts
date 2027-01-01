import { describe, expect, it } from "vite-plus/test";

import {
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
