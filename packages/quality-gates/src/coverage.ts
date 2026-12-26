import { relative } from "node:path";

import { z } from "zod";

import type { Counts } from "./counts.ts";

const MetricSchema = z.object({ total: z.number(), covered: z.number() });

const SummarySchema = z.record(
  z.string(),
  z.object({
    lines: MetricSchema,
    statements: MetricSchema,
    functions: MetricSchema,
    branches: MetricSchema,
  }),
);

/**
 * Turns a `coverage-summary.json` report into uncovered counts per file. Counting what is missing,
 * rather than percentages, stops well-tested code from hiding new untested code.
 */
export function uncovered(report: object, root: string): Counts {
  const counts: Counts = {};

  for (const [path, metrics] of Object.entries(SummarySchema.parse(report))) {
    // The report's own total would double-count every file.
    if (path === "total") continue;

    const missing = Object.entries(metrics)
      .map(([name, { total, covered }]): [string, number] => [name, total - covered])
      .filter(([, count]) => count > 0);

    if (missing.length > 0) counts[relative(root, path)] = Object.fromEntries(missing);
  }

  return counts;
}
