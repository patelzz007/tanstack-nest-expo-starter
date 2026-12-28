import { Button } from "@repo/ui/components/button";
import type * as React from "react";

export function Button27Example(): React.JSX.Element {
  return (
    <Button render={<a href="/" />} nativeButton={false}>
      Back to Home
    </Button>
  );
}
