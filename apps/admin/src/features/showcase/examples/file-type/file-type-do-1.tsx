import { FileType, getFileType } from "@repo/ui/components/file-type";
import * as React from "react";

export function FileTypeDo1Example(): React.JSX.Element {
  return <FileType type={getFileType("quarterly-report.xlsx")} />;
}
