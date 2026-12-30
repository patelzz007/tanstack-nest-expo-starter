import type { SubscriptionStatus } from "@repo/query";
import { Badge, type BadgeTone } from "@repo/ui-native/components/badge";
import type { ReactElement } from "react";

const NOT_LIVE: LiveLook = { label: "Not live", tone: "warning" };

interface LiveLook {
  readonly label: string;
  readonly tone: BadgeTone;
}

const LOOKS: Readonly<Record<SubscriptionStatus, LiveLook>> = {
  open: { label: "Live", tone: "success" },
  connecting: { label: "Connecting…", tone: "neutral" },
  paused: { label: "Paused", tone: "neutral" },
  failed: NOT_LIVE,
  disabled: NOT_LIVE,
};

/** Whether changes that others make appear by themselves at the moment. */
export function LiveBadge({ status }: { readonly status: SubscriptionStatus }): ReactElement {
  const { label, tone } = LOOKS[status];

  return <Badge label={label} tone={tone} dot className="self-center" testID="live-badge" />;
}
