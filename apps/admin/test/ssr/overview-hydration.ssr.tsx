import { describe, it } from "vite-plus/test";

import { expectHydration } from "./hydrate-page";

describe("the overview of the todos in the browser, signed in with whatever was typed", () => {
  it("takes the server's data over and fetches none of it again", async () => {
    await expectHydration("/todos", { kind: "admin", shows: "Moved “Water plants” to the trash" });
  });
});
