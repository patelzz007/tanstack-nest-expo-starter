import { describe, it } from "vite-plus/test";

import { expectHydration } from "./hydrate-page";

describe("the sign-in page in the browser", () => {
  it("takes the server's page over and fetches nothing again", async () => {
    await expectHydration("/auth/login", { kind: "anyone", heading: "Sign in to admin" });
  });
});
