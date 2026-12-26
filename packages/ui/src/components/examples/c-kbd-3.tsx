import { Kbd, KbdGroup } from "@repo/ui/components/kbd";
import { ArrowLeftIcon, CircleDashedIcon } from "lucide-react";
import type { JSX } from "react";

export function Pattern(): JSX.Element {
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
