import { Button } from "@repo/ui/components/button";
import { FileTextIcon } from "lucide-react";
import * as React from "react";

export function PdfViewerDont1Example(): React.JSX.Element {
  return (
    <Button variant="outline">
      <FileTextIcon aria-hidden="true" />
      Open
    </Button>
  );
}
