import { Button } from "@repo/ui/components/button";
import { BellIcon } from "lucide-react";
import * as React from "react";

export function Button25Example(): React.JSX.Element {
  return (
    <Button size="icon-sm" variant="ghost" aria-label="Notifications">
      <BellIcon aria-hidden="true" />
    </Button>
  );
}
