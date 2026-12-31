import { describe, expect, it } from "vite-plus/test";

import {
  contract,
  encodeOutput,
  type GeneratedRecord,
  GeneratedRecordSchema,
  gridContract,
  listEndpoints,
  parseInput,
  parseOutput,
  type Todo,
  TodoBulkRemoveSchema,
  TodoBulkUpdateSchema,
} from "../index.js";

const ID = "0B0F3F4E-6C1D-4D3A-9A53-2F7F5F1F7A10";
const todo: Todo = { id: ID.toLowerCase(), title: "Milk", done: false, createdAt: 1, updatedAt: 2 };
const record: GeneratedRecord = {
  id: "GR-0000001",
  index: 0,
  name: "Kavoru Telin",
  region: "APAC",
  status: "ACTIVE",
  amount: 125_00,
  quantity: 3,
  score: null,
  active: true,
  createdAt: 1_767_225_600_000,
};
const query = {
  sorting: [],
  filter: null,
  search: "",
  pagination: { kind: "cursor", cursor: null, pageSize: 50 },
  grouping: [],
};

describe("gridContract", () => {
  it("reads with QUERY and changes with POST, never offline, on paths the todos' own endpoints do not take", () => {
    const routes = listEndpoints(gridContract).map(({ method, path, queueable }) => ({ method, path, queueable }));
    const taken = new Set(listEndpoints(contract).map(({ method, path }) => `${method} ${path}`));

    expect(routes).toEqual([
      { method: "QUERY", path: "/todos/grid", queueable: false },
      { method: "QUERY", path: "/todos/grid/facets", queueable: false },
      { method: "QUERY", path: "/todos/grid/export", queueable: false },
      { method: "POST", path: "/todos/grid/update", queueable: false },
      { method: "POST", path: "/todos/grid/remove", queueable: false },
      { method: "QUERY", path: "/grid-fixtures/records", queueable: false },
    ]);
    expect(routes.filter(({ method, path }) => taken.has(`${method} ${path}`))).toEqual([]);
  });

  it("answers a page of todos and a page of generated records in the success envelope", () => {
    const todos = { rows: [todo], total: 1, nextCursor: null };
    const records = { rows: [record], total: 1_000_000, nextCursor: "next" };

    expect(parseOutput(gridContract.todoGrid.page, encodeOutput(gridContract.todoGrid.page, todos))).toEqual(todos);
    expect(encodeOutput(gridContract.generatedRecords.page, records)).toEqual({ success: true, data: records, meta: {} });
  });

  it("reads a grid query in the body of a read", () => {
    expect(parseInput(gridContract.todoGrid.page, { body: query })).toEqual({ body: query });
    expect(() => parseInput(gridContract.todoGrid.page, { body: { ...query, grouping: undefined } })).toThrow();
  });

  it("exports todos as a CSV file", () => {
    expect(gridContract.todoGrid.export).toMatchObject({ kind: "download", mediaType: "text/csv", fileName: "todos.csv" });
  });
});

describe("the bulk changes of todos", () => {
  it("name todos by their ID, in small letters", () => {
    const update = TodoBulkUpdateSchema.parse({ selection: { kind: "explicit", ids: [ID] }, changes: { done: true } });

    expect(update).toEqual({ selection: { kind: "explicit", ids: [ID.toLowerCase()] }, changes: { done: true } });
    expect(TodoBulkRemoveSchema.safeParse({ selection: { kind: "explicit", ids: ["not-an-id"] } }).success).toBe(false);
  });

  it("change only whether a todo is done", () => {
    const selection = { kind: "all-matching", match: { filter: null, search: "" }, excluded: [], expectedCount: 2 };

    expect(TodoBulkUpdateSchema.safeParse({ selection, changes: { done: false } }).success).toBe(true);
    expect(TodoBulkUpdateSchema.safeParse({ selection, changes: { title: "All" } }).success).toBe(false);
    expect(TodoBulkUpdateSchema.safeParse({ selection, changes: {} }).success).toBe(false);
  });
});

describe("GeneratedRecordSchema", () => {
  it("reads a generated record, with or without a score", () => {
    expect(GeneratedRecordSchema.parse(record)).toEqual(record);
    expect(GeneratedRecordSchema.parse({ ...record, score: 99.5 }).score).toBe(99.5);
  });

  it.each([{ id: "GR-1" }, { region: "MARS" }, { quantity: 0 }, { score: 101 }, { amount: 1.5 }])(
    "refuses a record with %j",
    (change) => {
      expect(GeneratedRecordSchema.safeParse({ ...record, ...change }).success).toBe(false);
    },
  );
});
