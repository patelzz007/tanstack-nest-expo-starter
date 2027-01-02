// The date and multi kinds (#51): a calendar day that orders by date, and a list that a filter asks whether it holds
// one of some values, through translation, evaluation, order, counts and export alike.
import type { GridFilterCondition, GridMatch, GridQuery } from "@repo/contracts";
import { describe, expect, it } from "vite-plus/test";

import { gridQuery, only } from "../../test/grid-rows.js";
import { defineGridCatalog, type GridCatalog } from "../grid-catalog.js";
import { exportTable } from "../grid-export.js";
import { translateMatch } from "../grid-predicate.js";
import { compilePredicate, facetRows, pageRows } from "../in-memory-grid.js";

/** A task with a due day, maybe none, and its tags. */
interface Task {
  readonly id: string;
  readonly due: string | null;
  readonly tags: readonly string[];
}

const TASKS: GridCatalog<Task> = defineGridCatalog<Task>(
  [
    { name: "id", kind: "text", nullable: false, sortable: true, read: (task: Task): string => task.id },
    { name: "due", kind: "date", nullable: true, sortable: true, read: (task: Task): string | null => task.due },
    {
      name: "tags",
      kind: "multi",
      nullable: true,
      sortable: false,
      read: (task: Task): string | null => (task.tags.length === 0 ? null : task.tags.join(", ")),
      readList: (task: Task): readonly string[] => task.tags,
    },
  ],
  { search: ["id", "tags"], id: "id" },
);

const SAMPLE: readonly Task[] = [
  { id: "a", due: "2026-03-07", tags: ["Ops", "billing"] },
  { id: "b", due: "2026-11-19", tags: [] },
  { id: "c", due: null, tags: ["ops"] },
  { id: "d", due: "2026-03-10", tags: ["Ops", "Ops"] },
];

/** The ids of the sample tasks that a match matches. */
function idsMatching(match: GridMatch): string[] {
  const translation = translateMatch(match, TASKS, "body");
  if (!translation.ok) throw new Error(JSON.stringify(translation.errors));
  return SAMPLE.filter(compilePredicate(translation.value, TASKS)).map(({ id }: Task): string => id);
}

/** The ids of the sample tasks that one condition matches. */
const matching = (condition: GridFilterCondition): string[] => idsMatching({ filter: only(condition), search: "" });

/** The ids of the sample tasks on the first page of a query. */
const pageIds = (query: GridQuery): string[] => pageRows(SAMPLE, TASKS, query).rows.map(({ id }: Task): string => id);

/** The field errors of one condition that does not translate. */
function errorsOf(condition: GridFilterCondition): Record<string, string[]> {
  const translation = translateMatch({ filter: only(condition), search: "" }, TASKS, "body");
  if (translation.ok) throw new Error("It translated");
  return translation.errors;
}

describe("a date field", () => {
  it.each<[string, GridFilterCondition, string[]]>([
    ["eq", { kind: "condition", field: "due", operator: "eq", value: "2026-03-07" }, ["a"]],
    ["neq, which keeps empty days", { kind: "condition", field: "due", operator: "neq", value: "2026-03-07" }, ["b", "c", "d"]],
    ["lt", { kind: "condition", field: "due", operator: "lt", value: "2026-03-10" }, ["a"]],
    ["lte", { kind: "condition", field: "due", operator: "lte", value: "2026-03-10" }, ["a", "d"]],
    ["gt", { kind: "condition", field: "due", operator: "gt", value: "2026-03-07" }, ["b", "d"]],
    ["gte", { kind: "condition", field: "due", operator: "gte", value: "2026-03-10" }, ["b", "d"]],
    [
      "between, both ends included",
      { kind: "condition", field: "due", operator: "between", from: "2026-03-01", to: "2026-03-10" },
      ["a", "d"],
    ],
    ["in", { kind: "condition", field: "due", operator: "in", values: ["2026-11-19", "2027-01-01"] }, ["b"]],
    ["isEmpty", { kind: "condition", field: "due", operator: "isEmpty" }, ["c"]],
    ["isNotEmpty", { kind: "condition", field: "due", operator: "isNotEmpty" }, ["a", "b", "d"]],
  ])("filters by %s", (_name, condition, ids) => {
    expect(matching(condition)).toEqual(ids);
  });

  it("takes calendar days only, and no text operators", () => {
    expect(errorsOf({ kind: "condition", field: "due", operator: "gt", value: "7 March" })).toEqual({
      "body.filter.children.0.value": ["The column due holds date values"],
    });
    expect(errorsOf({ kind: "condition", field: "due", operator: "between", from: 1, to: "2026-13-01" })).toEqual({
      "body.filter.children.0.from": ["The column due holds date values"],
      "body.filter.children.0.to": ["The column due holds date values"],
    });
    expect(errorsOf({ kind: "condition", field: "due", operator: "contains", value: "2026" })).toEqual({
      "body.filter.children.0.operator": ["The column due does not take contains"],
    });
  });

  it("sorts by day, the empty day where the sort puts it", () => {
    expect(pageIds(gridQuery({ sorting: [{ field: "due", direction: "asc", nulls: "last" }] }))).toEqual(["a", "d", "b", "c"]);
    expect(pageIds(gridQuery({ sorting: [{ field: "due", direction: "desc", nulls: "first" }] }))).toEqual(["c", "b", "d", "a"]);
  });
});

