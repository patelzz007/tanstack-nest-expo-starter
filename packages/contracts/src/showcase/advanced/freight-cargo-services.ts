// The rows of the showcase's freight-cargo-services dataset (Advanced scenario 12), as
// `/showcase-datasets/freight-cargo-services` serves them: one row per origin port, with the headhaul, backhaul, rate
// and transit of each lane. The API stores them as plain JSON; a table parses them with this schema.

import { z } from "zod";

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

/** One origin port and its lanes. `lanes` maps each destination to its lane, or null for the port itself. */
export const FreightRowSchema = z.object({
  id: z.string(),
  origin: z.string(),
  country: z.string(),
  lanes: z.record(z.string(), FreightLaneSchema.nullable()),
  totalHeadhaul: z.int().min(0),
  totalBackhaul: z.int().min(0),
  imbalance: z.number(),
});
export type FreightRow = z.output<typeof FreightRowSchema>;
