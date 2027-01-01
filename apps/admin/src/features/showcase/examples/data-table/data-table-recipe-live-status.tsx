import { analyticsCell, DataTable, sorting, type DataTableColumnDef } from "@repo/ui/components/data-table";
import { cellRenderer, type CellRendererSpec } from "@repo/ui/components/data-table-cells/data-table-cells";
import { Label } from "@repo/ui/components/label";
import { Switch } from "@repo/ui/components/switch";
import * as React from "react";

import { DataTableFrame } from "./data-table-frame";

type Health = "up" | "degraded" | "down";

/** One service's latest probe. */
interface ServiceProbe {
  readonly id: string;
  readonly name: string;
  readonly region: string;
  readonly latencyMs: number;
  readonly health: Health;
  /** How many probes this service has had; it climbs with every tick. */
  readonly checks: number;
}

export const INITIAL_PROBES: readonly ServiceProbe[] = [
  { id: "api", name: "Public API", region: "ap-southeast-1", latencyMs: 84, health: "up", checks: 0 },
  { id: "auth", name: "Auth", region: "ap-southeast-1", latencyMs: 61, health: "up", checks: 0 },
  { id: "payments", name: "Payments", region: "ap-southeast-1", latencyMs: 212, health: "degraded", checks: 0 },
  { id: "search", name: "Search", region: "eu-west-1", latencyMs: 140, health: "up", checks: 0 },
  { id: "webhooks", name: "Webhooks", region: "us-east-1", latencyMs: 98, health: "up", checks: 0 },
];

/** Above this latency a service is degraded; above the second, down. */
const DEGRADED_ABOVE_MS = 200;
const DOWN_ABOVE_MS = 450;
/** Each tick moves latency by a step in this range, either way, so the sample wanders without running off. */
const LATENCY_SWING_MS = 60;
const LATENCY_FLOOR_MS = 30;
const LATENCY_CEILING_MS = 520;
/** How often the sample probes. */
export const PROBE_INTERVAL_MS = 2000;
/** A deterministic wobble: a prime stride over the swing, so the numbers look live but tests can predict them. */
const WOBBLE_STRIDE = 37;
const WOBBLE_HALF = LATENCY_SWING_MS / 2;

/** The health a latency means. */
export function healthFor(latencyMs: number): Health {
  if (latencyMs > DOWN_ABOVE_MS) {
    return "down";
  }
  return latencyMs > DEGRADED_ABOVE_MS ? "degraded" : "up";
}

/** The next probe for every service: a new latency, the health it means, and one more check. A pure step, so it is testable. */
export function nextProbes(probes: readonly ServiceProbe[], tick: number): ServiceProbe[] {
  return probes.map((probe, index): ServiceProbe => {
    const wobble = ((tick * WOBBLE_STRIDE + index * WOBBLE_STRIDE * WOBBLE_STRIDE) % LATENCY_SWING_MS) - WOBBLE_HALF;
    const latencyMs = Math.min(LATENCY_CEILING_MS, Math.max(LATENCY_FLOOR_MS, probe.latencyMs + wobble));
    return { ...probe, latencyMs, health: healthFor(latencyMs), checks: probe.checks + 1 };
  });
}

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

/** Sorting by a header, which keeps re-sorting as the numbers move. At module scope: the list is read once. */
const FEATURES = [sorting()];

/**
 * Recipe: live status. A timer replaces the rows every two seconds with new immutable objects; the table's memoised
 * rows still redraw, because each changed row is a new object. Pausing stops the timer, and sorting by latency keeps
 * re-sorting as the numbers move.
 */
export function DataTableRecipeLiveStatus(): React.JSX.Element {
  const [probes, setProbes] = React.useState<readonly ServiceProbe[]>(INITIAL_PROBES);
  const [isLive, setIsLive] = React.useState(true);
  const tickRef = React.useRef(0);
  const liveSwitchId = React.useId();

  React.useEffect((): (() => void) | undefined => {
    if (!isLive) {
      return undefined;
    }
    const timer = window.setInterval((): void => {
      tickRef.current += 1;
      const tick = tickRef.current;
      setProbes((current) => nextProbes(current, tick));
    }, PROBE_INTERVAL_MS);
    return (): void => {
      window.clearInterval(timer);
    };
  }, [isLive]);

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
      <DataTable data={probes} columns={COLUMNS} getRowId={getProbeId} aria-label="Service status" features={FEATURES} />
    </DataTableFrame>
  );
}
