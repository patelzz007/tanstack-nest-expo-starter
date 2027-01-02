import { describe, expect, it } from "vite-plus/test";

import {
  AGENT_ACTIVITY_POINTS,
  AgentRunSchema,
  ApprovalRequestSchema,
  AUDIT_LOG_PEOPLE,
  AUDIT_LOG_SERVICES,
  AUDIT_LOG_SIZE,
  AuditEventSchema,
  ComplianceControlSchema,
  CustomerRowSchema,
  ProjectTaskSchema,
  RESOURCE_PLANNING_WEEKS,
  ResourceRowSchema,
  RevenueFactSchema,
  RiskRowSchema,
  SHOWCASE_EXTRA_CATALOGUE,
  SubscriptionRowSchema,
} from "../showcase/index.js";

const AT = 1_790_000_000_000;

describe("the extra showcase datasets' rows", () => {
  it("read a row of each dataset as the API serves it", () => {
    expect(
      CustomerRowSchema.parse({
        id: "CUS-0001",
        name: "Aina Rahman",
        initials: "AR",
        email: "aina@example.com",
        company: "Orthavi Foods",
        state: "Selangor",
        segment: "SME",
        tier: "Gold",
        status: "active",
        accountManager: "Wynramon Teoqiqel",
        orders: 3,
        lifetimeValue: 120_000,
        lastOrderAt: AT,
        signedUpOn: "2025-02-01",
      }).tier,
    ).toBe("Gold");
    expect(
      ProjectTaskSchema.parse({
        id: "TSK-001",
        project: "Payroll",
        title: "Design review",
        owner: "Aina Rahman",
        status: "review",
        priority: "High",
        progress: 60,
        budget: 500_000,
        spent: 120_000,
        estimateHours: 12,
        loggedHours: 7,
        startDate: "2026-01-05",
        dueDate: "2026-02-05",
      }).status,
    ).toBe("review");
    expect(
      ResourceRowSchema.parse({
        id: "RES-001",
        name: "Aina Rahman",
        role: "Designer",
        team: "Data",
        capacityHours: 40,
        allocation: { "2026-10-05": 32 },
        allocatedHours: 32,
        totalCapacityHours: 480,
        utilisation: 6.7,
        overAllocatedWeeks: 0,
        projects: ["Payroll"],
      }).allocation,
    ).toEqual({ "2026-10-05": 32 });
    expect(
      RevenueFactSchema.parse({
        id: "REV-001",
        period: "2026-01",
        periodLabel: "Jan",
        quarter: "Q1",
        segment: "SME",
        region: "Central",
        channel: "Online",
        revenue: 100,
        priorYearRevenue: 90,
        forecast: 110,
        growth: 11.1,
      }).quarter,
    ).toBe("Q1");
    expect(
      AuditEventSchema.parse({
        id: "EVT-0000001",
        at: AT,
        actorKind: "service",
        actor: "nightly-sync",
        actorEmail: null,
        action: "update",
        entityType: "order",
        entityId: "SO-00001",
        result: "success",
        ipAddress: "192.0.2.10",
      }).actorEmail,
    ).toBeNull();
    expect(
      ApprovalRequestSchema.parse({
        id: "APR-0001",
        type: "leave",
        title: "Annual leave",
        requester: "Aina Rahman",
        approver: "Dovravel Teoqumbe",
        status: "pending",
        priority: "Normal",
        amount: null,
        submittedAt: AT,
        ageDays: 3,
        dueOn: "2026-12-30",
      }).amount,
    ).toBeNull();
    expect(
      RiskRowSchema.parse({
        id: "RSK-001",
        title: "Supplier failure",
        category: "Operations",
        owner: "Aina Rahman",
        likelihood: 4,
        impact: 5,
        score: 20,
        band: "high",
        residualScore: 12,
        status: "open",
        reviewDue: "2027-01-15",
      }).band,
    ).toBe("high");
    expect(
      ComplianceControlSchema.parse({
        id: "CTL-001",
        framework: "SOC 2",
        control: "Access reviews",
        owner: "Aina Rahman",
        deadline: "2026-12-01",
        status: "in-progress",
        overdue: true,
        evidenceCount: 1,
        evidenceRequired: 4,
        evidenceProgress: 25,
        evidenceUrl: "https://evidence.example.com/CTL-001",
        lastReviewedAt: AT,
      }).overdue,
    ).toBe(true);
    expect(
      AgentRunSchema.parse({
        id: "RUN-001",
        agent: "orthavi-agent",
        task: "Price watch",
        state: "running",
        startedAt: AT,
        durationMs: 60_000,
        lastHeartbeatAt: AT,
        stale: false,
        activity: Array.from({ length: AGENT_ACTIVITY_POINTS }, (): number => 1),
        steps: AGENT_ACTIVITY_POINTS,
      }).steps,
    ).toBe(24);
    expect(
      SubscriptionRowSchema.parse({
        id: "SUB-001",
        customer: "Orthavi Foods",
        plan: "Scale",
        billing: "annual",
        status: "active",
        seats: 12,
        mrr: 360_000,
        mrrChange: 4.5,
        owner: "Aina Rahman",
        startedOn: "2025-03-01",
        renewsOn: "2027-03-01",
      }).plan,
    ).toBe("Scale");
  });

  it("refuse a row outside its choices", () => {
    expect(RiskRowSchema.safeParse({ likelihood: 6 }).success).toBe(false);
    expect(AgentRunSchema.safeParse({ activity: [1] }).success).toBe(false);
  });

  it("name the twelve planning weeks, the log's actors and its catalogue", () => {
    expect(RESOURCE_PLANNING_WEEKS).toHaveLength(12);
    expect(RESOURCE_PLANNING_WEEKS.at(0)).toBe("2026-10-05");
    expect(RESOURCE_PLANNING_WEEKS.at(-1)).toBe("2026-12-21");
    expect(AUDIT_LOG_PEOPLE).toHaveLength(24);
    expect(AUDIT_LOG_SERVICES).toContain("nightly-sync");
    expect(AUDIT_LOG_SIZE).toBe(100_000);
    expect(SHOWCASE_EXTRA_CATALOGUE).toBe("extra");
  });
});
