import { Button } from "@repo/ui/components/button";
import { XIcon } from "lucide-react";
import * as React from "react";

export function Button24Example(): React.JSX.Element {
  return (
    <Button size="icon-xs" variant="outline" aria-label="Close">
      <XIcon aria-hidden="true" />
    </Button>
  );
}
