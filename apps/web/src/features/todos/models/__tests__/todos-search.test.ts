import { describe, expect, it } from "vite-plus/test";

import { hasGridQuery, TodosSearchSchema } from "../todos-search";

describe("TodosSearchSchema", () => {
  it.each([
    { name: "no query", search: {}, read: {} },
    {
      name: "every part of the grid's query",
      search: {
        v: 1,
        sort: "title:asc",
        q: "milk",
        f: [["done", "in", ["true"]]],
        page: 2,
        size: 20,
        cursor: "a",
        group: "done",
      },
      read: { v: 1, sort: "title:asc", q: "milk", f: [["done", "in", ["true"]]], page: 2, size: 20, cursor: "a", group: "done" },
    },
    { name: "parameters of others", search: { utm_source: "mail", q: "milk" }, read: { q: "milk" } },
    { name: "the parameters of the page before the grid", search: { text: "milk", done: true, order: "asc" }, read: {} },
  ])("keeps $name for the grid, which reads it itself", ({ search, read }) => {
    // Through JSON, because that is how the parameters reach the address: a missing one leaves nothing behind.
    expect(JSON.parse(JSON.stringify(TodosSearchSchema.parse(search)))).toEqual(read);
  });
});

describe("hasGridQuery", () => {
  it("says whether the address holds any of the grid's query", () => {
    expect(hasGridQuery(TodosSearchSchema.parse({}))).toBe(false);
    expect(hasGridQuery(TodosSearchSchema.parse({ utm_source: "mail" }))).toBe(false);
    expect(hasGridQuery(TodosSearchSchema.parse({ page: 2 }))).toBe(true);
  });
});
