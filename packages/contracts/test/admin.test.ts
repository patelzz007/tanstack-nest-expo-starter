import { describe, expect, expectTypeOf, it } from "vite-plus/test";
import { z } from "zod";

import {
  type Activity,
  ActivitySchema,
  ADMIN_KEY_HEADER,
  adminContract,
  adminHeaders,
  MALFORMED_ADMIN_KEY,
  MIN_ADMIN_KEY_LENGTH,
  type TodoOverview,
  TodoOverviewSchema,
  type TrashedTodo,
} from "../src/admin.js";
import * as publicEntry from "../src/index.js";
import { contract, type EndpointArgs, type EndpointOutput, listEndpoints, matchEndpoint, type Page } from "../src/index.js";
import { todo, TODO_ID } from "./fixtures.js";

const endpoints = listEndpoints(adminContract);

describe("adminContract", () => {
  it("lists every endpoint, and each change is one a browser asks permission for", () => {
    expect(endpoints.map(({ method, path }) => `${method} ${path}`)).toEqual([
      "GET /admin/overview",
      "GET /admin/activity",
      "GET /admin/trash",
      "PUT /admin/trash/:id/restore",
      "DELETE /admin/trash/:id",
      "PUT /admin/todos/:id/lock",
      "DELETE /admin/todos/:id/lock",
      "PUT /admin/reset",
    ]);
    expect(endpoints.some(({ queueable }) => queueable)).toBe(false);
  });

  it("shares no path with the public contract, however it is written", () => {
    for (const { method, path } of endpoints) {
      const pathname = path.replace(":id", TODO_ID);
      expect(matchEndpoint(listEndpoints(contract), method, pathname)).toBeUndefined();
      expect(matchEndpoint(endpoints, method, pathname)?.endpoint.path).toBe(path);
    }
    expect(listEndpoints(contract).filter(({ path }) => /^\/(?:admin|:)/i.test(path))).toEqual([]);
  });

  it("is not in the public entry", () => {
    expect(Object.keys(publicEntry).filter((name) => /admin/i.test(name))).toEqual([]);
  });

  it("describes every endpoint as JSON Schema, for the API's documentation", () => {
    for (const { input, output } of endpoints) {
      expect(z.toJSONSchema(input, { io: "input" })).toHaveProperty("type", "object");
      expect(z.toJSONSchema(output, { io: "input" })).toHaveProperty("$schema");
    }
  });

  it("gives its types to a consumer", () => {
    type Admin = typeof adminContract.admin;

    expectTypeOf<EndpointOutput<Admin["overview"]>>().toEqualTypeOf<TodoOverview>();
    expectTypeOf<EndpointOutput<Admin["activity"]>>().toEqualTypeOf<Page<Activity>>();
    expectTypeOf<EndpointOutput<Admin["trash"]>>().toEqualTypeOf<Page<TrashedTodo>>();
    expectTypeOf<EndpointArgs<Admin["trash"]>>().toEqualTypeOf<[input?: { query?: { cursor?: string; limit?: number } }]>();
    expectTypeOf<EndpointArgs<Admin["lock"]>>().toEqualTypeOf<[input: { params: { id: string } }]>();
  });
});

describe("the admin schemas", () => {
  const overview: TodoOverview = {
    total: 2,
    open: 1,
    done: 1,
    locked: 0,
    trashed: 0,
    completionRate: 0.5,
    addedPerDay: [{ day: 0, count: 2 }],
  };

  it("accept an overview, and refuse a rate that is not between 0 and 1", () => {
    expect(TodoOverviewSchema.parse(overview)).toEqual(overview);
    expect(TodoOverviewSchema.safeParse({ ...overview, completionRate: 50 }).success).toBe(false);
  });

  it("keep only what the log needs of a todo", () => {
    const entry = { id: 1, action: "deleted", at: 5, todo, previous: null };
    expect(ActivitySchema.parse(entry).todo).toEqual({ id: TODO_ID, title: "Buy milk", done: false });
  });
});

describe("adminHeaders", () => {
  const KEY = "k".repeat(MIN_ADMIN_KEY_LENGTH);

  it("carries the key when there is one", () => {
    expect(adminHeaders(KEY)).toEqual({ [ADMIN_KEY_HEADER]: KEY });
    expect(adminHeaders("")).toEqual({});
    expect(adminHeaders(undefined)).toEqual({});
  });

  it.each(["short", `${KEY}\nsecret`, `${KEY}\n`, `${KEY} `, `${KEY}é`])(
    "refuses the malformed key %j without quoting it",
    (key) => {
      expect((): Record<string, string> => adminHeaders(key)).toThrow(new Error(MALFORMED_ADMIN_KEY));
      expect(MALFORMED_ADMIN_KEY).not.toContain(key);
    },
  );
});
