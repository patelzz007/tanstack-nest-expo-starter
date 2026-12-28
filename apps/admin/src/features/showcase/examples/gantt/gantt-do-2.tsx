import * as React from "react";

import { GuidelineGantt } from "@/features/showcase/examples/gantt/gantt-guideline-sample";

export function GanttDo2Example(): React.JSX.Element {
  return <GuidelineGantt scale="week" grouped />;
}
