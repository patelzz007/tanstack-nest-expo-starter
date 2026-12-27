import { AspectRatio } from "@repo/ui/components/aspect-ratio";
import * as React from "react";

import {
  SAMPLE_PHOTO_HEIGHT,
  SAMPLE_PHOTO_WIDTH,
  SAMPLE_PHOTOS,
} from "@/features/showcase/examples/aspect-ratio/aspect-ratio-sample";

export function AspectRatioDont2Example(): React.JSX.Element {
  return (
    <div className="w-full max-w-md">
      <AspectRatio ratio={9 / 16} className="overflow-hidden rounded-xl border bg-muted">
        <img
          src={SAMPLE_PHOTOS.gradient}
          alt="A story in a 9:16 frame"
          width={SAMPLE_PHOTO_WIDTH}
          height={SAMPLE_PHOTO_HEIGHT}
          className="h-full w-full object-cover"
        />
      </AspectRatio>
    </div>
  );
}
