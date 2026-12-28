import { CodeBlock, CodeBlockCopyButton, CodeBlockHeader, CodeBlockTitle } from "@repo/ui/components/code-block/code-block";
import * as React from "react";

const COMMAND = "pnpm install && pnpm dev";

export function CodeBlockDo1Example(): React.JSX.Element {
  return (
    <CodeBlock code={COMMAND} language="bash" className="w-full max-w-md">
      <CodeBlockHeader>
        <CodeBlockTitle>Terminal</CodeBlockTitle>
        <CodeBlockCopyButton className="ml-auto" />
      </CodeBlockHeader>
    </CodeBlock>
  );
}
