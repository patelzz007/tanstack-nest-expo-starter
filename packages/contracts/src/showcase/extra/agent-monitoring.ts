// The rows of the showcase's agent-monitoring dataset (extra scenario E11), as `/showcase-datasets/agent-monitoring`
// serves them: agent runs with their state, timing and recent activity. Instants are epoch ms.

import { z } from "zod";

/** The points of a run's activity sparkline: one per five minutes of the last two hours. */
export const AGENT_ACTIVITY_POINTS = 24;

/** One run. `durationMs` is how long it has run, or ran. */
export const AgentRunSchema = z.object({
  id: z.string(),
  agent: z.string(),
  task: z.string(),
  state: z.enum(["queued", "running", "succeeded", "failed", "cancelled"]),
  startedAt: z.int(),
  durationMs: z.int().min(0),
  lastHeartbeatAt: z.int(),
  stale: z.boolean(),
  activity: z.array(z.int().min(0)).length(AGENT_ACTIVITY_POINTS),
  steps: z.int().min(0),
});
export type AgentRun = z.output<typeof AgentRunSchema>;
