import { Button } from "@repo/ui/components/button";
import { ZapIcon } from "lucide-react";
import type { ReactElement } from "react";

export function Pattern(): ReactElement {
  return (
    <Button size="lg">
      <ZapIcon aria-hidden="true" />
      Upgrade Now
    </Button>
  );
}
