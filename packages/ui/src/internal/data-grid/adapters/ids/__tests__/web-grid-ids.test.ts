import { describe, expect, it } from "vite-plus/test";

import { webGridIdGenerator } from "../web-grid-ids";

describe("the browser's id generator", () => {
  it("gives a new UUID each time", () => {
    const first = webGridIdGenerator.next();
    expect(first).toMatch(/^[0-9a-f-]{36}$/u);
    expect(webGridIdGenerator.next()).not.toBe(first);
  });
});
