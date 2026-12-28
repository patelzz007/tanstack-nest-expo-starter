import * as React from "react";

import { GuidelineKanban } from "@/features/showcase/examples/kanban/kanban-guideline-sample";

export function KanbanDont2Example(): React.JSX.Element {
  return <GuidelineKanban named grip={false} />;
}
