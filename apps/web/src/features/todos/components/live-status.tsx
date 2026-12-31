import { StatusBadge, type StatusTone } from "@repo/ui/components/status-badge";
import type { JSX } from "react";

import type { LiveTodosStatus } from "../application/todo-queries";

const SIGNS: Readonly<Record<LiveTodosStatus, { readonly tone: StatusTone; readonly label: string }>> = {
  open: { tone: "success", label: "Live" },
  connecting: { tone: "muted", label: "Connecting…" },
  paused: { tone: "warning", label: "Offline" },
  failed: { tone: "danger", label: "Not live" },
  disabled: { tone: "muted", label: "Not live" },
};

/** Whether the list follows what others change. */
export function LiveStatus({ status }: { readonly status: LiveTodosStatus }): JSX.Element {
  const { tone, label } = SIGNS[status];

  return (
    <div role="status">
      <span className="sr-only">Live updates: </span>
      <StatusBadge tone={tone} size="xl">
        {label}
      </StatusBadge>
    </div>
  );
}
