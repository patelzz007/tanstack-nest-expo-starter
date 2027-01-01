import { describe, expect, it } from "vite-plus/test";

import { TeamMemberRowSchema } from "../showcase/index.js";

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
