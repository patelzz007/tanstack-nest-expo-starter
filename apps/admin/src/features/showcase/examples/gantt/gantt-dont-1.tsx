import * as React from "react";

import { GuidelineGantt } from "@/features/showcase/examples/gantt/gantt-guideline-sample";

export function GanttDont1Example(): React.JSX.Element {
  return <GuidelineGantt scale="year" grouped />;
}
