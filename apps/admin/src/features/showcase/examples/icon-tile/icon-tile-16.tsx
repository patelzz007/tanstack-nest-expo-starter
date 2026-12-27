import { IconTile, type IconTileTone } from "@repo/ui/components/icon-tile";
import { CircleCheckIcon } from "lucide-react";
import type * as React from "react";

// The `solid` variant is the tone as a full-strength fill with a contrasting glyph.
const tones: readonly IconTileTone[] = ["brand", "blue", "green", "yellow", "red"];

export function IconTile16Example(): React.JSX.Element {
  return (
    <div className="flex items-center justify-center gap-4">
      {tones.map((tone: IconTileTone): React.JSX.Element => (
        <IconTile key={tone} variant="solid" tone={tone} aria-hidden="true">
          <CircleCheckIcon />
        </IconTile>
      ))}
    </div>
  );
}
