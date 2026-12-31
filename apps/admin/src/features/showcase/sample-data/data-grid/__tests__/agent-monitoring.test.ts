import { describe, expect, it } from "vite-plus/test";

import { AGENT_STALE_AFTER_MS, agentMonitoringDataset } from "../scenarios/agent-monitoring";
import { SAMPLE_AS_OF_MS } from "../toolkit/sample-time";
import { checkDataset, fingerprintOf } from "./dataset-checks";

describe("extra scenario E11, Agent monitoring", () => {
  it("passes every dataset check", () => {
    checkDataset(agentMonitoringDataset);
  });

  it("is stale only when running without a recent heartbeat, and times runs consistently", () => {
    const rows = agentMonitoringDataset.rows().toArray();
    for (const run of rows) {
      expect(run.stale).toBe(run.state === "running" && SAMPLE_AS_OF_MS - run.lastHeartbeatAt > AGENT_STALE_AFTER_MS);
      if (run.state === "running") {
        expect(run.startedAt + run.durationMs).toBe(SAMPLE_AS_OF_MS);
      } else {
        expect(run.lastHeartbeatAt).toBe(run.startedAt + run.durationMs);
      }
      if (run.state === "queued") {
        expect(run.durationMs).toBe(0);
      }
      expect(run.steps).toBe(run.activity.reduce((sum, value): number => sum + value, 0));
    }
    expect(rows.some((run): boolean => run.stale)).toBe(true);
    expect(rows.some((run): boolean => run.state === "running" && !run.stale)).toBe(true);
    expect(fingerprintOf(agentMonitoringDataset)).toMatchInlineSnapshot(`"c9ba3c5f"`);
  });
});
