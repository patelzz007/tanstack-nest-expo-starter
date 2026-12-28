import { Button } from "@repo/ui/components/button";
import { Tooltip, TooltipContent, TooltipTrigger } from "@repo/ui/components/tooltip";
import { useCopyToClipboard } from "@repo/ui/hooks/use-copy-to-clipboard";
import { CheckIcon, CopyIcon } from "lucide-react";
import * as React from "react";

/** How long the "Copied" state shows after a copy. */
const COPIED_FEEDBACK_MS = 1500;
const SAMPLE_LINK = "https://example.com/invite/team";

export function Button42Example(): React.JSX.Element {
  const { isCopied, copyToClipboard } = useCopyToClipboard({ timeout: COPIED_FEEDBACK_MS });
  const handleCopy = React.useCallback((): void => {
    copyToClipboard(SAMPLE_LINK);
  }, [copyToClipboard]);

  return (
    <Tooltip>
      <TooltipTrigger
        render={
          <Button size="icon" variant="outline" aria-label={isCopied ? "Copied" : "Copy"} onClick={handleCopy}>
            {isCopied ? <CheckIcon aria-hidden="true" /> : <CopyIcon aria-hidden="true" />}
          </Button>
        }
      />
      <TooltipContent>{isCopied ? "Copied" : "Copy link"}</TooltipContent>
    </Tooltip>
  );
}
