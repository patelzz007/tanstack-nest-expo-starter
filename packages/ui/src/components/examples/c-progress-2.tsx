import { Progress, ProgressLabel, ProgressValue } from "@repo/ui/components/progress";
import type { ReactElement } from "react";

export function Pattern(): ReactElement {
  return (
    <div className="mx-auto w-full max-w-xs">
      <Progress value={30} className="**:data-[slot=progress-track]:h-1">
        <ProgressLabel>Small progress</ProgressLabel>
        <ProgressValue />
      </Progress>
    </div>
  );
}
