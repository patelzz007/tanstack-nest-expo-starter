import { Button } from "@repo/ui/components/button";
import { Tooltip, TooltipContent, TooltipTrigger } from "@repo/ui/components/tooltip";
import * as React from "react";

export function Tooltip12Example(): React.JSX.Element {
  return (
    <div className="flex items-center justify-center">
      <Tooltip>
        <TooltipTrigger className="cursor-not-allowed" render={<span />}>
          <Button variant="outline" disabled>
            Delete Project
          </Button>
        </TooltipTrigger>
        <TooltipContent>
          <p className="text-sm">You need admin access to delete projects</p>
        </TooltipContent>
      </Tooltip>
    </div>
  );
}
