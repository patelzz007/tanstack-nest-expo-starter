import { Badge } from "@repo/ui/components/badge";
import { Marker, MarkerContent } from "@repo/ui/components/marker";
import * as React from "react";

export function MarkerDo2Example(): React.JSX.Element {
  return (
    <Marker className="w-full max-w-sm">
      <MarkerContent className="flex items-center gap-2">
        Ran the test suite
        <Badge variant="destructive-light">2 failed</Badge>
      </MarkerContent>
    </Marker>
  );
}
