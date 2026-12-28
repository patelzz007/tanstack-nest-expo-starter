import { Attachment } from "@repo/ui-native/components/attachment";
import FileTextIcon from "lucide-react-native/icons/file-text";
import * as React from "react";

export function AttachmentDo1Example(): React.JSX.Element {
  return <Attachment name="invoice-3182.pdf" description="PDF · 240 KB" icon={FileTextIcon} />;
}
