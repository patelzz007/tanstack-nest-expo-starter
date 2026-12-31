// @vitest-environment node
// On the server there is no window, so the code block measures its lines in a passive effect, not a layout effect, which
// React warns about outside a browser. It must still render every line. This runs in Node, not in a jsdom with its
// window removed: client React from other tests could then run while the window is missing.
import { CodeBlock } from "@repo/ui/components/code-block/code-block";
import { renderToString } from "react-dom/server";
import { describe, expect, it } from "vite-plus/test";

describe("the code block on the server", () => {
  it("renders its lines with a passive effect, since there is no window", () => {
    const html = renderToString(<CodeBlock code="a" highlight={false} />);

    expect(html).toContain('data-slot="code-block-line"');
  });
});