describe("a multi field", () => {
  it.each<[string, GridFilterCondition, string[]]>([
    [
      "in: holds at least one of them",
      { kind: "condition", field: "tags", operator: "in", values: ["billing", "ops"] },
      ["a", "c"],
    ],
    ["in, exactly as written", { kind: "condition", field: "tags", operator: "in", values: ["Ops"] }, ["a", "d"]],
    [
      "notIn: holds none of them, or nothing",
      { kind: "condition", field: "tags", operator: "notIn", values: ["Ops"] },
      ["b", "c"],
    ],
    ["isEmpty: an empty list", { kind: "condition", field: "tags", operator: "isEmpty" }, ["b"]],
    ["isNotEmpty", { kind: "condition", field: "tags", operator: "isNotEmpty" }, ["a", "c", "d"]],
  ])("filters by %s", (_name, condition, ids) => {
    expect(matching(condition)).toEqual(ids);
  });

  it("takes only the set operators and emptiness, with text values", () => {
    expect(errorsOf({ kind: "condition", field: "tags", operator: "eq", value: "ops" })).toEqual({
      "body.filter.children.0.operator": ["The column tags does not take eq"],
    });
    expect(errorsOf({ kind: "condition", field: "tags", operator: "contains", value: "op" })).toEqual({
      "body.filter.children.0.operator": ["The column tags does not take contains"],
    });
    expect(errorsOf({ kind: "condition", field: "tags", operator: "in", values: [1] })).toEqual({
      "body.filter.children.0.values.0": ["The column tags holds multi values"],
    });
  });

  it("is found by the search when one of its values has the text, without regard to capitals", () => {
    expect(idsMatching({ filter: null, search: "BILL" })).toEqual(["a"]);
    expect(idsMatching({ filter: null, search: "ops" })).toEqual(["a", "c", "d"]);
  });

  it("counts the rows that hold each value, without the list's own filter but under the others", () => {
    const match: GridMatch = {
      filter: {
        kind: "group",
        combinator: "and",
        children: [
          { kind: "condition", field: "tags", operator: "in", values: ["billing"] },
          { kind: "condition", field: "id", operator: "neq", value: "a" },
        ],
      },
      search: "",
    };
    // Without tags in billing, but with id other than a: b (no tags), c (ops) and d (Ops twice, one row).
    expect(facetRows(SAMPLE, TASKS, { match, fields: ["tags"] }).facets).toEqual([
      {
        field: "tags",
        values: [
          { value: "ops", count: 1 },
          { value: "Ops", count: 1 },
          { value: null, count: 1 },
        ],
        otherCount: 0,
      },
    ]);
  });

  it("counts each value a row holds once, and an empty list as empty", () => {
    const { facets } = facetRows(SAMPLE, TASKS, { match: { filter: null, search: "" }, fields: ["tags"] });

    expect(facets).toEqual([
      {
        field: "tags",
        values: [
          { value: "Ops", count: 2 },
          { value: "billing", count: 1 },
          { value: "ops", count: 1 },
          { value: null, count: 1 },
        ],
        otherCount: 0,
      },
    ]);
  });

  it("is exported as its values joined, and a date as its day", () => {
    const table = exportTable(SAMPLE, TASKS, {
      sorting: [],
      filter: null,
      search: "",
      columns: [
        { field: "due", header: "Due" },
        { field: "tags", header: "Tags" },
      ],
      timeZone: "UTC",
    });

    expect([...table.rows]).toEqual([
      ["2026-03-07", "Ops, billing"],
      ["2026-11-19", ""],
      ["", "ops"],
      ["2026-03-10", "Ops, Ops"],
    ]);
  });
});
