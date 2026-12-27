import {
  SignaturePad,
  SignaturePadArea,
  SignaturePadClear,
  SignaturePadControls,
  SignaturePadPlaceholder,
} from "@repo/ui/components/signature-pad";
import * as React from "react";

export function SignaturePadDo2Example(): React.JSX.Element {
  return (
    <div className="w-full max-w-md">
      <SignaturePad>
        <SignaturePadArea variant="muted" className="h-48">
          <SignaturePadPlaceholder />
          <SignaturePadControls position="bottom-end">
            <SignaturePadClear />
          </SignaturePadControls>
        </SignaturePadArea>
      </SignaturePad>
    </div>
  );
}
