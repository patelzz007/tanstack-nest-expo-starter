import { Button } from "@repo/ui/components/button";
import { Spinner } from "@repo/ui/components/spinner";
import * as React from "react";

export function ButtonDont4Example(): React.JSX.Element {
  return (
    <div className="flex items-center gap-2">
      <Button>Save</Button>
      <Spinner aria-label="Saving" />
    </div>
  );
}
