import { Badge } from "@repo/ui/components/badge";
import { FlagIcon } from "lucide-react";
import * as React from "react";

export function Badge25Example(): React.JSX.Element {
  return (
    <Badge variant="outline">
      <FlagIcon aria-hidden="true" />
      USA
    </Badge>
  );
}
