import {
  GRID_FILTER_MAX_CHILDREN,
  GRID_FILTER_MAX_DEPTH,
  type GridFilterCondition,
  type GridFilterGroup,
  GridFilterGroupSchema,
  type GridFilterNode,
} from "@repo/contracts";
import { describe, expect, it } from "vite-plus/test";
import { z } from "zod";

import { only, ROWS } from "../../test/grid-rows.js";
import { translateSorting } from "../grid-order.js";
import { type GridPredicate, translateMatch } from "../grid-predicate.js";
import { toPrismaOrderBy, toPrismaWhere } from "../prisma-where.js";

/** The predicate of a filter that translates. */
function predicateOf(filter: GridFilterGroup | null, search = ""): GridPredicate {
  const translation = translateMatch({ filter, search }, ROWS, "body");
  if (!translation.ok) throw new Error(JSON.stringify(translation.errors));
  return translation.value;
}

describe("toPrismaWhere", () => {
  it("writes each test in Prisma's grammar, text tests without regard to capitals", () => {
    const filter: GridFilterGroup = {
      kind: "group",
      combinator: "or",
      children: [
        { kind: "condition", field: "amount", operator: "between", from: 1, to: 9 },
        { kind: "condition", field: "id", operator: "in", values: ["a"] },
        { kind: "condition", field: "nick", operator: "neq", value: "x" },
        { kind: "condition", field: "name", operator: "startsWith", value: "Al" },
      ],
    };

    expect(toPrismaWhere(predicateOf(filter, "ee"))).toEqual({
      AND: [
        {
          OR: [
            { AND: [{ amount: { gte: 1 } }, { amount: { lte: 9 } }] },
            { id: { in: ["a"] } },
            { OR: [{ NOT: { nick: { equals: "x" } } }, { nick: null }] },
            { name: { startsWith: "Al", mode: "insensitive" } },
          ],
        },
        { OR: [{ name: { contains: "ee", mode: "insensitive" } }, { nick: { contains: "ee", mode: "insensitive" } }] },
      ],
    });
  });

  it("matches every row with an empty object", () => {
    expect(toPrismaWhere(predicateOf(null))).toEqual({});
  });
});

describe("toPrismaOrderBy", () => {
  it("lists the fields with their direction and where empty values go, the unique field last", () => {
    const order = translateSorting([{ field: "score", direction: "desc", nulls: "first" }], ROWS, "body.sorting");
    if (!order.ok) throw new Error("It did not translate");

    expect(toPrismaOrderBy(order.value)).toEqual([
      { score: { sort: "desc", nulls: "first" } },
      { id: { sort: "asc", nulls: "last" } },
    ]);
  });
});

// A property test without a library: trees from a seeded generator, so a failure is the same on every run.

/** A generator of numbers from 0 up to 1, the same for the same seed (mulberry32). */
function randomFrom(seed: number): () => number {
  let state = seed;
  return (): number => {
    state = (state + 0x6d_2b_79_f5) | 0;
    let value = Math.imul(state ^ (state >>> 15), 1 | state);
    value = (value + Math.imul(value ^ (value >>> 7), 61 | value)) ^ value;
    return ((value ^ (value >>> 14)) >>> 0) / 4_294_967_296;
  };
}

const ALLOWED = [...ROWS.fields.keys()];
const OUTSIDE = ["secret", "password", "AND", "hasOwnProperty", "toString", "name.first"];
type ValueOperator = "eq" | "neq" | "lt" | "lte" | "gt" | "gte" | "contains" | "notContains" | "startsWith" | "endsWith";
const OPERATORS: readonly ValueOperator[] = [
  "eq",
  "neq",
  "lt",
  "lte",
  "gt",
  "gte",
  "contains",
  "notContains",
  "startsWith",
  "endsWith",
];
const SETS: readonly ("in" | "notIn")[] = ["in", "notIn"];
const EMPTINESS: readonly ("isEmpty" | "isNotEmpty")[] = ["isEmpty", "isNotEmpty"];

/** One of the items. */
function pick<TItem>(random: () => number, items: readonly TItem[]): TItem {
  const item = items.at(Math.floor(random() * items.length));
  if (item === undefined) throw new Error("Nothing to pick");
  return item;
}

/** A value of any kind. */
function anyValue(random: () => number): string | number | boolean {
  const roll = random();
  if (roll < 0.33) return "x";
  return roll < 0.66 ? Math.round(random() * 100) : random() > 0.5;
}

