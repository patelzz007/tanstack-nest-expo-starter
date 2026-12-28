import { IconStack } from "@repo/ui/components/icon-stack";
import { CheckIcon } from "lucide-react";
import * as React from "react";

export function IconStack4Example(): React.JSX.Element {
  return (
    <div className="flex items-center justify-center">
      <IconStack aria-hidden="true" className="h-24 w-22 text-primary">
        <span className="flex size-8 items-center justify-center rounded-full border bg-background text-primary shadow-xs">
          <CheckIcon className="size-4" />
        </span>
      </IconStack>
    </div>
  );
}
