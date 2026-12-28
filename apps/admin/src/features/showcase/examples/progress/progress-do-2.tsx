import { Progress, ProgressLabel, ProgressValue } from "@repo/ui/components/progress";
import * as React from "react";

export function ProgressDo2Example(): React.JSX.Element {
  return (
    <Progress value={100} className="w-full max-w-xs **:data-[slot=progress-indicator]:bg-success">
      <ProgressLabel>Backup complete</ProgressLabel>
      <ProgressValue />
    </Progress>
  );
}
