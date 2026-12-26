import { Button } from "@repo/ui/components/button";
import { ChevronLeftIcon } from "lucide-react";
import type { ReactElement } from "react";

export function Pattern(): ReactElement {
  return (
    <Button variant="link" className="group/back-button" render={<a href="#" />} nativeButton={false}>
      <ChevronLeftIcon
        data-icon="inline-start"
        aria-hidden="true"
        className="transition-transform duration-200 group-hover/back-button:-translate-x-1"
      />
      Go back
    </Button>
  );
}
