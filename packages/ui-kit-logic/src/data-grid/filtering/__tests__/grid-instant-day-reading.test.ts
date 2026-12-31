import type { GridFilterNode } from "@repo/contracts";
import * as fc from "fast-check";
import { describe, expect, it } from "vite-plus/test";

import {
  addLocalDays,
  type GridDayComparison,
  gridInstantDayFilter,
  gridInstantDayRangeFilter,
  readGridInstantDayFilter,
  startOfLocalDateInTimeZone,
} from "../../../index";

const KL = "Asia/Kuala_Lumpur";
const NY = "America/New_York";

/** The node a day builder made, or a failure of the test. */
function built(result: { readonly ok: true; readonly value: GridFilterNode } | { readonly ok: false }): GridFilterNode {
  if (!result.ok) throw new Error("The day builder refused a valid day");
  return result.value;
}

const day = fc
  .date({ min: new Date("1990-01-01T00:00:00Z"), max: new Date("2090-12-31T00:00:00Z"), noInvalidDate: true })
  .map((date: Date): string => date.toISOString().slice(0, 10));
const zone = fc.constantFrom("UTC", KL, NY, "Australia/Lord_Howe", "Pacific/Chatham");

describe("readGridInstantDayFilter", () => {
  it("reads back every day filter the builders make, in the same zone", () => {
    fc.assert(
      fc.property(
        day,
        zone,
        fc.constantFrom<GridDayComparison>("on", "notOn", "before", "onOrAfter"),
        (picked, timeZone, comparison) => {
          const node = built(gridInstantDayFilter("createdAt", comparison, picked, timeZone));
          expect(readGridInstantDayFilter(node, timeZone)).toEqual({ kind: "day", field: "createdAt", comparison, day: picked });
        },
      ),
    );
  });

  it("reads the other two names of a bound as the canonical ones", () => {
    const after = built(gridInstantDayFilter("createdAt", "after", "2027-01-01", KL));
    expect(readGridInstantDayFilter(after, KL)).toMatchObject({ comparison: "onOrAfter", day: "2027-01-02" });
    const onOrBefore = built(gridInstantDayFilter("createdAt", "onOrBefore", "2027-01-01", KL));
    expect(readGridInstantDayFilter(onOrBefore, KL)).toMatchObject({ comparison: "before", day: "2027-01-02" });
  });

  it("reads back a range of days, and a one-day range as that day", () => {
    fc.assert(
      fc.property(day, fc.integer({ min: 1, max: 400 }), zone, (from, length, timeZone) => {
        const to = addLocalDays(from, length);
        const node = built(gridInstantDayRangeFilter("createdAt", from, to, timeZone));
        expect(readGridInstantDayFilter(node, timeZone)).toEqual({ kind: "range", field: "createdAt", from, to });
      }),
    );
    const single = built(gridInstantDayRangeFilter("createdAt", "2027-03-01", "2027-03-01", NY));
    expect(readGridInstantDayFilter(single, NY)).toEqual({
      kind: "day",
      field: "createdAt",
      comparison: "on",
      day: "2027-03-01",
    });
  });

  it("does not read a day filter made in another zone, or a bound that is not a midnight", () => {
    const node = built(gridInstantDayFilter("createdAt", "on", "2027-01-01", KL));
    expect(readGridInstantDayFilter(node, NY)).toBeNull();
    const noon = startOfLocalDateInTimeZone("2027-01-01", KL) + 12 * 3_600_000;
    expect(readGridInstantDayFilter({ kind: "condition", field: "createdAt", operator: "lt", value: noon }, KL)).toBeNull();
  });

  it("is not fooled by other shapes", () => {
    const start = startOfLocalDateInTimeZone("2027-01-01", "UTC");
    const end = startOfLocalDateInTimeZone("2027-01-02", "UTC");
    const lt = (field: string, value: number): GridFilterNode => ({ kind: "condition", field, operator: "lt", value });
    const gte = (field: string, value: number): GridFilterNode => ({ kind: "condition", field, operator: "gte", value });
    const and = (...children: GridFilterNode[]): GridFilterNode => ({ kind: "group", combinator: "and", children });
    const or = (...children: GridFilterNode[]): GridFilterNode => ({ kind: "group", combinator: "or", children });
    const empty = (field: string): GridFilterNode => ({ kind: "condition", field, operator: "isEmpty" });
    const shapes: readonly GridFilterNode[] = [
      { kind: "condition", field: "createdAt", operator: "eq", value: start },
      { kind: "condition", field: "due", operator: "lt", value: "2027-01-01" },
      and(gte("createdAt", start)),
      and(gte("createdAt", start), lt("createdAt", end), lt("createdAt", end)),
      and(gte("createdAt", start), { kind: "condition", field: "createdAt", operator: "eq", value: end }),
      and(lt("createdAt", end), gte("createdAt", start)),
      and(gte("createdAt", start), lt("updatedAt", end)),
      and(gte("createdAt", end), lt("createdAt", start)),
      and(gte("createdAt", start + 1), lt("createdAt", end)),
      and(gte("createdAt", start), lt("createdAt", end + 1)),
      or(lt("createdAt", start), gte("createdAt", end)),
      or(lt("createdAt", start), gte("createdAt", end), empty("updatedAt")),
      or(lt("createdAt", start), gte("createdAt", end), lt("createdAt", end)),
      or(gte("createdAt", start), lt("createdAt", end), empty("createdAt")),
      or(lt("createdAt", start), gte("createdAt", startOfLocalDateInTimeZone("2027-01-05", "UTC")), empty("createdAt")),
      or(empty("createdAt"), gte("createdAt", end), empty("createdAt")),
      or(lt("createdAt", start), empty("createdAt"), empty("createdAt")),
      or(lt("createdAt", start), gte("createdAt", end), and(empty("createdAt"))),
    ];
    for (const shape of shapes) expect(readGridInstantDayFilter(shape, "UTC")).toBeNull();
  });
});
