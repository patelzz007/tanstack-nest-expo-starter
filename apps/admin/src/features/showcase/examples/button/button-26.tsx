import { Button } from "@repo/ui/components/button";
import { PlayIcon } from "lucide-react";
import * as React from "react";

export function Button26Example(): React.JSX.Element {
  return (
    <Button size="icon-lg" aria-label="Play">
      <PlayIcon aria-hidden="true" />
    </Button>
  );
}
