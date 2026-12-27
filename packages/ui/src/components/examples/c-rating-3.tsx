import { Rating } from "@repo/ui/components/rating";
import type { ReactElement } from "react";

export function Pattern(): ReactElement {
  return <Rating rating={4.5} showValue={true} />;
}
