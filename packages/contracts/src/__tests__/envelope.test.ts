import { describe, expect, expectTypeOf, it } from "vite-plus/test";
import { z } from "zod";

import { item, lastPageNumber, page, PageQuerySchema, TodoPageQuerySchema, TodoSchema } from "../index.js";
import { todo } from "../../test/fixtures.js";

/** A todo as a database might return it, with a field that callers must not see. */
const row = { ...todo, passwordHash: "secret" };

describe("item", () => {
  const { shape, schema } = item(TodoSchema);

  it("takes the envelope off", () => {
    expect(schema.parse({ success: true, data: todo, meta: {} })).toEqual(todo);
  });

  it("puts the envelope on and drops fields the contract does not name", () => {
    expect(schema.encode(row)).toEqual({ success: true, data: todo, meta: {} });
  });

  it("ignores a meta field added later", () => {
    expect(schema.parse({ success: true, data: todo, meta: { took: 3 } })).toEqual(todo);
  });

  it.each([
    ["a failure", { success: false, data: todo, meta: {} }],
    ["data of another type", { success: true, data: { id: 1 }, meta: {} }],
    ["a bare value", todo],
  ])("rejects %s", (_reason, response) => {
    expect(schema.safeParse(response).success).toBe(false);
  });

  it("refuses to send a value that does not match", () => {
    expect((): void => void schema.encode({ ...todo, title: "" })).toThrow(z.ZodError);
  });

  it("knows its shape", () => {
    expect(shape).toBe("item");
    expectTypeOf(shape).toEqualTypeOf<"item">();
  });
});

describe("page", () => {
  const { shape, schema } = page(TodoSchema);
  const meta = { nextCursor: "abc", limit: 20 };

  it("gives a caller the items and the page's meta", () => {
    expect(schema.parse({ success: true, data: [todo], meta })).toEqual({ data: [todo], meta });
  });

  it("puts the envelope on and drops fields the contract does not name", () => {
    expect(schema.encode({ data: [row], meta })).toEqual({ success: true, data: [todo], meta });
  });

  it("accepts a last page, which has no next cursor", () => {
    expect(schema.safeParse({ success: true, data: [], meta: { nextCursor: null, limit: 20 } }).success).toBe(true);
  });

  it("carries the total of a numbered page", () => {
    const response = { success: true, data: [todo], meta: { nextCursor: null, limit: 20, total: 31 } };

    expect(schema.parse(response).meta.total).toBe(31);
  });

  it("rejects a list without a next cursor field", () => {
    expect(schema.safeParse({ success: true, data: [], meta: {} }).success).toBe(false);
  });

  it("knows its shape", () => {
    expect(shape).toBe("page");
    expectTypeOf(shape).toEqualTypeOf<"page">();
  });
});

describe("PageQuerySchema", () => {
  it("reads the text of a URL and fills in the page size", () => {
    expect(PageQuerySchema.parse({ limit: "5", cursor: "abc" })).toEqual({ limit: 5, cursor: "abc" });
    expect(PageQuerySchema.parse({})).toEqual({ limit: 20 });
  });

  it.each([[{ limit: "0" }], [{ limit: "101" }], [{ limit: "1.5" }], [{ limit: "many" }], [{ cursor: "" }], [{ sort: "id" }]])(
    "rejects %o",
    (query) => {
      expect(PageQuerySchema.safeParse(query).success).toBe(false);
    },
  );
});

describe("a list that also has numbered pages", () => {
  it("is read by cursor unless a page is asked for", () => {
    expect(TodoPageQuerySchema.parse({ limit: "5", cursor: "abc" })).toEqual({ limit: 5, cursor: "abc" });
    expect(TodoPageQuerySchema.parse({ page: "3", sort: "title", order: "asc" })).toEqual({
      limit: 20,
      page: 3,
      sort: "title",
      order: "asc",
    });
  });

  it.each([
    [{ page: "2", cursor: "abc" }, "cursor"],
    [{ sort: "title" }, "page"],
    [{ order: "asc", cursor: "abc" }, "page"],
    [{ page: "0" }, "page"],
    [{ page: "1", sort: "id" }, "sort"],
    [{ page: "1", order: "up" }, "order"],
  ])("rejects %o", (query, field) => {
    expect(TodoPageQuerySchema.safeParse(query).error?.issues.map(({ path }) => path.join("."))).toEqual([field]);
  });
});

describe("lastPageNumber", () => {
  it.each([
    { total: 0, last: 1 },
    { total: 10, last: 1 },
    { total: 11, last: 2 },
  ])("is $last for $total items, ten to a page", ({ total, last }) => {
    expect(lastPageNumber(total, 10)).toBe(last);
  });
});
