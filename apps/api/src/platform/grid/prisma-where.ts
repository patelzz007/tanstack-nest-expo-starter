// The translated query in Prisma's own grammar, for the database adapters that #35 brings: a `where` object and an
// `orderBy` list. Both are data built from fields of the catalog only, so a request never becomes SQL text (spec §5.3,
// §10). The in-memory adapter evaluates the same translation, so both read a query alike.
import type { GridOrder, GridOrderKey } from "./grid-order.js";
import type { GridPredicate } from "./grid-predicate.js";

/** One field's test in Prisma's grammar, such as `{ contains: "milk", mode: "insensitive" }`. */
export interface PrismaScalarFilter {
  readonly equals?: string | number | boolean;
  readonly lt?: string | number | boolean;
  readonly lte?: string | number | boolean;
  readonly gt?: string | number | boolean;
  readonly gte?: string | number | boolean;
  readonly in?: readonly (string | number)[];
  readonly contains?: string;
  readonly startsWith?: string;
  readonly endsWith?: string;
  readonly mode?: "insensitive";
}

/** A Prisma `where` object: `AND`, `OR` and `NOT` of others, or one field's filter, where `null` means empty. */
export interface PrismaWhere {
  readonly [key: string]: readonly PrismaWhere[] | PrismaWhere | PrismaScalarFilter | null;
}

/** One entry of a Prisma `orderBy` list. */
export interface PrismaOrderBy {
  readonly [field: string]: { readonly sort: "asc" | "desc"; readonly nulls: "first" | "last" };
}

/** The `where` object of a predicate. Every row matches `{}`. */
export function toPrismaWhere(predicate: GridPredicate): PrismaWhere {
  switch (predicate.kind) {
    case "all":
      return {};
    case "and":
      return { AND: predicate.children.map(toPrismaWhere) };
    case "or":
      return { OR: predicate.children.map(toPrismaWhere) };
    case "not":
      return { NOT: toPrismaWhere(predicate.child) };
    case "null":
      return { [predicate.field]: null };
    case "in":
      return { [predicate.field]: { in: predicate.values } };
    case "text":
      return { [predicate.field]: { [predicate.op]: predicate.value, mode: "insensitive" } };
    case "compare":
      return { [predicate.field]: { [predicate.op]: predicate.value } };
  }
}

/** The `orderBy` list of an order. */
export function toPrismaOrderBy(order: GridOrder): PrismaOrderBy[] {
  return order.map(({ field, direction, nulls }: GridOrderKey): PrismaOrderBy => ({ [field]: { sort: direction, nulls } }));
}
