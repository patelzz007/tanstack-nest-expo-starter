import { Toggle } from "@repo/ui/components/toggle";
import { BoldIcon } from "lucide-react";
import * as React from "react";

export function ToggleDo1Example(): React.JSX.Element {
  return (
    <Toggle aria-label="Bold" defaultPressed>
      <BoldIcon aria-hidden="true" />
    </Toggle>
  );
}
