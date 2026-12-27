import { Button } from "@repo/ui/components/button";
import type { ReactElement } from "react";

export function Pattern(): ReactElement {
  return (
    <Button render={<a href="/" />} nativeButton={false}>
      Back to Home
    </Button>
  );
}
