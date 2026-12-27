import { Button } from "@repo/ui/components/button";
import { HelpCircleIcon } from "lucide-react";
import type { ReactElement } from "react";

export function Pattern(): ReactElement {
  return (
    <Button variant="link">
      <HelpCircleIcon aria-hidden="true" />
      Help Center
    </Button>
  );
}