/** A condition on any field, allowed or not, with any operator and values. */
function anyCondition(random: () => number): GridFilterCondition {
  const field = random() < 0.97 ? pick(random, ALLOWED) : pick(random, OUTSIDE);
  const roll = random();
  if (roll < 0.1) return { kind: "condition", field, operator: pick(random, EMPTINESS) };
  if (roll < 0.2) return { kind: "condition", field, operator: pick(random, SETS), values: [Math.round(random() * 9), "y"] };
  if (roll < 0.3) return { kind: "condition", field, operator: "between", from: 1, to: 2 };
  const operator = pick(random, OPERATORS);
  if (operator === "eq" || operator === "neq") return { kind: "condition", field, operator, value: anyValue(random) };
  if (operator === "lt" || operator === "lte" || operator === "gt" || operator === "gte") {
    return { kind: "condition", field, operator, value: Math.round(random() * 100) };
  }
  return { kind: "condition", field, operator, value: "e" };
}

/** A group nested at most to the contract's depth. */
function anyGroup(random: () => number, level: number): GridFilterGroup {
  const size = 1 + Math.floor(random() * 4);
  const children = Array.from({ length: Math.min(size, GRID_FILTER_MAX_CHILDREN) }, (): GridFilterNode =>
    level < GRID_FILTER_MAX_DEPTH && random() < 0.3 ? anyGroup(random, level + 1) : anyCondition(random),
  );
  return { kind: "group", combinator: random() < 0.5 ? "and" : "or", children };
}

/** Every field a filter names. */
function fieldsOf(node: GridFilterNode): string[] {
  return node.kind === "condition" ? [node.field] : node.children.flatMap(fieldsOf);
}

/** Every field a predicate names. */
function predicateFields(predicate: GridPredicate): string[] {
  switch (predicate.kind) {
    case "all":
      return [];
    case "and":
    case "or":
      return predicate.children.flatMap(predicateFields);
    case "not":
      return predicateFields(predicate.child);
    default:
      return [predicate.field];
  }
}

const WhereJson = z.record(z.string(), z.json());

/** Every key of a `where` object, at any depth, except those inside one field's filter. */
function whereKeys(where: z.infer<typeof WhereJson>): string[] {
  return Object.entries(where).flatMap(([key, value]): string[] => {
    if (key === "AND" || key === "OR") return [key, ...z.array(WhereJson).parse(value).flatMap(whereKeys)];
    if (key === "NOT") return [key, ...whereKeys(WhereJson.parse(value))];
    return [key];
  });
}

describe("the translation, for any filter within the contract's bounds", () => {
  const RUNS = 2000;
  const allowed = new Set(ALLOWED);

  it("names only fields of the allow-list, in the predicate and in the Prisma where object", () => {
    const random = randomFrom(51);
    let translated = 0;

    for (let run = 0; run < RUNS; run += 1) {
      const filter = GridFilterGroupSchema.parse(anyGroup(random, 1));
      const translation = translateMatch({ filter, search: random() < 0.5 ? "" : "e" }, ROWS, "body");
      const named = fieldsOf(filter);

      if (named.some((field: string): boolean => !allowed.has(field))) expect(translation.ok).toBe(false);
      if (!translation.ok) continue;

      translated += 1;
      expect(predicateFields(translation.value).filter((field: string): boolean => !allowed.has(field))).toEqual([]);
      const keys = whereKeys(WhereJson.parse(JSON.parse(JSON.stringify(toPrismaWhere(translation.value)))));
      expect(keys.filter((key: string): boolean => !allowed.has(key) && key !== "AND" && key !== "OR" && key !== "NOT")).toEqual(
        [],
      );
    }

    // Enough of the trees are valid for the property to say something.
    expect(translated).toBeGreaterThan(RUNS / 20);
  });

  it("is the same for the same filter", () => {
    const random = randomFrom(7);
    const filter = GridFilterGroupSchema.parse(anyGroup(random, 1));

    expect(translateMatch({ filter, search: "" }, ROWS, "body")).toEqual(translateMatch({ filter, search: "" }, ROWS, "body"));
  });
});

describe("a filter outside the contract's bounds", () => {
  it("never reaches the translation, because the contract refuses it", () => {
    let deep: GridFilterGroup = only({ kind: "condition", field: "id", operator: "isEmpty" });
    for (let level = 1; level <= GRID_FILTER_MAX_DEPTH; level += 1) deep = { kind: "group", combinator: "and", children: [deep] };
    const wide: GridFilterGroup = {
      kind: "group",
      combinator: "or",
      children: Array.from({ length: GRID_FILTER_MAX_CHILDREN + 1 }, (): GridFilterCondition => ({
        kind: "condition",
        field: "id",
        operator: "isEmpty",
      })),
    };

    expect(GridFilterGroupSchema.safeParse(deep).success).toBe(false);
    expect(GridFilterGroupSchema.safeParse(wide).success).toBe(false);
  });
});
