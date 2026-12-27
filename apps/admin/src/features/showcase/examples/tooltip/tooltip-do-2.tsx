import { Button } from "@repo/ui/components/button";
import { Tooltip, TooltipContent, TooltipTrigger } from "@repo/ui/components/tooltip";
import * as React from "react";

export function TooltipDo2Example(): React.JSX.Element {
  return (
    <Tooltip>
      <TooltipTrigger render={<Button aria-disabled="true" />}>Publish</TooltipTrigger>
      <TooltipContent>Add a title before publishing</TooltipContent>
    </Tooltip>
  );
}
