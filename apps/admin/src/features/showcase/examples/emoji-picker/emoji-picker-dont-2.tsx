import { EmojiPicker, EmojiPickerContent, EmojiPickerTrigger } from "@repo/ui/components/emoji-picker";
import * as React from "react";

export function EmojiPickerDont2Example(): React.JSX.Element {
  const [icon, setIcon] = React.useState<string | null>("🚀");
  return (
    <EmojiPicker value={icon} onValueChange={setIcon}>
      <EmojiPickerTrigger variant="outline" size="icon" />
      <EmojiPickerContent />
    </EmojiPicker>
  );
}
