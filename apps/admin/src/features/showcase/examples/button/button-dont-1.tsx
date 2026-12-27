import { Button } from "@repo/ui/components/button";
import * as React from "react";

export function ButtonDont1Example(): React.JSX.Element {
  return (
    <div className="flex gap-2">
      <Button>Cancel</Button>
      <Button>Save</Button>
    </div>
  );
}
