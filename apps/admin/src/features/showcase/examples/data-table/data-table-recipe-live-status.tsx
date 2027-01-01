import { type ServiceProbeRow, ServiceProbeRowSchema } from "@repo/contracts/showcase";
import { analyticsCell, DataTable, sorting, type DataTableColumnDef, type GridState } from "@repo/ui/components/data-table";
import { cellRenderer, type CellRendererSpec } from "@repo/ui/components/data-table-cells/data-table-cells";
import { Label } from "@repo/ui/components/label";
import { Switch } from "@repo/ui/components/switch";
import * as React from "react";

import { useShowcaseDatasetSource } from "@/features/showcase/application/showcase-dataset-source";
import { usePolledShowcaseSource } from "@/features/showcase/application/showcase-polled-source";

import { DataTableFrame } from "./data-table-frame";

/** One service's latest probe: the API's `service-probes` dataset. */
type ServiceProbe = ServiceProbeRow;

/** The API's dataset of the five services. */
const PROBES_DATASET = "service-probes";
const PROBE_COUNT = 5;

/** How often the board reads the probes again. */
export const PROBE_INTERVAL_MS = 2000;

/** Every service in one read (the table has no pager). */
const EVERY_SERVICE: Partial<GridState> = { pagination: { kind: "offset", pageIndex: 0, pageSize: PROBE_COUNT } };

/** The health as a status pill with words; the tone follows what it means. */
const HEALTH: CellRendererSpec<ServiceProbe> = cellRenderer<ServiceProbe, "status">("status", {
  options: [
    { value: "up", label: "Operational", tone: "success" },
    { value: "degraded", label: "Degraded", tone: "warning" },
    { value: "down", label: "Down", tone: "danger" },
  ],
});

const CHECKS: CellRendererSpec<ServiceProbe> = cellRenderer<ServiceProbe, "number">("number", {});

/** A probe's id: its service. */
function getProbeId(probe: ServiceProbe): string {
  return probe.id;
}

const COLUMNS: readonly DataTableColumnDef<ServiceProbe>[] = [
  { accessorKey: "name", header: "Service", size: 180 },
  {
    accessorKey: "region",
    header: "Region",
    size: 150,
    cell: ({ row }): React.JSX.Element => <span className="font-mono text-xs">{row.original.region}</span>,
  },
  { accessorKey: "health", header: "Status", size: 150, cell: analyticsCell(HEALTH) },
  {
    accessorKey: "latencyMs",
    header: "Latency",
    size: 110,
    cell: ({ row }): React.JSX.Element => <span className="tabular-nums">{row.original.latencyMs} ms</span>,
    meta: { align: "end" },
  },
  { accessorKey: "checks", header: "Checks", size: 90, cell: analyticsCell(CHECKS), meta: { align: "end" } },
];

/** Sorting by a header, which the API keeps to as the numbers move. At module scope: the list is read once. */
const FEATURES = [sorting()];

/**
 * Recipe: live status. The API holds each service's latest probe; while Live is on, the table reads its page again
 * every two seconds, in the background, through its watched read, so a change on the server shows without a reload and
 * a sort by latency stays the API's. Pausing stops the reads; the rows on screen stay.
 */
export function DataTableRecipeLiveStatus(): React.JSX.Element {
  const [isLive, setIsLive] = React.useState(true);
  const liveSwitchId = React.useId();
  const source = usePolledShowcaseSource(
    useShowcaseDatasetSource(PROBES_DATASET, ServiceProbeRowSchema),
    PROBE_INTERVAL_MS,
    isLive,
  );

  return (
    <DataTableFrame
      title="Service status"
      description="Probed every two seconds."
      actions={
        <div className="flex items-center gap-2">
          <Switch id={liveSwitchId} checked={isLive} onCheckedChange={setIsLive} />
          <Label htmlFor={liveSwitchId}>Live</Label>
        </div>
      }
    >
      <DataTable
        source={source}
        initialState={EVERY_SERVICE}
        columns={COLUMNS}
        getRowId={getProbeId}
        aria-label="Service status"
        features={FEATURES}
      />
    </DataTableFrame>
  );
}
