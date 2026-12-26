import { AspectRatio } from "@repo/ui/components/aspect-ratio";
import type { ReactElement } from "react";

export function Pattern(): ReactElement {
  return (
    <div className="w-full max-w-xs">
      <AspectRatio ratio={9 / 16} className="overflow-hidden rounded-xl border bg-muted">
        <img
          src="https://picsum.photos/1000/800?grayscale&random=5"
          alt="9:16"
          width={1000}
          height={800}
          className="h-full w-full object-cover"
        />
      </AspectRatio>
    </div>
  );
}
