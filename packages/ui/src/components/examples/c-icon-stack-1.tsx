import { IconStack } from "@repo/ui/components/icon-stack";
import { LayersIcon } from "lucide-react";
import type { JSX } from "react";

export function Pattern(): JSX.Element {
  return (
    <div className="flex items-center justify-center">
      <IconStack aria-hidden="true">
        <LayersIcon className="size-4" />
      </IconStack>
    </div>
  );
}
