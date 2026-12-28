import { QrCode } from "@repo/ui-native/components/qr-code";
import * as React from "react";

export function QrCodeDont1Example(): React.JSX.Element {
  return <QrCode value="https://acme.example/claim/R-2026-0042" label="QR code" className="self-center" />;
}
