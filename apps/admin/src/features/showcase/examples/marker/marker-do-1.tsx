import { Marker, MarkerContent } from "@repo/ui/components/marker";
import * as React from "react";

export function MarkerDo1Example(): React.JSX.Element {
  return (
    <Marker className="w-full max-w-sm">
      <MarkerContent>Ran the test suite: 1,401 passed</MarkerContent>
    </Marker>
  );
}
