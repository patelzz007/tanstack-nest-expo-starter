import { Button } from "@repo/ui/components/button";
import { HelpCircleIcon } from "lucide-react";
import * as React from "react";

export function Button28Example(): React.JSX.Element {
  return (
    <Button variant="link">
      <HelpCircleIcon aria-hidden="true" />
      Help Center
    </Button>
  );
}
