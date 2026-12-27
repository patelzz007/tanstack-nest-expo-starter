import { Button } from "@repo/ui/components/button";
import { Spinner } from "@repo/ui/components/spinner";
import * as React from "react";

export function Button13Example(): React.JSX.Element {
  return (
    <Button disabled>
      <Spinner aria-hidden="true" />
      Please wait
    </Button>
  );
}
