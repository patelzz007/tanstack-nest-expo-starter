import { Spinner } from "@repo/ui/components/spinner";
import * as React from "react";

export function ProgressDont1Example(): React.JSX.Element {
  return (
    <div className="flex items-center gap-2 text-sm">
      <Spinner />
      Uploading photos…
    </div>
  );
}
