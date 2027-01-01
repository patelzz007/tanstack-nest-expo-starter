// The rows of the showcase's freight-cargo-services dataset (Advanced scenario 12), as
// `/showcase-datasets/freight-cargo-services` serves them: one row per origin port, with the headhaul, backhaul, rate
// and transit of each lane. Each part of a lane is a field of its own (`headhaul-MYPEN`), so the API sorts by a
// destination; the schema reads them back into `lanes`, by destination.

import { z } from "zod";

import { flatField, type FlatRow } from "./showcase-flat-fields.js";

/** The ports, by id, which are also the destination columns. */
export const FREIGHT_PORTS: readonly { readonly id: string; readonly name: string; readonly country: string }[] = [
  { id: "MYPKG", name: "Port Klang", country: "Malaysia" },
  { id: "MYPEN", name: "Penang", country: "Malaysia" },
  { id: "MYTPP", name: "Tanjung Pelepas", country: "Malaysia" },
  { id: "MYBKI", name: "Kota Kinabalu", country: "Malaysia" },
  { id: "MYKCH", name: "Kuching", country: "Malaysia" },
  { id: "SGSIN", name: "Singapore", country: "Singapore" },
  { id: "IDJKT", name: "Jakarta", country: "Indonesia" },
  { id: "THLCH", name: "Laem Chabang", country: "Thailand" },
  { id: "VNSGN", name: "Ho Chi Minh City", country: "Vietnam" },
  { id: "PHMNL", name: "Manila", country: "Philippines" },
];

/** The destination columns' ids. */
export const FREIGHT_DESTINATIONS: readonly string[] = FREIGHT_PORTS.map((port): string => port.id);

export const FreightLaneSchema = z.object({
  headhaul: z.int().min(0),
  backhaul: z.int().min(0),
  /** The rate per TEU, in sen of MYR. */
  rate: z.int().positive(),
  transitDays: z.int().positive(),
});

export type FreightLane = z.output<typeof FreightLaneSchema>;

/** The parts of a lane, each stored as a field per destination: `headhaul-MYPEN`, `rate-MYPEN`. */
const LANE_PARTS: readonly (keyof FreightLane)[] = ["headhaul", "backhaul", "rate", "transitDays"];

/** The field of one part of the lane to a destination: `freightLaneField("headhaul", "MYPEN")` is `headhaul-MYPEN`. */
export function freightLaneField(part: keyof FreightLane, destination: string): string {
  return flatField(part, destination);
}

/** A stored lane: its four parts, or all four empty for the port itself. */
const StoredLaneSchema = z.union([
  FreightLaneSchema,
  z.object({ headhaul: z.null(), backhaul: z.null(), rate: z.null(), transitDays: z.null() }).transform(() => null),
]);

/** The lanes of a stored origin, by destination; a lane that does not fit is an issue on its destination. */
function lanesOf(row: FlatRow, context: z.RefinementCtx): Record<string, FreightLane | null> {
  const lanes: [string, FreightLane | null][] = [];
  for (const destination of FREIGHT_DESTINATIONS) {
    const parts = LANE_PARTS.map((part): [string, z.core.util.JSONType] => [
      part,
      row[freightLaneField(part, destination)] ?? null,
    ]);
    const read = StoredLaneSchema.safeParse(Object.fromEntries(parts));
    if (read.success) lanes.push([destination, read.data]);
    else context.addIssue({ code: "custom", path: [destination], message: z.prettifyError(read.error) });
  }
  return Object.fromEntries(lanes);
}

/**
 * One origin port and its lanes, as a table holds it: `lanes` maps each destination to its lane, or null for the port
 * itself. A record already read, such as a side sheet's row, is checked with it.
 */
export const FreightRecordSchema = z.object({
  id: z.string(),
  origin: z.string(),
  country: z.string(),
  lanes: z.record(z.string(), FreightLaneSchema.nullable()),
  totalHeadhaul: z.int().min(0),
  totalBackhaul: z.int().min(0),
  imbalance: z.number(),
});
export type FreightRow = z.output<typeof FreightRecordSchema>;

/** One origin port as the API serves it, a field per part of each lane, read into a `FreightRow`. */
export const FreightRowSchema = FreightRecordSchema.omit({ lanes: true })
  .catchall(z.json())
  .transform((row, context): FreightRow => ({
    id: row.id,
    origin: row.origin,
    country: row.country,
    lanes: lanesOf(row, context),
    totalHeadhaul: row.totalHeadhaul,
    totalBackhaul: row.totalBackhaul,
    imbalance: row.imbalance,
  }));
