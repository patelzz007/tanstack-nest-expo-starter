// The allow-list of a grid (spec §5.3, §10): the fields a server lets a grid query filter, search, sort and export,
// what kind of value each holds, and how to read it from a stored row. A query that names anything else is refused
// before it reaches storage, so a field name from a request is never used to look anything up.

/** A value a grid compares, sorts, counts or exports. */
export type GridScalar = string | number | boolean | null;

/**
 * What a field holds, which decides the operators it takes (`GRID_OPERATORS_BY_KIND` of `@repo/contracts`): an instant
 * is epoch milliseconds, a date the text of a calendar day (`YYYY-MM-DD`), and a multi field a list of texts, such as
 * the tags of a row. A text field with a fixed set of values (an enum) is text.
 */
export type GridFieldKind = "text" | "number" | "instant" | "boolean" | "date" | "multi";

/**
 * How a field is aggregated (#51, analytics): as a number, or as money in whole minor units of one ISO 4217 currency.
 * The catalog says so, never a request, so a client cannot turn a count into money.
 */
export type GridMeasureKind = { readonly kind: "number" } | { readonly kind: "money"; readonly currency: string };

/** One field of the allow-list. */
export interface GridFieldSpec<TRow> {
  readonly name: string;
  readonly kind: GridFieldKind;
  /** Whether a stored row may lack a value. Only then may a query test for an empty value. */
  readonly nullable: boolean;
  /** Whether a query may sort by it. */
  readonly sortable: boolean;
  /** Its value in a stored row. A multi field gives its values joined with ", ", as an export writes them. */
  readonly read: (row: TRow) => GridScalar;
  /**
   * The values of a multi field in a stored row; none for an empty list. Set for a multi field, and only for one: its
   * filters and the search test each value, and its counts count each.
   */
  readonly readList?: (row: TRow) => readonly string[];
  /**
   * Its text in an export, when that is not the value itself: the words the grid shows for a boolean, say. Filters,
   * sorts and counts still use `read`.
   */
  readonly exportText?: (row: TRow) => string;
  /** Whether a grid may group its rows by it (analytics). Not unless set. */
  readonly groupable?: boolean;
  /**
   * How a grid may sum, average, or take the lowest or highest of it (analytics), on a number field only. Without it a
   * field can still be counted.
   */
  readonly measure?: GridMeasureKind;
}

/** Everything a server lets a grid query use, by field name. */
export interface GridCatalog<TRow> {
  readonly fields: ReadonlyMap<string, GridFieldSpec<TRow>>;
  /** The text fields the global search looks in. */
  readonly searchFields: readonly GridFieldSpec<TRow>[];
  /** A sortable field that no two rows share. It ends every order, so that pages never repeat or skip a row. */
  readonly idField: GridFieldSpec<TRow>;
  /**
   * The field that holds a row's parent id (#51, D3), when the rows form a tree: empty at the top level. A page then
   * holds one level, and a row stays when it or a row under it matches.
   */
  readonly parentField?: GridFieldSpec<TRow>;
}

/**
 * The kinds the analytics do not group by: a list has no one value to group by, and the groups order values as text or
 * numbers only.
 */
const UNGROUPED_KINDS: ReadonlySet<GridFieldKind> = new Set<GridFieldKind>(["date", "multi"]);

/** Names that would collide with a `where` object's own keys. */
const RESERVED: ReadonlySet<string> = new Set(["AND", "OR", "NOT", "__proto__", "constructor", "prototype"]);

/** A field of the list by its name. Fails when there is none, which is a mistake in the catalog, not in a request. */
function fieldNamed<TRow>(fields: ReadonlyMap<string, GridFieldSpec<TRow>>, name: string): GridFieldSpec<TRow> {
  const spec = fields.get(name);
  if (spec === undefined) throw new Error(`The grid catalog has no field ${name}`);

  return spec;
}

/**
 * The allow-list of a grid. `search` names the text fields the global search looks in, `id` the unique field that
 * ends every order, and `parent`, for tree rows, the text field that holds a row's parent id. A catalog that breaks
 * these rules throws when the module loads.
 */
export function defineGridCatalog<TRow>(
  fields: readonly GridFieldSpec<TRow>[],
  options: { readonly search: readonly string[]; readonly id: string; readonly parent?: string | null },
): GridCatalog<TRow> {
  const byName = new Map<string, GridFieldSpec<TRow>>();
  for (const spec of fields) {
    if (RESERVED.has(spec.name) || byName.has(spec.name)) throw new Error(`The grid field ${spec.name} is reserved or repeated`);
    if (spec.measure !== undefined && spec.kind !== "number")
      throw new Error(`The grid field ${spec.name} is aggregated but holds no numbers`);
    if (spec.measure?.kind === "money" && !/^[A-Z]{3}$/u.test(spec.measure.currency)) {
      throw new Error(`The grid field ${spec.name} names no ISO 4217 currency`);
    }
    if ((spec.kind === "multi") !== (spec.readList !== undefined)) {
      throw new Error(`The grid field ${spec.name} reads a list if and only if it is a multi field`);
    }
    if (spec.kind === "multi" && spec.sortable) throw new Error(`The grid field ${spec.name} holds a list, which does not sort`);
    if (spec.groupable === true && UNGROUPED_KINDS.has(spec.kind)) {
      throw new Error(`The grid field ${spec.name} holds ${spec.kind} values, which the analytics do not group by`);
    }
    byName.set(spec.name, spec);
  }

  const searchFields = options.search.map((name: string): GridFieldSpec<TRow> => fieldNamed(byName, name));
  if (searchFields.some((spec: GridFieldSpec<TRow>): boolean => spec.kind !== "text" && spec.kind !== "multi")) {
    throw new Error("The global search looks in text and multi fields only");
  }
  const idField = fieldNamed(byName, options.id);
  if (!idField.sortable || idField.nullable) throw new Error("The id field must be sortable and never empty");
  if (options.parent === undefined || options.parent === null) return { fields: byName, searchFields, idField };
  const parentField = fieldNamed(byName, options.parent);
  if (parentField.kind !== "text" || !parentField.nullable || parentField === idField) {
    throw new Error("The parent field must be a text field other than the id, empty at the top level");
  }

  return { fields: byName, searchFields, idField, parentField };
}
