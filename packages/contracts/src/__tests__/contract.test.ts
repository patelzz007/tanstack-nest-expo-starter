import { describe, expect, expectTypeOf, it } from "vite-plus/test";
import { z } from "zod";

import { todo, TODO_ID } from "../../test/fixtures.js";
import {
  contract,
  encodeOutput,
  type EndpointArgs,
  type EndpointInput,
  type EndpointOutput,
  type EndpointRequestInput,
  listEndpoints,
  type Page,
  parseInput,
  parseOutput,
  type SortOrder,
  STREAM_PING_INTERVAL_MS,
  type Todo,
  type TodoChange,
  type TodoSort,
} from "../index.js";

type Todos = typeof contract.todos;

const NGINX_SILENCE_LIMIT_MS = 60_000;

describe("contract", () => {
  it("lists every endpoint once", () => {
    const routes = listEndpoints(contract).map(({ kind, method, path }) => `${kind} ${method} ${path}`);

    expect(routes).toEqual([
      "http GET /health",
      "http GET /todos",
      "http GET /todos/:id",
      "http QUERY /todos/search",
      "http POST /todos",
      "http PUT /todos/:id",
      "http PATCH /todos/:id",
      "http DELETE /todos/:id",
      "stream GET /todos/changes",
    ]);
    expect(new Set(routes).size).toBe(routes.length);
  });

  it.each(listEndpoints(contract).map((endpoint) => ({ ...endpoint, name: `${endpoint.method} ${endpoint.path}` })))(
    "$name reads the parts its method and path call for",
    ({ method, path, shape, input }) => {
      expect(Object.keys(input.shape).includes("params")).toBe(path.includes(":"));
      expect(Object.keys(input.shape).includes("body")).toBe(["QUERY", "POST", "PUT", "PATCH"].includes(method));
      // Infinite queries replace this field, so every page needs it.
      expect(
        input.safeParse({ query: { cursor: "" } }).error?.issues.some(({ path: at }) => at.includes("cursor")) ?? false,
      ).toBe(shape === "page");
    },
  );

  it("lets only changes wait offline", () => {
    expect(
      listEndpoints(contract)
        .filter(({ queueable }) => queueable)
        .map(({ method }) => method),
    ).toEqual(["POST", "PUT", "PATCH", "DELETE"]);
  });

  it("describes every endpoint as JSON Schema, for the API's documentation", () => {
    for (const { input, output } of listEndpoints(contract)) {
      expect(z.toJSONSchema(input, { io: "input" })).toHaveProperty("type", "object");
      expect(z.toJSONSchema(output, { io: "input" })).toHaveProperty("$schema");
    }
  });
});

describe("types that reach a consumer", () => {
  it("keeps literals", () => {
    expectTypeOf(contract.todos.update.kind).toEqualTypeOf<"http">();
    expectTypeOf(contract.todos.update.method).toEqualTypeOf<"PATCH">();
    expectTypeOf(contract.todos.update.path).toEqualTypeOf<"/todos/:id">();
    expectTypeOf(contract.todos.update.shape).toEqualTypeOf<"item">();
    expectTypeOf(contract.todos.update.queueable).toEqualTypeOf<true>();
    expectTypeOf(contract.todos.list.shape).toEqualTypeOf<"page">();
    expectTypeOf(contract.todos.list.queueable).toEqualTypeOf<false>();
    expectTypeOf(contract.todos.changes.kind).toEqualTypeOf<"stream">();
  });

  it("gives the input before and after parsing", () => {
    expectTypeOf<EndpointInput<Todos["byId"]>>().toEqualTypeOf<{ params: { id: string } }>();
    expectTypeOf<EndpointInput<Todos["list"]>>().toEqualTypeOf<{
      query?: { cursor?: string; limit?: number; page?: number; sort?: TodoSort; order?: SortOrder };
    }>();
    expectTypeOf<EndpointRequestInput<Todos["list"]>>().toEqualTypeOf<{
      query: { cursor?: string; limit: number; page?: number; sort?: TodoSort; order?: SortOrder };
    }>();
    expectTypeOf<EndpointRequestInput<Todos["create"]>["body"]["done"]>().toEqualTypeOf<boolean>();
  });

  it("gives the output", () => {
    expectTypeOf<EndpointOutput<Todos["byId"]>>().toEqualTypeOf<Todo>();
    expectTypeOf<EndpointOutput<Todos["list"]>>().toEqualTypeOf<Page<Todo>>();
    expectTypeOf<EndpointOutput<Todos["remove"]>>().toEqualTypeOf<{ id: string }>();
    expectTypeOf<EndpointOutput<Todos["changes"]>>().toEqualTypeOf<TodoChange>();
  });

  it("asks for an argument only when some input is required", () => {
    expectTypeOf<EndpointArgs<typeof contract.health.check>>().toEqualTypeOf<
      [input?: EndpointInput<typeof contract.health.check>]
    >();
    expectTypeOf<EndpointArgs<Todos["list"]>>().toEqualTypeOf<[input?: EndpointInput<Todos["list"]>]>();
    expectTypeOf<EndpointArgs<Todos["byId"]>>().toEqualTypeOf<[input: { params: { id: string } }]>();
  });
});

describe("parsing and encoding for any endpoint", () => {
  it("parses a request, ignoring parts the endpoint does not have", () => {
    const received = { params: { id: TODO_ID }, query: {}, body: undefined };

    expect(parseInput(contract.todos.byId, received)).toEqual({ params: { id: TODO_ID } });
    expect(parseInput(contract.todos.list, { params: {}, query: { limit: "5" } })).toEqual({ query: { limit: 5 } });
  });

  it("names the field that is wrong", () => {
    expect((): void => void parseInput(contract.todos.create, { body: { title: "" } })).toThrow("Enter a title");
  });

  it("round-trips a value through the envelope", () => {
    expect(parseOutput(contract.todos.byId, encodeOutput(contract.todos.byId, todo))).toEqual(todo);
  });

  it("sends stream events without an envelope", () => {
    const change: TodoChange = { type: "todo.removed.v1", id: TODO_ID };

    expect(encodeOutput(contract.todos.changes, change)).toEqual(change);
    expect(parseOutput(contract.todos.changes, change)).toEqual(change);
  });
});

describe("the stream's ping", () => {
  it("comes well before nginx would close a silent stream", () => {
    expect(STREAM_PING_INTERVAL_MS * 2).toBeLessThan(NGINX_SILENCE_LIMIT_MS);
  });
});
