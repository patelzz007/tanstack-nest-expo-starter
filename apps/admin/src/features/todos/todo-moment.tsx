import { useIsClient } from "@repo/ui/hooks/use-is-client";
import type { JSX } from "react";

/** Makes the format of the moments in the table. The language is fixed, so that the server and the browser agree. */
function createFormat(timeZone: string | undefined): Intl.DateTimeFormat {
  return new Intl.DateTimeFormat("en", {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
    timeZone,
  });
}

/**
 * When something happened, in the visitor's time zone. The server does not know that zone, so the first HTML has the
 * moment in UTC, and the browser corrects it as soon as the page works.
 */
export function TodoMoment({ epochMs }: { readonly epochMs: number }): JSX.Element {
  const isClient = useIsClient();

  return (
    <time dateTime={new Date(epochMs).toISOString()} className="whitespace-nowrap tabular-nums">
      {createFormat(isClient ? undefined : "UTC").format(epochMs)}
    </time>
  );
}
