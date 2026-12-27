import { Toggle } from "@repo/ui/components/toggle";
import { Tooltip, TooltipContent, TooltipTrigger } from "@repo/ui/components/tooltip";
import { PinIcon } from "lucide-react";
import * as React from "react";

export function Toggle12Example(): React.JSX.Element {
  return (
    <div className="flex items-center justify-center">
      <Tooltip>
        <TooltipTrigger render={<Toggle variant="outline" aria-label="Pin to sidebar" />}>
          <PinIcon />
        </TooltipTrigger>
        <TooltipContent>
          <p className="text-sm">Pin to sidebar</p>
        </TooltipContent>
      </Tooltip>
    </div>
  );
}
