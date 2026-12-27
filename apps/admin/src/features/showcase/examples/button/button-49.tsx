import { Button } from "@repo/ui/components/button";
import { ChevronLeftIcon } from "lucide-react";
import type * as React from "react";

export function Button49Example(): React.JSX.Element {
  return (
    <Button variant="link" render={<a href="#component-button" />} nativeButton={false}>
      <ChevronLeftIcon data-icon="inline-start" aria-hidden="true" />
      Go back
    </Button>
  );
}
