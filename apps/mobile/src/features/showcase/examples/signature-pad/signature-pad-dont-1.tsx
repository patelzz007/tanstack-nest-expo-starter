import { SignaturePad, useSignatureHistory } from "@repo/ui-native/components/signature-pad";
import * as React from "react";

export function SignaturePadDont1Example(): React.JSX.Element {
  const signature = useSignatureHistory();
  return <SignaturePad strokes={signature.strokes} onChange={signature.onChange} />;
}
