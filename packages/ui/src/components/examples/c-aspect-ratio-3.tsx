import type { ReactElement } from "react"
import { AspectRatio } from "@repo/ui/components/aspect-ratio"

export function Pattern(): ReactElement {
  return (
    <div className="w-full max-w-xs">
      <AspectRatio
        ratio={1 / 1}
        className="bg-muted rounded-xl overflow-hidden border"
      >
        <img
          src="https://picsum.photos/1000/800?grayscale&random=3"
          alt="1:1"
          width={1000}
          height={800}
          className="h-full w-full object-cover"
        />
      </AspectRatio>
    </div>
  )
}