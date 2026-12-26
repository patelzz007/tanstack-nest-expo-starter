import { Button } from "@repo/ui/components/button";
import { CloudDownloadIcon } from "lucide-react";
import type { ReactElement } from "react";

export function Pattern(): ReactElement {
  return (
    <Button>
      <CloudDownloadIcon aria-hidden="true" />
      Download
    </Button>
  );
}
