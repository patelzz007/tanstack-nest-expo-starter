import { type IntegrationRow, IntegrationRowSchema } from "@repo/contracts/showcase";
import { Badge } from "@repo/ui/components/badge";
import {
  DataTable,
  rowActions,
  type DataTableColumnDef,
  type GridState,
  type GridCommandPort,
  type GridCommandResult,
  type GridRowActionCommand,
} from "@repo/ui/components/data-table";
import { RefreshCw, Send, Trash2, type LucideIcon } from "lucide-react";
import { useAnimate, useReducedMotion, type DOMKeyframesDefinition } from "motion/react";
import * as React from "react";

import { useShowcaseDatasetSource } from "@/features/showcase/application/showcase-dataset-source";

import { DataTableFrame } from "./data-table-frame";
// ── Animated icons ─────────────────────────────────────────────────────────

/** One icon's hover motion: the keyframes it plays, and for how long. */
interface IconMotion {
  readonly keyframes: DOMKeyframesDefinition;
  readonly durationSeconds: number;
}

/** Sync turns half a turn, Send flies up and right and comes back, Delete shakes. */
export const ICON_MOTIONS: Readonly<Record<"sync" | "send" | "delete", IconMotion>> = {
  sync: { keyframes: { rotate: [0, 180] }, durationSeconds: 0.5 },
  send: { keyframes: { x: [0, 3, 0], y: [0, -3, 0] }, durationSeconds: 0.4 },
  delete: { keyframes: { rotate: [0, -12, 10, -6, 0] }, durationSeconds: 0.45 },
};

const EASE_OUT: [number, number, number, number] = [0.22, 1, 0.36, 1];

interface AnimatedIconProps {
  readonly icon: LucideIcon;
  readonly motion: IconMotion;
}

/**
 * An icon that plays its motion when the control holding it is hovered or focused, so the whole button (not only the
 * glyph) is the target. It stands still when the reader asks for reduced motion.
 */
export function AnimatedIcon({ icon: Icon, motion }: AnimatedIconProps): React.JSX.Element {
  const [scope, animate] = useAnimate<HTMLSpanElement>();
  const prefersReducedMotion = useReducedMotion() === true;

  React.useEffect((): (() => void) | undefined => {
    const control = scope.current.closest("button, [role='menuitem']");
    if (control === null || prefersReducedMotion) {
      return undefined;
    }
    const play = (): void => {
      void animate(scope.current, motion.keyframes, { duration: motion.durationSeconds, ease: EASE_OUT });
    };
    control.addEventListener("pointerenter", play);
    control.addEventListener("focus", play);
    return (): void => {
      control.removeEventListener("pointerenter", play);
      control.removeEventListener("focus", play);
    };
  }, [animate, motion, prefersReducedMotion, scope]);

  return (
    <span ref={scope} className="inline-flex" aria-hidden="true">
      <Icon className="size-4" />
    </span>
  );
}

// ── Data ───────────────────────────────────────────────────────────────────

/** One connected integration: the API's `integrations` dataset. */
type Integration = IntegrationRow;

/** The API's dataset of the recipe's 4 rows. */
const INTEGRATIONS_DATASET = "integrations";
/** How many rows it holds: all of them fit on one page, as the table has no pager. */
const INTEGRATION_COUNT = 4;

/** How long a pretend sync takes. */
export const SYNC_DURATION_MS = 1200;

/**
 * A pretend integration server for the row menu's commands. Sync takes a moment; the billing provider refuses its
 * first sync, so the table's "Try again" can be seen, and accepts every one after. The other actions apply at once.
 */
export function createSyncPort(): GridCommandPort<GridRowActionCommand> {
  const attempts = new Map<string, number>();
  return {
    execute: (command: GridRowActionCommand): Promise<GridCommandResult> => {
      if (command.actionId !== "sync") {
        return Promise.resolve({ kind: "applied", commandId: command.commandId });
      }
      const attempt = (attempts.get(command.rowId) ?? 0) + 1;
      attempts.set(command.rowId, attempt);
      return new Promise((resolve): void => {
        window.setTimeout((): void => {
          resolve(
            command.rowId === "billing" && attempt === 1
              ? { kind: "rejected", commandId: command.commandId, reason: "The billing provider did not answer", issues: [] }
              : { kind: "applied", commandId: command.commandId },
          );
        }, SYNC_DURATION_MS);
      });
    },
  };
}

/**
 * The row menu: Sync, Send test event and Disconnect, each with an icon that moves when its item is hovered or
 * focused. Every action goes to the port. At module scope: the table reads its feature list once.
 */
const FEATURES = [
  rowActions({
    port: createSyncPort(),
    rowLabel: (row): string => row.getValue<string>("name"),
    actions: [
      { id: "sync", label: "Sync", icon: <AnimatedIcon icon={RefreshCw} motion={ICON_MOTIONS.sync} /> },
      { id: "send", label: "Send test event", icon: <AnimatedIcon icon={Send} motion={ICON_MOTIONS.send} /> },
      {
        id: "disconnect",
        label: "Disconnect",
        destructive: true,
        icon: <AnimatedIcon icon={Trash2} motion={ICON_MOTIONS.delete} />,
      },
    ],
  }),
];

const COLUMNS: readonly DataTableColumnDef<Integration>[] = [
  { accessorKey: "name", header: "Integration", size: 200 },
  {
    accessorKey: "events",
    header: "Events today",
    size: 130,
    cell: ({ row }): React.JSX.Element => <Badge variant="info-light">{row.original.events.toLocaleString("en-MY")}</Badge>,
  },
  { accessorKey: "lastSync", header: "Last sync", size: 150 },
];

/** A row's stable id. */
function getIntegrationId(integration: Integration): string {
  return integration.id;
}

/** Every row in one read. */
const EVERY_INTEGRATION: Partial<GridState> = { pagination: { kind: "offset", pageIndex: 0, pageSize: INTEGRATION_COUNT } };

/**
 * Recipe: row actions with animated icons. Each icon plays a short motion when its menu item is hovered or focused,
 * and stands still under reduced motion. Sync is a command the pretend server takes a moment over, so the table shows
 * it running and, when it is refused (the billing provider refuses once), its reason with "Try again". The icons come
 * from the recipe; the table only places them.
 */
export function DataTableRecipeAnimatedIcons(): React.JSX.Element {
  const source = useShowcaseDatasetSource(INTEGRATIONS_DATASET, IntegrationRowSchema);
  return (
    <DataTableFrame title="Integrations" description="Open a row's menu: each action's icon moves as you point at it.">
      <DataTable
        source={source}
        initialState={EVERY_INTEGRATION}
        columns={COLUMNS}
        getRowId={getIntegrationId}
        aria-label="Integrations"
        features={FEATURES}
      />
    </DataTableFrame>
  );
}
