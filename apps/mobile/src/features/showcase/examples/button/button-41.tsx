import { Button } from "@repo/ui-native/components/button";
import * as Clipboard from "expo-clipboard";
import CheckIcon from "lucide-react-native/icons/check";
import CopyIcon from "lucide-react-native/icons/copy";
import * as React from "react";

/** How long the button says Copied, in ms. */
const COPIED_FOR_MS = 1500;

export function Button41Example(): React.JSX.Element {
  const [copied, setCopied] = React.useState<boolean>(false);
  React.useEffect((): (() => void) | undefined => {
    if (!copied) {
      return undefined;
    }
    const timer = setTimeout((): void => {
      setCopied(false);
    }, COPIED_FOR_MS);
    return (): void => {
      clearTimeout(timer);
    };
  }, [copied]);
  const copy = React.useCallback((): void => {
    Clipboard.setStringAsync("pnpm add @repo/ui-native")
      .then((): void => {
        setCopied(true);
      })
      .catch((): void => {
        setCopied(false);
      });
  }, []);
  return <Button label={copied ? "Copied" : "Copy"} variant="outline" icon={copied ? CheckIcon : CopyIcon} onPress={copy} />;
}
