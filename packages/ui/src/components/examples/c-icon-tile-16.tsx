import { IconTile } from "@repo/ui/components/icon-tile";
import { CircleCheckIcon } from "lucide-react";
import type { JSX } from "react";

// The `solid` variant is a filled tone with a contrasting glyph. Override the
// fill with a `bg-*` class plus a readable text color. An empty class keeps the
// brand tone's primary.
const tones = ["", "bg-info text-white", "bg-success text-white", "bg-warning text-white", "bg-destructive text-white"];

export function Pattern(): JSX.Element {
  return (
    <div className="flex items-center justify-center gap-4">
      {tones.map((tone) => (
        <IconTile key={tone || "primary"} variant="solid" tone="brand" className={tone} aria-hidden="true">
          <CircleCheckIcon />
        </IconTile>
      ))}
    </div>
  );
}
