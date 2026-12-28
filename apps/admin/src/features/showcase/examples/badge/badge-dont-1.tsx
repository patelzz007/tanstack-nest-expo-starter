import { Badge } from "@repo/ui/components/badge";
import * as React from "react";

export function BadgeDont1Example(): React.JSX.Element {
  return (
    <div className="flex gap-2">
      <Badge variant="destructive-light">Paid</Badge>
      <Badge variant="success-light">Overdue</Badge>
    </div>
  );
}
