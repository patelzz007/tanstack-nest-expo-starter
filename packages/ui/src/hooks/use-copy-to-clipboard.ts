"use client";

import { useEffect, useRef, useState } from "react";

interface CopyToClipboard {
  isCopied: boolean;
  copyToClipboard: (value: string) => void;
}

/**
 * Copies text and reports success for `timeout` milliseconds, or until unmount when it is 0.
 * A missing Clipboard API (an insecure origin, or server rendering) makes the call a no-op.
 */
export function useCopyToClipboard({
  timeout = 2000,
  onCopy,
}: {
  timeout?: number;
  onCopy?: () => void;
} = {}): CopyToClipboard {
  const [isCopied, setIsCopied] = useState(false);
  const resetTimer = useRef<ReturnType<typeof setTimeout>>(undefined);

  useEffect(() => () => clearTimeout(resetTimer.current), []);

  const copyToClipboard = (value: string) => {
    // A page on plain http has no clipboard at all
    if (!navigator.clipboard?.writeText) {
      return;
    }

    if (!value) return;

    navigator.clipboard.writeText(value).then(() => {
      setIsCopied(true);

      if (onCopy) {
        onCopy();
      }

      // A newer copy restarts the countdown.
      clearTimeout(resetTimer.current);

      if (timeout !== 0) {
        resetTimer.current = setTimeout(() => {
          setIsCopied(false);
        }, timeout);
      }
    }, console.error);
  };

  return { isCopied, copyToClipboard };
}
