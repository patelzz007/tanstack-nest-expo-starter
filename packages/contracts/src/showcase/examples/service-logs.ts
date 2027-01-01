// The rows of the showcase's service-logs dataset (#51): the log-viewer recipe's lines.

import { z } from "zod";

/** How serious a log line is. */
export const LogLevelSchema = z.enum(["error", "warn", "info", "debug"]);
export type LogLevel = z.output<typeof LogLevelSchema>;

/** One log line. `atEpochMs` is when it was written; `durationMs` how long the request took. */
export const LogEntryRowSchema = z.object({
  id: z.string().min(1),
  atEpochMs: z.int(),
  level: LogLevelSchema,
  service: z.string().min(1),
  message: z.string().min(1),
  requestId: z.string().min(1),
  durationMs: z.int().nonnegative(),
});
export type LogEntryRow = z.output<typeof LogEntryRowSchema>;
