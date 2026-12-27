import { Button } from "@repo/ui/components/button";
import { Spinner } from "@repo/ui/components/spinner";
import type { ReactElement } from "react";

export function Pattern(): ReactElement {
  return (
    <Button disabled>
      <Spinner aria-hidden="true" />
      Please wait
    </Button>
  );
}
