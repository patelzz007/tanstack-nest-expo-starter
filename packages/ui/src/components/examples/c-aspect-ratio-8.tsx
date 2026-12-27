import { AspectRatio } from "@repo/ui/components/aspect-ratio";
import type { ReactElement } from "react";

export function Pattern(): ReactElement {
  return (
    <div className="w-full max-w-md">
      <AspectRatio ratio={16 / 10} className="overflow-hidden rounded-xl border bg-muted">
        <img
          src="https://picsum.photos/1000/800?grayscale&random=8"
          alt="16:10"
          width={1000}
          height={800}
          className="h-full w-full object-cover"
        />
      </AspectRatio>
    </div>
  );
}
