// Scenario 12, Freight & Cargo Services: an origin × destination matrix of container lanes between ten ports of the
// region. Each cell splits into the headhaul (origin to destination) and the backhaul (the way back) in TEU, with the
// lane's rate and transit time for the lane dialog. A port has no lane to itself. The row totals feed the imbalance.

import {
  FREIGHT_DESTINATIONS,
  FREIGHT_PORTS,
  FreightLaneSchema,
  type FreightRow,
  FreightRecordSchema,
  FreightRowSchema,
} from "@repo/contracts/showcase";
import { z } from "zod";

import { defineSampleDataset, type SampleKpiInput } from "../toolkit/sample-dataset";
import type { SampleRandom } from "../toolkit/sample-random";
import { moneyBetween, percentOf } from "../toolkit/sample-values";

export { FREIGHT_DESTINATIONS, FREIGHT_PORTS, FreightRowSchema, type FreightRow };

/** One lane. */
type Lane = z.output<typeof FreightLaneSchema>;

/** A lane between two different ports: busy one way, lighter the other. */
function laneOf(random: SampleRandom): Lane {
  const headhaul = random.integer(40, 2400);
  return {
    headhaul,
    backhaul: Math.round(headhaul * random.decimal(0.2, 1.1, 2)),
    rate: moneyBetween(random, 350, 2200),
    transitDays: random.integer(1, 9),
  };
}

/** The origins, one per port. */
function generate(random: SampleRandom, size: number): FreightRow[] {
  return FREIGHT_PORTS.slice(0, size).map((origin): FreightRow => {
    const lanes = FREIGHT_DESTINATIONS.map((destination): [string, Lane | null] => [
      destination,
      destination === origin.id ? null : laneOf(random),
    ]);
    const open = lanes.flatMap(([, lane]): Lane[] => (lane === null ? [] : [lane]));
    const totalHeadhaul = open.reduce((sum, lane): number => sum + lane.headhaul, 0);
    const totalBackhaul = open.reduce((sum, lane): number => sum + lane.backhaul, 0);
    return {
      id: origin.id,
      origin: origin.name,
      country: origin.country,
      lanes: Object.fromEntries(lanes),
      totalHeadhaul,
      totalBackhaul,
      imbalance: percentOf(totalHeadhaul - totalBackhaul, totalHeadhaul),
    };
  });
}

/** TEU each way across the matrix, and the overall imbalance. */
function kpis(rows: readonly FreightRow[]): SampleKpiInput[] {
  const headhaul = rows.reduce((sum, row): number => sum + row.totalHeadhaul, 0);
  const backhaul = rows.reduce((sum, row): number => sum + row.totalBackhaul, 0);
  return [
    {
      id: "headhaul",
      label: "Headhaul TEU",
      format: { type: "number" },
      value: { current: headhaul },
      source: { columnId: "totalHeadhaul", aggregation: "sum" },
    },
    {
      id: "backhaul",
      label: "Backhaul TEU",
      format: { type: "number" },
      value: { current: backhaul },
      source: { columnId: "totalBackhaul", aggregation: "sum" },
    },
    {
      id: "imbalance",
      label: "Imbalance",
      format: { type: "percentage" },
      value: { current: percentOf(headhaul - backhaul, headhaul), polarity: "lower" },
    },
  ];
}

/** Scenario 12's dataset. */
export const freightCargoServicesDataset = defineSampleDataset<FreightRow>({
  scenario: {
    id: "freight-cargo-services",
    number: "12",
    title: "Freight & Cargo Services",
    catalogue: "advanced",
    entry: "DataTable",
    preset: "matrix",
  },
  mode: "eager",
  rowSchema: FreightRecordSchema,
  rowId: (row): string => row.id,
  defaultSize: FREIGHT_PORTS.length,
  maxSize: FREIGHT_PORTS.length,
  columns: [
    { id: "origin", header: "Origin", renderer: "text", pin: "left" },
    {
      id: "lanes",
      header: "Destination",
      renderer: "bar",
      variant: "split",
      format: { type: "number" },
      repeat: "FREIGHT_DESTINATIONS",
    },
    { id: "totalHeadhaul", header: "Headhaul", renderer: "heatmap", format: { type: "number" }, aggregation: "sum" },
    { id: "totalBackhaul", header: "Backhaul", renderer: "heatmap", format: { type: "number" }, aggregation: "sum" },
    { id: "imbalance", header: "Imbalance", renderer: "percentage", format: { type: "percentage" } },
  ],
  generate,
  kpis,
});
