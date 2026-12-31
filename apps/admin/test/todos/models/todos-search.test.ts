import { describe, expect, it } from "vite-plus/test";

import { toPageRequest, TodosSearchSchema, withoutDefaults } from "../../../src/features/todos/models/todos-search";

describe("TodosSearchSchema", () => {
  it.each([
    { name: "no filter", search: {}, filters: {} },
    { name: "both filters", search: { text: "milk", done: false }, filters: { text: "milk", done: false } },
    { name: "a text that the router read as a number", search: { text: 2024 }, filters: { text: "2024" } },
    { name: "a done filter that makes no sense", search: { text: "milk", done: "maybe" }, filters: { text: "milk" } },
    { name: "a text that is too long", search: { text: "x".repeat(5000) }, filters: { text: "x".repeat(200) } },
    {
      name: "spaces around a text that is too long",
      search: { text: `  ${"x".repeat(250)}` },
      filters: { text: "x".repeat(200) },
    },
    {
      name: "a page, a size and an order",
      search: { page: 2, size: 20, sort: "title", order: "asc" },
      filters: { page: 2, size: 20, sort: "title", order: "asc" },
    },
    { name: "a page, a size and an order that make no sense", search: { page: 0, size: 7, sort: "x", order: "up" }, filters: {} },
    { name: "a tab", search: { tab: "trash" }, filters: { tab: "trash" } },
    { name: "a tab that is not there", search: { tab: "users" }, filters: {} },
    { name: "parameters of others", search: { utm_source: "mail", done: true }, filters: { done: true } },
  ])("reads $name", ({ search, filters }) => {
    // Through JSON, because that is how the filters reach the address: a missing one leaves nothing behind.
    expect(JSON.parse(JSON.stringify(TodosSearchSchema.parse(search)))).toEqual(filters);
  });
});

describe("withoutDefaults", () => {
  it("keeps the address of the plain page short", () => {
    expect(JSON.parse(JSON.stringify(withoutDefaults({ tab: "overview", text: "", page: 1, size: 10 })))).toEqual({});
    expect(withoutDefaults({ text: "milk", done: false, page: 2, size: 20 })).toMatchObject({
      text: "milk",
      done: false,
      page: 2,
      size: 20,
    });
  });
});

describe("toPageRequest", () => {
  it("fills in the first page of ten", () => {
    expect(toPageRequest({ text: "milk" })).toEqual({ filters: { text: "milk" }, page: 1, limit: 10 });
  });
});
