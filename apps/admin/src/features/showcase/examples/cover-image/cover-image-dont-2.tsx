import { CoverImage } from "@repo/ui/components/cover-image";
import * as React from "react";

export function CoverImageDont2Example(): React.JSX.Element {
  return (
    <div className="w-full max-w-xs">
      <CoverImage src={null} alt="" className="rounded-lg" />
    </div>
  );
}
