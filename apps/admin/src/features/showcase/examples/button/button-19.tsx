import { Button } from "@repo/ui/components/button";
import { Settings2Icon } from "lucide-react";
import * as React from "react";

export function Button19Example(): React.JSX.Element {
  return (
    <Button variant="outline">
      Options
      <Settings2Icon aria-hidden="true" />
    </Button>
  );
}
