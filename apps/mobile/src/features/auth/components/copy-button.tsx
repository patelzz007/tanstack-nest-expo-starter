// Copies a secret or the backup codes to the clipboard, and says whether it worked, because the person cannot see the
// clipboard.
import { Button } from "@repo/ui-native/components/button";
import * as Clipboard from "expo-clipboard";
import CopyIcon from "lucide-react-native/icons/copy";
import { type ReactElement, useCallback } from "react";

import { useToast } from "../../../providers/toast";

export interface CopyButtonProps {
  readonly label: string;
  readonly text: string;
  /** What the toast says once it is copied ("Backup codes copied"). */
  readonly copiedMessage: string;
  readonly testID?: string;
}

/** A button that copies `text`. */
export function CopyButton({ label, text, copiedMessage, testID }: CopyButtonProps): ReactElement {
  const toast = useToast();
  const copy = useCallback((): void => {
    Clipboard.setStringAsync(text).then(
      (): void => void toast.success(copiedMessage),
      (): void => void toast.error("Copying did not work. Select the text and copy it instead."),
    );
  }, [copiedMessage, text, toast]);

  return <Button label={label} icon={CopyIcon} variant="outline" onPress={copy} className="self-start" testID={testID} />;
}
