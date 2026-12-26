import { Rating } from "@repo/ui/components/rating";
import type { ReactElement } from "react";

export function Pattern(): ReactElement {
  return (
    <div className="flex flex-col items-center gap-4">
      <Rating rating={4} size="sm" />
      <Rating rating={4} />
      <Rating rating={4} size="lg" />
    </div>
  );
}
