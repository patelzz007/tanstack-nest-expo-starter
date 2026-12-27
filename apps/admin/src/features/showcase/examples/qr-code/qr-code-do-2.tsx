import { QrCode } from "@repo/ui/components/qr-code";
import * as React from "react";

export function QrCodeDo2Example(): React.JSX.Element {
  return <QrCode value="https://acme.example/m" size={160} label="Scan to open the menu" />;
}
