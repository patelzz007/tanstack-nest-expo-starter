import { Slider } from "@repo/ui/components/slider";
import * as React from "react";

export function SliderDont1Example(): React.JSX.Element {
  return (
    <div className="w-full max-w-xs">
      <Slider defaultValue={60} max={100} aria-label="Volume" />
    </div>
  );
}
