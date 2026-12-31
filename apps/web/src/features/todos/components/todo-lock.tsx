import { Lock } from "lucide-react";
import type { JSX } from "react";

import { LOCKED_REASON } from "../utils/locked-todos";

/** The lock in front of the title of a locked todo. */
export function TodoLock(): JSX.Element {
  return (
    <span role="img" aria-label="Locked" title={LOCKED_REASON} className="shrink-0 text-muted-foreground">
      <Lock aria-hidden="true" className="size-4" />
    </span>
  );
}
