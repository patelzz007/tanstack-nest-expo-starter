import { type ObservationRow, ObservationRowSchema } from "@repo/contracts/showcase";
import { analyticsCell, DataTable, sorting, type DataTableColumnDef, type GridState } from "@repo/ui/components/data-table";
import {
  cellRenderer,
  StatusCell,
  type CellRendererSpec,
  type StatusCellConfig,
} from "@repo/ui/components/data-table-cells/data-table-cells";
import { ToggleGroup, ToggleGroupItem } from "@repo/ui/components/toggle-group";
import { cn } from "@repo/ui/lib/utils";
import * as React from "react";
import { z } from "zod";

import { useShowcaseDatasetSource } from "@/features/showcase/application/showcase-dataset-source";

import { DataTableFrame } from "./data-table-frame";
import { normalizeToScale } from "./data-table-recipe-helpers";

/**
 * One series: its expected band (from history), what was observed, and how far outside the band that is (`deviation`,
 * kept with the row so the API sorts by it). The API's `observations-operations` and `observations-finance`.
 */
type Observation = ObservationRow;

/** How many series each data set holds: all of them fit on one page, as the table has no pager. */
const SERIES_COUNT = 4;

/** Every series in one read. */
const EVERY_SERIES: Partial<GridState> = { pagination: { kind: "offset", pageIndex: 0, pageSize: SERIES_COUNT } };

export type AnomalyLevel = "above" | "below" | "normal";

/** Where an observation sits against its expected band. */
export function anomalyOf(observation: Observation): AnomalyLevel {
  if (observation.observed > observation.expectedHigh) {
    return "above";
  }
  return observation.observed < observation.expectedLow ? "below" : "normal";
}

/** How far outside the band the observation is, as a multiple of the band's width (0 inside it). */
export function deviationOf(observation: Observation): number {
  const width = Math.max(observation.expectedHigh - observation.expectedLow, Number.EPSILON);
  if (observation.observed > observation.expectedHigh) {
    return (observation.observed - observation.expectedHigh) / width;
  }
  return observation.observed < observation.expectedLow ? (observation.expectedLow - observation.observed) / width : 0;
}

/** The scale a range bar is drawn on: the band with half its width of margin either side, stretched to fit the observation. */
function scaleOf(observation: Observation): { readonly min: number; readonly max: number } {
  const margin = (observation.expectedHigh - observation.expectedLow) / 2;
  return {
    min: Math.min(observation.expectedLow - margin, observation.observed),
    max: Math.max(observation.expectedHigh + margin, observation.observed),
  };
}

const PERCENT = 100;
const number = new Intl.NumberFormat("en-MY", { maximumFractionDigits: 1 });

/** The words of a range bar, so the band and the dot are never only a picture. */
export function rangeBarName(observation: Observation): string {
  const { expectedLow, expectedHigh, observed } = observation;
  return `Expected ${number.format(expectedLow)} to ${number.format(expectedHigh)}, observed ${number.format(observed)}`;
}

/**
 * The expected band as a shaded bar and today's value as a dot, red outside the band. Drawn by the recipe: each row has
 * its own band, which no kit renderer takes (the bullet bar's bands are the column's). It is one image with a name.
 */
function RangeBar({ observation }: { readonly observation: Observation }): React.JSX.Element {
  const { min, max } = scaleOf(observation);
  const low = normalizeToScale(observation.expectedLow, min, max) * PERCENT;
  const high = normalizeToScale(observation.expectedHigh, min, max) * PERCENT;
  const mark = normalizeToScale(observation.observed, min, max) * PERCENT;
  const level = anomalyOf(observation);
  return (
    <div role="img" aria-label={rangeBarName(observation)} className="relative h-4 w-full min-w-32">
      <div className="absolute inset-x-0 top-1/2 h-px bg-border" />
      <div
        className="absolute top-1/2 h-2 -translate-y-1/2 rounded-sm bg-primary/20"
        style={{ insetInlineStart: `${String(low)}%`, width: `${String(high - low)}%` }}
      />
      <div
        className={cn(
          "absolute top-1/2 size-3 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-background rtl:translate-x-1/2",
          level === "normal" ? "bg-primary" : "bg-destructive",
        )}
        style={{ insetInlineStart: `${String(mark)}%` }}
      />
    </div>
  );
}

