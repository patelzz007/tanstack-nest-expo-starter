// @vitest-environment jsdom
// Example 28 as the server renders it (#51): the render waits for the first page the API sends, so the HTML carries
// the rows, and no saved view applies, as views live in the reader's browser. A file of its own: a static render keeps
// its providers open for the rest of the file it runs in.
import { prerender } from "react-dom/static";
import { describe, expect, it } from "vite-plus/test";

import { DataTable28Example } from "@/features/showcase/examples/data-table/data-table-28";

import { ExamplesApiProviders } from "./data-table-examples-api";

describe("DataTable28Example on the server", () => {
  it("renders the API's first page, and no saved view", async () => {
    const { prelude } = await prerender(
      <ExamplesApiProviders>
        <DataTable28Example />
      </ExamplesApiProviders>,
    );
    const html = await new Response(prelude).text();

    expect(html).toContain("Proposal sections");
    expect(html).toContain("Cover page");
    expect(html).not.toContain("ascending");
  });
});
