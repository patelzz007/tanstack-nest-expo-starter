import { RelativeTime } from "@repo/ui/components/relative-time";
import { useIsClient } from "@repo/ui/hooks/use-is-client";
import type { JSX } from "react";

/**
 * How long ago something happened, with the moment itself as the tooltip. The server knows neither the time nor the zone
 * of the visitor, so the first HTML has the moment in UTC.
 */
export function TimeAgo({ epochMs }: { readonly epochMs: number }): JSX.Element {
  const isClient = useIsClient();
  const timeZone = isClient ? new Intl.DateTimeFormat().resolvedOptions().timeZone : "UTC";

  return <RelativeTime epochMs={epochMs} region={{ locale: "en", timeZone }} className="whitespace-nowrap" />;
}
