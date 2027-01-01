// ReUI Advanced scenario 12, Freight & Cargo Services (PRESETS.md §12): an origin × destination matrix of container
// lanes between ten ports. Each cell splits into the headhaul (origin to destination) and the backhaul (the way back),
// on one scale for the whole matrix, so lanes compare at a glance. The row totals are tinted by volume and feed the
// imbalance; a band of key figures sums the matrix. A port's side sheet lists every lane with its rate and transit.
//
// The plain table path (matrixPreset): the matrix needs its own header, the pinned origin column and the column window,
// which the analytics view does not draw. Tinting comes from the heatmap renderer, not conditionalFormatting().

import { FREIGHT_PORTS, type FreightRow, FreightRowSchema, SHOWCASE_CURRENCY } from "@repo/contracts/showcase";
import {
  analyticsCell,
  DataTable,
  matrixPreset,
  SIDE_SHEET_COLUMN_ID,
  sideSheet,
  sorting,
  type DataTableColumnDef,
  type DataTableFeature,
  type GridState,
} from "@repo/ui/components/data-table";
import { cellRenderer, CurrencyCell } from "@repo/ui/components/data-table-cells/data-table-cells";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@repo/ui/components/table";
import * as React from "react";

import {
  figureKey,
  type ShowcaseDatasetFigure,
  useShowcaseDatasetFigures,
  useShowcaseDatasetMeta,
  useShowcaseDatasetSource,
} from "@/features/showcase/application/showcase-dataset-source";
import { type ShowcaseColumnHint, showcaseColumnHintsOf, showcaseKpisOf } from "@/features/showcase/utils/showcase-presentation";

import { EVERY_ROW, kpiFigures, kpisFromFigures, SHOWCASE_LOCALE } from "./data-table-scenario-kit-16-30";
import { ScenarioKpiBand, withRecord } from "./data-table-scenario-parts";

/** The dataset the scenario reads: the ten origin ports, on the API. */
export const FREIGHT_DATASET = "freight-cargo-services";

/** One lane of the matrix: its volumes each way, its rate per TEU (sen) and its transit time. */
export interface FreightLane {
  readonly headhaul: number;
  readonly backhaul: number;
  readonly rate: number;
  readonly transitDays: number;
}

/** The lane from `row`'s port to `destination`, or `null` for the port itself. */
export function laneOf(row: FreightRow, destination: string): FreightLane | null {
  return row.lanes[destination] ?? null;
}

/** The TEU one way on the lane from `row`'s port to `destination`, or `null` for the port itself. */
export function laneTeu(row: FreightRow, destination: string, direction: "headhaul" | "backhaul"): number | null {
  const lane = laneOf(row, destination);
  return lane === null ? null : lane[direction];
}

/**
 * The shared scale of every lane cell, from the dataset's column hints: the busiest single direction of any lane,
 * rounded up to 500 TEU. The lanes sit in one field of each row, which the API cannot aggregate, so the dataset says.
 */
export function laneScaleFrom(hints: readonly ShowcaseColumnHint[]): number {
  const scale = hints.find((hint: ShowcaseColumnHint): boolean => hint.id === "lanes")?.max;
  if (scale === undefined) throw new Error("The freight dataset gives no scale for its lanes.");
  return scale;
}

/** The figures the totals' tint reads: the largest row total each way. */
export const TOTAL_SCALE_FIGURES: readonly ShowcaseDatasetFigure[] = [
  { field: "totalHeadhaul", aggregation: "max" },
  { field: "totalBackhaul", aggregation: "max" },
];

/** The largest row total either way, of the figures the API worked out: the top of the totals' tint, at least 1. */
export function totalScaleOf(figures: ReadonlyMap<string, number>): number {
  return Math.max(
    1,
    ...TOTAL_SCALE_FIGURES.flatMap((figure: ShowcaseDatasetFigure): number[] => {
      const value = figures.get(figureKey(figure));
      return value === undefined ? [] : [value];
    }),
  );
}

/** A port, as the destination columns name it. */
interface FreightPort {
  readonly id: string;
  readonly name: string;
}

/**
 * A destination's column: the lane's headhaul and backhaul split in one cell. It does not sort: the API sorts by the
 * dataset's fields, and a lane sits in the row's map of lanes, which no query names.
 */
function destinationColumn(port: FreightPort, laneScale: number): DataTableColumnDef<FreightRow> {
  return {
    id: port.id,
    accessorFn: (row: FreightRow): number | null => laneTeu(row, port.id, "headhaul"),
    header: port.name,
    size: 210,
    enableSorting: false,
    meta: { description: `TEU to ${port.name}, headhaul then backhaul` },
    cell: analyticsCell(
      cellRenderer<FreightRow, "bar">("bar", {
        variant: "split",
        max: laneScale,
        second: (row: FreightRow): number | null => laneTeu(row, port.id, "backhaul"),
        labels: { first: "Headhaul", second: "Backhaul" },
        tone: "info",
        secondTone: "neutral",
        format: { maximumFractionDigits: 0 },
      }),
    ),
  };
}

