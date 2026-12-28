import { Button } from "@repo/ui/components/button";
import * as React from "react";

export function ButtonDo1Example(): React.JSX.Element {
  return (
    <div className="flex gap-2">
      <Button variant="outline">Cancel</Button>
      <Button>Save</Button>
    </div>
  );
}
