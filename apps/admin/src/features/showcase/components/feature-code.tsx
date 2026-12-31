import { CodeBlock, CodeBlockHeader, CodeBlockLanguage, CodeBlockTitle } from "@repo/ui/components/code-block/code-block";
import type { ReactElement } from "react";

import { CopyCodeButton } from "../../auth/copy-code-button";

/** Source longer than this is collapsed behind "Show more". */
export const COLLAPSED_LINES = 30;

export interface FeatureCodeProps {
  /** The example's exact source. */
  readonly source: string;
  /** The example's file name, shown in the block's header. */
  readonly title: string;
}

/** The exact source of one example, highlighted, collapsed past `COLLAPSED_LINES` lines. */
export function FeatureCode({ source, title }: FeatureCodeProps): ReactElement {
  return (
    <CodeBlock code={source} language="tsx" showLineNumbers maxLines={COLLAPSED_LINES}>
      <CodeBlockHeader>
        <CodeBlockTitle>{title}</CodeBlockTitle>
        <CodeBlockLanguage />
        <CopyCodeButton className="ms-auto" />
      </CodeBlockHeader>
    </CodeBlock>
  );
}
