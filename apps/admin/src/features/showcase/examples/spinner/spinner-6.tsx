import { Button } from "@repo/ui/components/button";
import { Spinner } from "@repo/ui/components/spinner";
import * as React from "react";

export function Spinner6Example(): React.JSX.Element {
  return (
    <div className="flex items-center justify-center gap-3">
      <Button disabled>
        <Spinner />
        Saving...
      </Button>
      <Button variant="outline" disabled>
        <Spinner />
        Loading
      </Button>
      <Button variant="secondary" disabled>
        <Spinner />
        Processing
      </Button>
    </div>
  );
}
