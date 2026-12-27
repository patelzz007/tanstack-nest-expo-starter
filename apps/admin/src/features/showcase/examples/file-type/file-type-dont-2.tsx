import { FileType } from "@repo/ui/components/file-type";
import * as React from "react";

export function FileTypeDont2Example(): React.JSX.Element {
  return <FileType type="xlsx" className="[&_svg]:text-destructive" />;
}
