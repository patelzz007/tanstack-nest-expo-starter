import { describe, expect, it } from "vite-plus/test";

import { dailyLoadOf, JOB_DAY_HOURS, JOB_SCHEDULE_DAYS, jobScheduleDataset } from "../scenarios/job-schedule";
import { isWeekend } from "../toolkit/sample-time";
import { checkDataset, fingerprintOf } from "./dataset-checks";

describe("scenario 22, Job Schedule", () => {
  it("passes every dataset check", () => {
    checkDataset(jobScheduleDataset);
  });

  it("covers four weeks of workdays, flags double bookings and sums the daily load", () => {
    expect(JOB_SCHEDULE_DAYS).toHaveLength(20);
    expect(JOB_SCHEDULE_DAYS.at(0)).toBe("2026-11-30");
    expect(JOB_SCHEDULE_DAYS.some(isWeekend)).toBe(false);
    const rows = jobScheduleDataset.rows().toArray();
    let flagged = 0;
    for (const row of rows) {
      expect(Object.keys(row.days)).toEqual(JOB_SCHEDULE_DAYS);
      for (const day of Object.values(row.days)) {
        expect(day.hours).toBe(day.jobs.reduce((sum, job): number => sum + job.hours, 0));
        expect(day.doubleBooked).toBe(day.jobs.length === 2 && day.hours > JOB_DAY_HOURS);
        flagged += day.doubleBooked ? 1 : 0;
      }
      expect(row.doubleBookings).toBe(Object.values(row.days).filter((day): boolean => day.doubleBooked).length);
    }
    expect(flagged).toBeGreaterThan(0);
    const load = dailyLoadOf(rows);
    expect(Object.values(load).reduce((sum, hours): number => sum + hours, 0)).toBe(
      rows.reduce((sum, row): number => sum + row.totalHours, 0),
    );
    expect(dailyLoadOf([])).toEqual(Object.fromEntries(JOB_SCHEDULE_DAYS.map((day): [string, number] => [day, 0])));
    expect(fingerprintOf(jobScheduleDataset)).toMatchInlineSnapshot(`"0f0a09fc"`);
  });
});
