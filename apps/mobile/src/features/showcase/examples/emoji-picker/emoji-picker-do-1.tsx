import { EmojiPicker } from "@repo/ui-native/components/emoji-picker";
import type { EmojiPickerSelection } from "@repo/ui-native/lib/emoji-picker";
import * as React from "react";

import { ENGLISH_EMOJI } from "./emoji-data";

export function EmojiPickerDo1Example(): React.JSX.Element {
  const [value, setValue] = React.useState<string | null>(null);
  const pick = React.useCallback((selection: EmojiPickerSelection): void => {
    setValue(selection.value);
  }, []);
  return <EmojiPicker label="Status emoji" data={ENGLISH_EMOJI} value={value} onSelect={pick} />;
}
