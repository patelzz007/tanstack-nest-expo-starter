import { IconStack } from "@repo/ui/components/icon-stack";
import { LayersIcon } from "lucide-react";
import * as React from "react";

export function IconStack1Example(): React.JSX.Element {
  return (
    <div className="flex items-center justify-center">
      <IconStack aria-hidden="true">
        <LayersIcon className="size-4" />
      </IconStack>
    </div>
  );
}
