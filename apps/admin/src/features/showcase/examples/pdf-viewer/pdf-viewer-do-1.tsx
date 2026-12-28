import { Button } from "@repo/ui/components/button";
import { FileTextIcon } from "lucide-react";
import * as React from "react";

export function PdfViewerDo1Example(): React.JSX.Element {
  return (
    <Button variant="outline">
      <FileTextIcon aria-hidden="true" />
      Open statement-june.pdf (2 pages, 84 KB)
    </Button>
  );
}
