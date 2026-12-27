import { Marker, MarkerContent } from "@repo/ui/components/marker";
import * as React from "react";

export function MarkerDont1Example(): React.JSX.Element {
  return (
    <Marker className="w-full max-w-sm">
      <MarkerContent>Ran this one</MarkerContent>
    </Marker>
  );
}
