import { Button } from "@repo/ui/components/button";
import { ZapIcon } from "lucide-react";
import * as React from "react";

export function Button30Example(): React.JSX.Element {
  return (
    <Button size="lg">
      <ZapIcon aria-hidden="true" />
      Upgrade Now
    </Button>
  );
}
