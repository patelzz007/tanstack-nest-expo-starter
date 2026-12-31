import { describe, it } from "vite-plus/test";

import { expectHydration } from "./hydrate-page";

describe("a component's page in the browser", () => {
  it("takes the server's page over and fetches nothing again", async () => {
    await expectHydration("/components/button", { kind: "anyone", heading: "Button" });
  });
});
