import { IconTile } from "@repo/ui/components/icon-tile";
import { StarIcon } from "lucide-react";
import type { JSX } from "react";

// The `soft` variant derives every fill and border from currentColor, so one
// text color class retints the whole tile. An empty class keeps the brand
// tone's primary. The tones pair a readable light-mode foreground with the
// brighter dark-mode token, matching the ReUI badge light variants.
const tones = [
  "",
  "text-info-foreground dark:text-info",
  "text-success-foreground dark:text-success",
  "text-warning-foreground dark:text-warning",
  "text-destructive-foreground dark:text-destructive",
];

export function Pattern(): JSX.Element {
  return (
    <div className="flex items-center justify-center gap-4">
      {tones.map((tone) => (
        <IconTile key={tone || "primary"} variant="soft" tone="brand" className={tone} aria-hidden="true">
          <StarIcon />
        </IconTile>
      ))}
    </div>
  );
}
