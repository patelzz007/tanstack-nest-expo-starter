import { Button } from "@repo/ui/components/button";
import { CloudDownloadIcon } from "lucide-react";
import * as React from "react";

export function Button14Example(): React.JSX.Element {
  return (
    <Button>
      <CloudDownloadIcon aria-hidden="true" />
      Download
    </Button>
  );
}
