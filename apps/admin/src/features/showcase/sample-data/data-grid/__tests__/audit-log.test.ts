import { describe, expect, it } from "vite-plus/test";

import { AUDIT_LOG_SIZE, AUDIT_LOG_SLOT_MS, AUDIT_LOG_TEAM, auditLogDataset } from "../scenarios/audit-log";
import { SAMPLE_AS_OF_MS, SAMPLE_WINDOW_START_MS } from "../toolkit/sample-time";
import { checkDataset, fingerprintOf } from "./dataset-checks";

describe("extra scenario E7, Audit log", () => {
  it("passes every dataset check", () => {
    checkDataset(auditLogDataset);
  });

  it("makes 100,000 events lazily, each the same however it is reached", () => {
    const rows = auditLogDataset.rows();
    expect(auditLogDataset.lazy).toBe(true);
    expect(rows.length).toBe(AUDIT_LOG_SIZE);
    for (const index of [0, 1, 4999, 50_000, AUDIT_LOG_SIZE - 1]) {
      const row = rows.at(index);
      expect(row?.id).toBe(`EVT-${String(index + 1).padStart(7, "0")}`);
      expect(rows.slice(index, index + 1).at(0)).toEqual(row);
      expect(auditLogDataset.rows().at(index)).toEqual(row);
    }
    expect(AUDIT_LOG_SLOT_MS * AUDIT_LOG_SIZE).toBeLessThanOrEqual(SAMPLE_AS_OF_MS - SAMPLE_WINDOW_START_MS);
  });

  it("is in strict chronological order, newest first, to the millisecond", () => {
    const rows = auditLogDataset.rows();
    for (const start of [0, 40_000, AUDIT_LOG_SIZE - 500]) {
      const window = rows.slice(start, start + 500);
      for (let position = 1; position < window.length; position += 1) {
        expect(window[position - 1]?.at ?? 0).toBeGreaterThan(window[position]?.at ?? 0);
      }
    }
    expect(rows.slice(0, 200).some((row): boolean => row.at % 1000 !== 0)).toBe(true);
    expect(rows.at(AUDIT_LOG_SIZE - 1)?.at ?? 0).toBeGreaterThanOrEqual(SAMPLE_WINDOW_START_MS);
  });

  it("acts only through the fixed team or a service, from documentation addresses", () => {
    const team = new Set(AUDIT_LOG_TEAM.map((person): string => person.fullName));
    expect(team.size).toBe(24);
    for (const row of auditLogDataset.rows().slice(0, 2000)) {
      expect(row.ipAddress).toMatch(/^(192\.0\.2|198\.51\.100|203\.0\.113)\.\d{1,3}$/u);
      if (row.actorKind === "user") {
        expect(team.has(row.actor)).toBe(true);
        expect(row.actorEmail?.endsWith("@example.com")).toBe(true);
      } else {
        expect(row.actorEmail).toBeNull();
      }
    }
    expect(fingerprintOf(auditLogDataset)).toMatchInlineSnapshot(`"ad5cbe39"`);
  });
});
