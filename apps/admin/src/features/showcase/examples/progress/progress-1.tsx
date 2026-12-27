import { Progress, ProgressLabel, ProgressValue } from "@repo/ui/components/progress";
import * as React from "react";

export function Progress1Example(): React.JSX.Element {
  return (
    <div className="mx-auto w-full max-w-xs">
      <Progress value={56}>
        <ProgressLabel>Upload progress</ProgressLabel>
        <ProgressValue />
      </Progress>
    </div>
  );
}