/** The columns on their scales: the origin, a lane per destination, the totals each way and the imbalance. */
export function freightColumns(laneScale: number, totalScale: number): DataTableColumnDef<FreightRow>[] {
  return [
    {
      accessorKey: "origin",
      header: "Origin",
      size: 170,
      cell: analyticsCell(
        cellRenderer<FreightRow, "avatar">("avatar", {
          shape: "square",
          descriptionFor: (row: FreightRow): string => row.country,
        }),
      ),
    },
    ...FREIGHT_PORTS.map((port: FreightPort): DataTableColumnDef<FreightRow> => destinationColumn(port, laneScale)),
    {
      accessorKey: "totalHeadhaul",
      header: "Headhaul",
      size: 120,
      meta: { align: "end", description: "TEU leaving the port on every lane" },
      cell: analyticsCell(
        cellRenderer<FreightRow, "heatmap">("heatmap", {
          max: totalScale,
          tone: "info",
          format: { maximumFractionDigits: 0 },
        }),
      ),
    },
    {
      accessorKey: "totalBackhaul",
      header: "Backhaul",
      size: 120,
      meta: { align: "end", description: "TEU coming back on every lane" },
      cell: analyticsCell(
        cellRenderer<FreightRow, "heatmap">("heatmap", {
          max: totalScale,
          tone: "neutral",
          format: { maximumFractionDigits: 0 },
        }),
      ),
    },
    {
      accessorKey: "imbalance",
      header: "Imbalance",
      size: 136,
      meta: { align: "end", description: "Headhaul less backhaul, as a share of the headhaul" },
      cell: analyticsCell(cellRenderer<FreightRow, "percentage">("percentage", { format: { maximumFractionDigits: 1 } })),
    },
  ];
}

/**
 * The origin pinned at the start, and the imbalance and the side sheet's open buttons at the end, the busiest origins
 * first. The open buttons are pinned because the column window mounts only the scrolling columns in view.
 */
const INITIAL_STATE: Partial<GridState> = {
  pagination: EVERY_ROW,
  columnPinning: { start: ["origin"], end: ["imbalance", SIDE_SHEET_COLUMN_ID] },
  sorting: [{ id: "totalHeadhaul", desc: true }],
};

/** TEU in the sheet's table, grouped by the sample locale. */
const TEU = new Intl.NumberFormat(SHOWCASE_LOCALE, { maximumFractionDigits: 0 });

/** A port's lanes, one row per destination, with the rate and transit time the matrix leaves out. */
function LaneSheet({ origin }: { readonly origin: FreightRow }): React.JSX.Element {
  const lanes = FREIGHT_PORTS.flatMap((port): { readonly name: string; readonly lane: FreightLane }[] => {
    const lane = laneOf(origin, port.id);
    return lane === null ? [] : [{ name: port.name, lane }];
  });
  return (
    <div className="flex flex-col gap-3">
      <p className="text-sm text-muted-foreground">
        {lanes.length} lanes from {origin.origin}, {origin.country}. Volumes in TEU; rates per TEU.
      </p>
      <Table aria-label={`Lanes from ${origin.origin}`}>
        <TableHeader>
          <TableRow>
            <TableHead scope="col">Destination</TableHead>
            <TableHead scope="col" className="text-end">
              Headhaul
            </TableHead>
            <TableHead scope="col" className="text-end">
              Backhaul
            </TableHead>
            <TableHead scope="col" className="text-end">
              Rate
            </TableHead>
            <TableHead scope="col" className="text-end">
              Transit
            </TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {lanes.map(({ name, lane }): React.JSX.Element => (
            <TableRow key={name}>
              <TableCell>{name}</TableCell>
              <TableCell className="text-end tabular-nums">{TEU.format(lane.headhaul)}</TableCell>
              <TableCell className="text-end tabular-nums">{TEU.format(lane.backhaul)}</TableCell>
              <TableCell className="text-end">
                <CurrencyCell row={lane} value={lane.rate} config={{ currency: SHOWCASE_CURRENCY }} />
              </TableCell>
              <TableCell className="text-end tabular-nums">
                {lane.transitDays} {lane.transitDays === 1 ? "day" : "days"}
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  );
}

/** The features. */
const FEATURES: readonly DataTableFeature[] = [
  // TODO(#51 engine): cellSelection({ mode: "single" }) — a focused lane cell lights up its origin row and destination
  // header (the focus path), and opens that one lane.
  sorting(),
  ...matrixPreset(),
  // TODO(#51 engine): detailPanel({ variant: "dialog" }) — the lane dialog; the origin's side sheet stands in for it.
  sideSheet({
    title: (row): string => `Lanes from ${row.getValue<string>("origin")}`,
    rowLabel: (row): string => row.getValue<string>("origin"),
    render: (row): React.ReactNode =>
      withRecord(FreightRowSchema, row, (origin: FreightRow): React.ReactNode => <LaneSheet origin={origin} />),
  }),
];

/**
 * Scenario 12. Read a lane cell as two bars on one scale: the headhaul to that destination above, the backhaul below.
 * Sort by the origin or a total; the origin stays pinned while the lanes scroll. "Open" at a row's end lists the
 * port's lanes with their rates and transit times.
 */
export function DataTableScenario12Example(): React.JSX.Element {
  // The API sorts and pages the origins and works out the key figures and the totals' scale over the current rows.
  const source = useShowcaseDatasetSource(FREIGHT_DATASET, FreightRowSchema);
  const meta = useShowcaseDatasetMeta(FREIGHT_DATASET);
  const kpis = showcaseKpisOf(meta.kpis);
  const figures = useShowcaseDatasetFigures(FREIGHT_DATASET, [...kpiFigures(kpis), ...TOTAL_SCALE_FIGURES]);
  const laneScale = laneScaleFrom(showcaseColumnHintsOf(meta.columns));
  const totalScale = totalScaleOf(figures);
  const columns = React.useMemo(
    (): DataTableColumnDef<FreightRow>[] => freightColumns(laneScale, totalScale),
    [laneScale, totalScale],
  );
  return (
    <div className="flex w-full flex-col gap-3">
      <ScenarioKpiBand label="Key figures of the lane matrix" kpis={kpisFromFigures(kpis, figures)} />
      <DataTable
        source={source}
        columns={columns}
        getRowId={(row: FreightRow): string => row.id}
        aria-label="Container lanes, origin by destination"
        features={FEATURES}
        initialState={INITIAL_STATE}
      />
    </div>
  );
}
