import { Button } from "@repo/ui/components/button";
import { ChevronLeftIcon } from "lucide-react";
import type { ReactElement } from "react";

export function Pattern(): ReactElement {
  return (
    <Button variant="link" render={<a href="#" />} nativeButton={false}>
      <ChevronLeftIcon data-icon="inline-start" aria-hidden="true" />
      Go back
    </Button>
  );
}