/** The level as a status pill, with words. */
const LEVEL_CONFIG: StatusCellConfig = {
  options: [
    { value: "above", label: "Above range", tone: "danger" },
    { value: "below", label: "Below range", tone: "warning" },
    { value: "normal", label: "Normal", tone: "success" },
  ],
};

const OBSERVED: CellRendererSpec<Observation> = cellRenderer<Observation, "number">("number", {
  format: { maximumFractionDigits: 1 },
});

/** An observation's id. */
function getObservationId(observation: Observation): string {
  return observation.id;
}

const COLUMNS: readonly DataTableColumnDef<Observation>[] = [
  { accessorKey: "series", header: "Series", size: 200 },
  {
    id: "range",
    header: "Expected range and observed",
    size: 240,
    enableSorting: false,
    accessorFn: rangeBarName,
    cell: ({ row }): React.JSX.Element => <RangeBar observation={row.original} />,
  },
  { accessorKey: "observed", header: "Observed", size: 110, cell: analyticsCell(OBSERVED), meta: { align: "end" } },
  {
    accessorKey: "deviation",
    header: "Status",
    size: 140,
    // Sorting by status puts the furthest outside its band first when descending: the API sorts by the stored deviation.
    sortDescFirst: true,
    cell: ({ row }): React.JSX.Element => <StatusCell row={row.original} value={anomalyOf(row.original)} config={LEVEL_CONFIG} />,
  },
];

/** Sorting by a header. At module scope: the table reads its feature list once. */
const FEATURES = [sorting()];

const dataSetSchema = z.enum(["operations", "finance"]);
type DataSet = z.output<typeof dataSetSchema>;
/** Each data set's name and the API's dataset of its series. */
const DATA_SETS: Readonly<Record<DataSet, { readonly label: string; readonly datasetId: string }>> = {
  operations: { label: "Operations", datasetId: "observations-operations" },
  finance: { label: "Finance", datasetId: "observations-finance" },
};

/** One data set's series, read from the API: its own table, so a switch starts it afresh. */
function ObservationsTable({ dataSet }: { readonly dataSet: DataSet }): React.JSX.Element {
  const source = useShowcaseDatasetSource(DATA_SETS[dataSet].datasetId, ObservationRowSchema);
  return (
    <DataTable
      source={source}
      columns={COLUMNS}
      getRowId={getObservationId}
      aria-label="Today against the usual range"
      features={FEATURES}
      initialState={EVERY_SERIES}
    />
  );
}

/**
 * Recipe: anomaly investigation. Each series shows its expected band from history as a shaded bar and today's value
 * as a dot (red outside the band). Sort Status to see the furthest outliers first. The finance variant is the same
 * recipe over another data set, picked in the heading.
 */
export function DataTableRecipeAnomalyInvestigation(): React.JSX.Element {
  const [dataSet, setDataSet] = React.useState<DataSet>("operations");
  const handleDataSetChange = React.useCallback((values: string[]): void => {
    const next = dataSetSchema.safeParse(values.at(0));
    if (next.success) {
      setDataSet(next.data);
    }
  }, []);

  return (
    <DataTableFrame
      title="Today against the usual range"
      actions={
        <ToggleGroup variant="outline" size="sm" value={[dataSet]} onValueChange={handleDataSetChange} aria-label="Data set">
          {dataSetSchema.options.map((option) => (
            <ToggleGroupItem key={option} value={option}>
              {DATA_SETS[option].label}
            </ToggleGroupItem>
          ))}
        </ToggleGroup>
      }
    >
      <ObservationsTable key={dataSet} dataSet={dataSet} />
    </DataTableFrame>
  );
}
