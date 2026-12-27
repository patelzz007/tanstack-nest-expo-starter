import { Button } from "@repo/ui/components/button";
import { Tooltip, TooltipContent, TooltipTrigger } from "@repo/ui/components/tooltip";
import { HistoryIcon } from "lucide-react";
import * as React from "react";

export function TooltipDo1Example(): React.JSX.Element {
  return (
    <Tooltip>
      <TooltipTrigger render={<Button variant="outline" size="icon" aria-label="Version history" />}>
        <HistoryIcon aria-hidden="true" />
      </TooltipTrigger>
      <TooltipContent>See and restore earlier versions</TooltipContent>
    </Tooltip>
  );
}
