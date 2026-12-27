import { ColorPickerArea, ColorPickerHue } from "@repo/ui-native/components/color-picker";
import { formatColor, parseHexOr, type ColorFormat } from "@repo/ui-native/lib/color";
import * as React from "react";
import { Text, View } from "react-native";

const FORMATS: readonly ColorFormat[] = ["hex", "rgb", "hsl", "oklch"];
const BLACK = { r: 0, g: 0, b: 0, a: 1 };

export function ColorPicker7Example(): React.JSX.Element {
  const [color, setColor] = React.useState<string>("#3b82f6");
  const rgb = parseHexOr(color, BLACK);
  return (
    <View className="gap-3">
      <ColorPickerArea value={color} onChange={setColor} />
      <ColorPickerHue value={color} onChange={setColor} />
      <View className="gap-1">
        {FORMATS.map((format: ColorFormat): React.JSX.Element => (
          <Text key={format} selectable className="text-body font-code text-foreground">
            {formatColor(rgb, format)}
          </Text>
        ))}
      </View>
    </View>
  );
}
