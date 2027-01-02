// The rows of the showcase's service-probes dataset (#51): the live-status recipe's services, each with its latest probe.

import { z } from "zod";

/** What a service's latest probe found. */
export const ProbeHealthSchema = z.enum(["up", "degraded", "down"]);
export type ProbeHealth = z.output<typeof ProbeHealthSchema>;

/** One service's latest probe, and how many probes it has had. */
export const ServiceProbeRowSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  region: z.string().min(1),
  latencyMs: z.number().nonnegative(),
  health: ProbeHealthSchema,
  checks: z.int().nonnegative(),
});
export type ServiceProbeRow = z.output<typeof ServiceProbeRowSchema>;
