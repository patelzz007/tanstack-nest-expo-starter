import { describe, expect, it } from "vite-plus/test";

import { TODO_ID } from "../../test/fixtures.js";
import { contract, fillPath, listEndpoints, matchEndpoint, PathParameterError } from "../index.js";

const endpoints = listEndpoints(contract);

describe("fillPath", () => {
  it("leaves a path without variable parts alone", () => {
    expect(fillPath("/todos", {})).toBe("/todos");
  });

  it("fills and encodes every variable part", () => {
    expect(fillPath("/lists/:list/todos/:id", { list: "a/b ?#", id: "42" })).toBe("/lists/a%2Fb%20%3F%23/todos/42");
  });

  it.each([
    ["is missing", {}],
    ["is empty", { id: "" }],
    ["means this folder", { id: "." }],
    ["means the folder above", { id: ".." }],
    ["is half a letter, which cannot be encoded", { id: "\uD800" }],
  ])("throws when a value %s", (_reason, params) => {
    expect((): string => fillPath("/todos/:id", params)).toThrow(new PathParameterError("/todos/:id", "id"));
  });
});

describe("matchEndpoint", () => {
  it.each([
    ["GET", "/health", contract.health.check],
    ["GET", "/todos", contract.todos.list],
    ["POST", "/todos", contract.todos.create],
    ["QUERY", "/todos/search", contract.todos.search],
    ["GET", "/todos/changes", contract.todos.changes],
  ])("finds %s %s", (method, path, endpoint) => {
    expect(matchEndpoint(endpoints, method, path)).toEqual({ endpoint, params: {} });
  });

  it.each([
    ["GET", contract.todos.byId],
    ["PUT", contract.todos.replace],
    ["PATCH", contract.todos.update],
    ["DELETE", contract.todos.remove],
  ])("finds the endpoint and the ID of %s /todos/:id", (method, endpoint) => {
    expect(matchEndpoint(endpoints, method, `/todos/${TODO_ID}`)).toEqual({ endpoint, params: { id: TODO_ID } });
  });

  it("prefers the fixed path, whatever the order of the endpoints", () => {
    const { byId, changes } = contract.todos;

    expect(matchEndpoint([byId, changes], "GET", "/todos/changes")?.endpoint).toBe(changes);
    expect(matchEndpoint([changes, byId], "GET", "/todos/changes")?.endpoint).toBe(changes);
  });

  it("decodes values so that filling the path again gives a clean one", () => {
    const match = matchEndpoint(endpoints, "GET", "/todos/a%2Fb");

    expect(match?.params).toEqual({ id: "a/b" });
    expect(fillPath("/todos/:id", match?.params ?? {})).toBe("/todos/a%2Fb");
  });

  it.each([
    ["an unknown path", "GET", "/admin"],
    ["a method the path does not have", "DELETE", "/todos"],
    ["a longer path", "GET", "/todos/1/secret"],
    ["an empty value", "GET", "/todos/"],
    ["a way up", "GET", "/todos/.."],
    ["an encoded way up", "GET", "/todos/%2e%2e"],
    ["broken encoding", "GET", "/todos/%zz"],
    ["half a letter", "GET", "/todos/\uD800"],
    ["another host", "GET", "//evil.test/todos"],
  ])("finds nothing for %s", (_reason, method, path) => {
    expect(matchEndpoint(endpoints, method, path)).toBeUndefined();
  });
});
