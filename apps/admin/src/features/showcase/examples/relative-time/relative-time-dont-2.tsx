import { PLATFORM_DISPLAY_REGION } from "@repo/ui-kit-logic";
import { RelativeTime } from "@repo/ui/components/relative-time";
import * as React from "react";

import { useSampleNow } from "@/features/showcase/examples/sample-clock";

const FIVE_MINUTES_MS = 5 * 60 * 1000;

export function RelativeTimeDont2Example(): React.JSX.Element {
  const now = useSampleNow();
  return <RelativeTime epochMs={now - FIVE_MINUTES_MS} region={PLATFORM_DISPLAY_REGION} aria-label="Recently" />;
}
