import { describe, expect, it } from "vite-plus/test";
import { z } from "zod";

import { contract, defineHttp, item, toRequest } from "../index.js";
import { TODO_ID } from "../../test/fixtures.js";

describe("toRequest", () => {
  it("needs no input when the endpoint has none", () => {
    expect(toRequest(contract.health.check)).toEqual({ method: "GET", path: "/health" });
  });

  it("fills the path", () => {
    expect(toRequest(contract.todos.byId, { params: { id: TODO_ID } })).toEqual({ method: "GET", path: `/todos/${TODO_ID}` });
  });

  it("writes defaults into the query string", () => {
    expect(toRequest(contract.todos.list).path).toBe("/todos?limit=20");
    expect(toRequest(contract.todos.list, { query: { limit: 5, cursor: "a&b=c" } }).path).toBe("/todos?cursor=a%26b%3Dc&limit=5");
  });

  it("asks for another page with its cursor, in place of the input's own", () => {
    const input = { query: { limit: 5, cursor: "first" } };

    expect(toRequest(contract.todos.list, input, "second").path).toBe("/todos?cursor=second&limit=5");
    expect(input.query.cursor).toBe("first");
  });

  it("sends path, query and body together, without fields that are undefined", () => {
    expect(toRequest(contract.todos.search, { query: { limit: 5 }, body: { text: " milk ", done: undefined } })).toEqual({
      method: "QUERY",
      path: "/todos/search?limit=5",
      body: { text: "milk" },
    });
  });

  it("writes numbers into a path and booleans into a query string", () => {
    const endpoint = defineHttp({
      method: "GET",
      path: "/years/:year",
      input: { params: z.object({ year: z.number() }), query: z.object({ leap: z.boolean() }) },
      output: item(z.string()),
      queueable: false,
    });

    expect(toRequest(endpoint, { params: { year: 2028 }, query: { leap: true } }).path).toBe("/years/2028?leap=true");
  });

  it("throws before sending when the input does not match", () => {
    expect((): void => void toRequest(contract.todos.byId, { params: { id: "1" } })).toThrow(z.ZodError);
    expect((): void => void toRequest(contract.todos.byId)).toThrow(z.ZodError);
  });
});
