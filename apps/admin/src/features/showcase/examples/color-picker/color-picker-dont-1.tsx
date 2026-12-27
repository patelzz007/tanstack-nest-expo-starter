import { ColorPicker, ColorPickerPanel } from "@repo/ui/components/color-picker";
import * as React from "react";

export function ColorPickerDont1Example(): React.JSX.Element {
  const [value, setValue] = React.useState<string | null>("#4f46e5");
  return (
    <div className="w-full max-w-80">
      <ColorPicker value={value} onValueChange={setValue} aria-label="Accent colour">
        <ColorPickerPanel />
      </ColorPicker>
    </div>
  );
}
