import * as React from "react";

import { GuidelineKanban } from "@/features/showcase/examples/kanban/kanban-guideline-sample";

export function KanbanDont1Example(): React.JSX.Element {
  return <GuidelineKanban named={false} grip />;
}
