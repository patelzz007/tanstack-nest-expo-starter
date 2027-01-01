import { AUDIT_LOG_ID, AUDIT_LOG_SIZE, AUDIT_LOG_SLOT_MS, AUDIT_LOG_TEAM, type AuditEvent, auditEventAt } from "./audit-log.js";
import { GENERATED_DATASETS, type GeneratedRow } from "./generated-datasets.js";
import { sampleEmail } from "./sample-names.js";
import { rowStream, seedOf } from "./sample-random.js";
import { SAMPLE_AS_OF_MS, SAMPLE_WINDOW_START_MS } from "./sample-time.js";

/** The event at `index`, as the log makes it. */
function eventAt(index: number): AuditEvent {
  return auditEventAt(rowStream(AUDIT_LOG_ID, index), index);
}

/** The events from `start` (included) to `end` (excluded). */
function events(start: number, end: number): AuditEvent[] {
  return Array.from({ length: end - start }, (_, offset): AuditEvent => eventAt(start + offset));
}

/** The log's generator. */
function generate(size: number): GeneratedRow[] {
  const generator = GENERATED_DATASETS.get(AUDIT_LOG_ID);
  if (generator === undefined) {
    throw new Error("The audit log has no generator.");
  }
  return generator(size);
}

describe("extra scenario E7, Audit log", () => {
  it("makes the admin showcase's first 100 events, byte for byte (its pinned fingerprint)", () => {
    const fingerprint = seedOf(JSON.stringify({ rows: generate(100), workbook: null }))
      .toString(16)
      .padStart(8, "0");
    expect(fingerprint).toBe("ad5cbe39");
  });

  it("makes the admin showcase's first and last events", () => {
    expect(eventAt(0)).toEqual({
      id: "EVT-0000001",
      at: 1_798_732_493_300,
      actorKind: "service",
      actor: "report-scheduler",
      actorEmail: null,
      action: "export",
      entityType: "report",
      entityId: "RPT-08304",
      result: "success",
      ipAddress: "203.0.113.28",
    });
    expect(JSON.stringify(eventAt(AUDIT_LOG_SIZE - 1))).toBe(
      '{"id":"EVT-0100000","at":1767196939575,"actorKind":"user","actor":"Kaethlix Ivoxosk","actorEmail":"kaethlix.ivoxosk9@example.com","action":"update","entityType":"invoice","entityId":"INV-00466","result":"success","ipAddress":"203.0.113.141"}',
    );
  });

  it("reads any event on its own, the same however it is reached, with ids of seven digits", () => {
    const rows = generate(5000);
    for (const index of [0, 1, 4999]) {
      expect(rows.at(index)).toEqual(eventAt(index));
    }
    for (const index of [0, 1, 4999, 50_000, AUDIT_LOG_SIZE - 1]) {
      expect(eventAt(index).id).toBe(`EVT-${String(index + 1).padStart(7, "0")}`);
    }
    expect(AUDIT_LOG_SLOT_MS * AUDIT_LOG_SIZE).toBeLessThanOrEqual(SAMPLE_AS_OF_MS - SAMPLE_WINDOW_START_MS);
  });

  it("is in strict chronological order, newest first, to the millisecond", () => {
    for (const start of [0, 40_000, AUDIT_LOG_SIZE - 500]) {
      const window = events(start, start + 500);
      for (const [position, event] of window.entries()) {
        const next = window.at(position + 1);
        if (next !== undefined) {
          expect(event.at).toBeGreaterThan(next.at);
        }
      }
    }
    expect(events(0, 200).some((event): boolean => event.at % 1000 !== 0)).toBe(true);
    expect(eventAt(AUDIT_LOG_SIZE - 1).at).toBeGreaterThanOrEqual(SAMPLE_WINDOW_START_MS);
    expect(eventAt(0).at).toBeLessThanOrEqual(SAMPLE_AS_OF_MS);
  });

  it("acts only through the fixed team or a service, from documentation addresses", () => {
    const team = new Map(
      AUDIT_LOG_TEAM.map((person, index): [string, string] => [person.fullName, sampleEmail(person, index + 1)]),
    );
    expect(team.size).toBe(24);
    expect(AUDIT_LOG_TEAM.at(0)?.fullName).toBe("Wynramon Teoqiqel");
    expect(AUDIT_LOG_TEAM.at(-1)?.fullName).toBe("Ulvraquen Halqavin");
    const kinds = new Set<string>();
    for (const event of events(0, 2000)) {
      kinds.add(event.actorKind);
      expect(event.ipAddress).toMatch(/^(192\.0\.2|198\.51\.100|203\.0\.113)\.\d{1,3}$/u);
      const octet = Number(event.ipAddress.split(".").at(-1));
      expect(octet >= 1 && octet <= 254).toBe(true);
      expect(event.entityId).toMatch(/^(INV|CUS|SO|USR|ROL|RPT)-\d{5}$/u);
      if (event.actorKind === "user") {
        expect(event.actorEmail).toBe(team.get(event.actor));
        expect(event.actorEmail?.endsWith("@example.com")).toBe(true);
      } else {
        expect(["billing-worker", "nightly-sync", "report-scheduler", "import-runner"]).toContain(event.actor);
        expect(event.actorEmail).toBeNull();
      }
    }
    expect(kinds).toEqual(new Set(["user", "service"]));
  });
});
