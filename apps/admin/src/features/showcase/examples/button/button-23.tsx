import { Button } from "@repo/ui/components/button";
import { CircleAlertIcon } from "lucide-react";
import * as React from "react";

export function Button23Example(): React.JSX.Element {
  return (
    <Button variant="destructive">
      Confirm Removal
      <CircleAlertIcon aria-hidden="true" />
    </Button>
  );
}
