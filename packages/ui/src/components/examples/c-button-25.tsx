import { Button } from "@repo/ui/components/button";
import { BellIcon } from "lucide-react";
import type { ReactElement } from "react";

export function Pattern(): ReactElement {
  return (
    <Button size="icon-sm" variant="ghost" aria-label="Notifications">
      <BellIcon aria-hidden="true" />
    </Button>
  );
}
