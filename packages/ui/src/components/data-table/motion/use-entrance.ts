"use client";

// The entrance of a part that appears because the reader did something (a filter chip, the bulk bar): a short fade
// that plays once, as the part mounts. A part that is already there when the page hydrates never plays it, so a
// server-rendered table is drawn still; reduced motion never plays it (the class is behind `motion-safe:`).

import { useIsClient } from "@repo/ui/hooks/use-is-client";
import * as React from "react";

/** A fade in, with a hint of scale, for a small part such as a chip (150 ms). */
export const ENTRANCE_POP =
  "motion-safe:animate-in motion-safe:fade-in-0 motion-safe:zoom-in-95 motion-safe:duration-150 motion-safe:ease-(--ease-emphasized-enter)";

/** A fade in from just above, for a bar that opens above the table (150 ms). */
export const ENTRANCE_DROP =
  "motion-safe:animate-in motion-safe:fade-in-0 motion-safe:slide-in-from-top-1 motion-safe:duration-150 motion-safe:ease-(--ease-emphasized-enter)";

/**
 * `className` when this part mounted after hydration (it appeared because of something the reader did), or nothing
 * when it was drawn with the page. Decided once, as the part mounts, so a re-render never plays the entrance again.
 */
export function useEntrance(className: string): string {
  const client = useIsClient();
  const [entering] = React.useState(client);
  return entering ? className : "";
}
