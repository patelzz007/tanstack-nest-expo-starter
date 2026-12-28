import * as React from "react";

import { GuidelineSortable } from "@/features/showcase/examples/sortable/sortable-guideline-sample";

export function SortableDont1Example(): React.JSX.Element {
  return <GuidelineSortable named={false} roomyGrip />;
}
