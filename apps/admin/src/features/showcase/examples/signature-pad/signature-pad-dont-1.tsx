import { SignaturePad, SignaturePadArea, SignaturePadPlaceholder } from "@repo/ui/components/signature-pad";
import * as React from "react";

export function SignaturePadDont1Example(): React.JSX.Element {
  return (
    <div className="w-full max-w-md">
      <SignaturePad>
        <SignaturePadArea variant="muted" className="h-48">
          <SignaturePadPlaceholder />
        </SignaturePadArea>
      </SignaturePad>
    </div>
  );
}
