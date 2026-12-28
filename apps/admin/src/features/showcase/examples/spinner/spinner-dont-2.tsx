import { Button } from "@repo/ui/components/button";
import { Spinner } from "@repo/ui/components/spinner";
import * as React from "react";

export function SpinnerDont2Example(): React.JSX.Element {
  return (
    <Button>
      <Spinner aria-hidden="true" />
      Saving…
    </Button>
  );
}
