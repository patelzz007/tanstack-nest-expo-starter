import { Marker, MarkerContent } from "@repo/ui/components/marker";
import * as React from "react";

export function MarkerDont2Example(): React.JSX.Element {
  return (
    <Marker className="w-full max-w-sm">
      <MarkerContent className="text-destructive">Ran the test suite</MarkerContent>
    </Marker>
  );
}
