import { Toggle } from "@repo/ui/components/toggle";
import { Volume2Icon, VolumeOffIcon } from "lucide-react";
import * as React from "react";
import { useState } from "react";

export function Toggle14Example(): React.JSX.Element {
  const [muted, setMuted] = useState(false);

  return (
    <div className="flex items-center justify-center">
      <Toggle size="lg" variant="outline" aria-label="Toggle mute" pressed={muted} onPressedChange={setMuted}>
        {muted ? <VolumeOffIcon /> : <Volume2Icon />}
        {muted ? "Muted" : "Sound"}
      </Toggle>
    </div>
  );
}
