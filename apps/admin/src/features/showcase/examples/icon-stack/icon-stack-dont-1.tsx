import { IconStack } from "@repo/ui/components/icon-stack";
import { InboxIcon } from "lucide-react";
import * as React from "react";

export function IconStackDont1Example(): React.JSX.Element {
  return (
    <IconStack aria-hidden="true">
      <InboxIcon className="size-4" />
    </IconStack>
  );
}
