import { z } from "zod";

/** Bucket width of a time series: weeks start on Monday, months on the first. */
export const AnalyticsIntervalSchema = z.enum(["day", "week", "month"]);

/** How wide one bucket of a time series is. */
export type AnalyticsInterval = z.output<typeof AnalyticsIntervalSchema>;
