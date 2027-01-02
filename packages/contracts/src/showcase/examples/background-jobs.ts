// The rows of the showcase's background-jobs dataset (#51), as `/showcase-datasets/background-jobs` serves them: the job
// queue of the job-queue recipe, whose ticks and retries the API carries out (D2).

import { z } from "zod";

/** A job's state, in the order a job goes through them. */
export const JobStateSchema = z.enum(["queued", "running", "done", "failed"]);
export type JobState = z.output<typeof JobStateSchema>;

/** One background job. */
export const BackgroundJobRowSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  queue: z.string().min(1),
  state: JobStateSchema,
  /** Work done, 0..100. */
  progress: z.number().min(0).max(100),
  attempts: z.int().min(0),
  /** What happened, oldest first. */
  log: z.array(z.string()).readonly(),
});
export type BackgroundJobRow = z.output<typeof BackgroundJobRowSchema>;
