import { Button } from "@repo/ui/components/button";
import { Tooltip, TooltipContent, TooltipTrigger } from "@repo/ui/components/tooltip";
import { InfoIcon } from "lucide-react";
import * as React from "react";

export function TooltipDont1Example(): React.JSX.Element {
  return (
    <Tooltip>
      <TooltipTrigger render={<Button variant="outline" size="icon" aria-label="Info" />}>
        <InfoIcon aria-hidden="true" />
      </TooltipTrigger>
      <TooltipContent>Info</TooltipContent>
    </Tooltip>
  );
}
