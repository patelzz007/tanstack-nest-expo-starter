// The rows of the showcase's deployments dataset (#51): the deployments recipe's builds.

import { z } from "zod";

/** Where a deployment is. */
export const DeploymentStateSchema = z.enum(["ready", "building", "failed", "queued"]);
export type DeploymentState = z.output<typeof DeploymentStateSchema>;

/** One deployment of one project. `durationSeconds` is absent while it has not finished. */
export const DeploymentRowSchema = z.object({
  id: z.string().min(1),
  project: z.string().min(1),
  environment: z.enum(["production", "preview"]),
  branch: z.string().min(1),
  commit: z.string().min(1),
  state: DeploymentStateSchema,
  durationSeconds: z.int().nonnegative().optional(),
  /** When it started, in epoch milliseconds. */
  startedAtEpochMs: z.int(),
});
export type DeploymentRow = z.output<typeof DeploymentRowSchema>;
