import { Badge } from "@repo/ui/components/badge";
import { CheckIcon } from "lucide-react";
import * as React from "react";

export function Badge20Example(): React.JSX.Element {
  return (
    <Badge variant="outline">
      <CheckIcon />
      Badge
    </Badge>
  );
}
