import { Kbd, KbdGroup } from "@repo/ui/components/kbd";
import { ArrowLeftIcon, CircleDashedIcon } from "lucide-react";
import * as React from "react";

export function Kbd3Example(): React.JSX.Element {
  return (
    <div className="flex items-center justify-center">
      <KbdGroup>
        <Kbd>
          <ArrowLeftIcon />
          Left
        </Kbd>
        <Kbd>
          <CircleDashedIcon />
          Voice Enabled
        </Kbd>
      </KbdGroup>
    </div>
  );
}
