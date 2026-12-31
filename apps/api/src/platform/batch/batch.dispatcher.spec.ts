import { Logger } from "@nestjs/common";
import { HttpAdapterHost } from "@nestjs/core";
import type { BatchCall } from "@repo/contracts";

import { BatchDispatcher, resolveCall } from "./batch.dispatcher.js";

const ID = "0b0f3f4e-6c1d-4d3a-9a53-2f7f5f1f7a10";

describe("resolveCall", () => {
  it.each([
    { path: "/todos", expected: "/todos" },
    { path: "/todos?", expected: "/todos" },
    { path: `/todos/${ID}`, expected: `/todos/${ID}` },
    { path: "/todos?limit=1&cursor=a%26b", expected: "/todos?limit=1&cursor=a%26b" },
    { path: "/todos?limit=1&limit=2?x", expected: "/todos?limit=1&limit=2%3Fx" },
    { path: "/todos/a%2F..%2Fhealth", expected: "/todos/a%2F..%2Fhealth" },
    { path: "/todos/a%0D%0AX-Evil:1", expected: "/todos/a%0D%0AX-Evil%3A1" },
  ])("rebuilds $path from the contract", ({ path, expected }) => {
    expect(resolveCall({ method: "GET", path })?.path).toBe(expected);
  });

  it.each([
    "/todos/changes",
    "/todos/Changes",
    "/todos/%63hanges",
    "/todos/%43HANGES",
    "/todos/changes/",
    "/todos/..",
    "/todos/%2e%2e",
    "/todos/../health",
    "/todos/%",
    "/todos//",
    "/Todos",
    "/docs-json",
    "/batch",
    "/@evil.test",
    // Half of a letter that takes two units, which cannot be encoded.
    "/todos/\uD800",
  ])("refuses %s", (path) => {
    expect(resolveCall({ method: "GET", path })).toBeUndefined();
  });

  it.each<Pick<BatchCall, "method" | "path">>([
    { method: "GET", path: "/admin/overview" },
    { method: "GET", path: "/ADMIN/overview" },
    { method: "GET", path: "/%61dmin/overview" },
    { method: "GET", path: "/todos/../admin/overview" },
    { method: "GET", path: "/todos/%2e%2e/admin/overview" },
    { method: "PUT", path: "/admin/reset" },
    { method: "PUT", path: `/admin/todos/${ID}/lock` },
    { method: "DELETE", path: `/admin/trash/${ID}` },
  ])("refuses the admin endpoint $method $path", (call) => {
    expect(resolveCall(call)).toBeUndefined();
  });

  it("refuses a batch inside a batch, and a method the path does not have", () => {
    expect(resolveCall({ method: "POST", path: "/batch" })).toBeUndefined();
    expect(resolveCall({ method: "POST", path: "/health" })).toBeUndefined();
  });
});

describe("BatchDispatcher", () => {
  it("answers every call, also when one cannot even be read", async () => {
    const broken: BatchCall = {
      method: "GET",
      get path(): string {
        throw new Error("A bug");
      },
    };
    const log = vi.spyOn(Logger.prototype, "error").mockImplementation(() => undefined);
    const dispatcher = new BatchDispatcher(new HttpAdapterHost());

    const results = await dispatcher.run([{ method: "DELETE", path: "/unknown" }, broken], {});

    expect(results.map(({ status }) => status)).toEqual([404, 503]);
    expect(log).toHaveBeenCalledOnce();
    log.mockRestore();
  });
});
