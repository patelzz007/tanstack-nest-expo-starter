import { describe, it } from "vite-plus/test";

import { expectHydration } from "./hydrate-page";

describe("the list of todos in the browser", () => {
  it("takes the server's data over and fetches none of it again", async () => {
    await expectHydration("/todos?tab=todos", "Buy milk");
  });
});
