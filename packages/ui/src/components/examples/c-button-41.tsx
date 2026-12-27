import { Button } from "@repo/ui/components/button";
import { useCopyToClipboard } from "@repo/ui/hooks/use-copy-to-clipboard";
import { CheckIcon, CopyIcon } from "lucide-react";
import type { ReactElement } from "react";

export function Pattern(): ReactElement {
  const { isCopied, copyToClipboard } = useCopyToClipboard({ timeout: 1500 });

  return (
    <Button variant="outline" aria-label={isCopied ? "Copied" : "Copy"} onClick={() => copyToClipboard("https://reui.io")}>
      {isCopied ? <CheckIcon aria-hidden="true" /> : <CopyIcon aria-hidden="true" />}
      <span>{isCopied ? "Copied" : "Copy"}</span>
    </Button>
  );
}
