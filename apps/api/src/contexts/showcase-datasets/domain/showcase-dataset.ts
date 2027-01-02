// A dataset of the admin showcase (#51, the owner's decision that sorting, filtering and search run on the server): its
// rows, the fields a grid may use, and the changes made to its rows since the API started. A change is checked against
// the field rules here, and carries the version the editor saw, so an edit made on rows that changed since is a
// conflict rather than a silent overwrite. Changes live in memory only: a restart brings back the stored rows.

/** A value in a row, as JSON. */
export type DatasetJson = string | number | boolean | null | DatasetJson[] | { [key: string]: DatasetJson };

/** A row: field names to values. */
export type DatasetRow = Record<string, DatasetJson>;

/** A value a change may set. */
export type DatasetCellValue = string | number | boolean | null;

/**
 * What a field holds. An instant is epoch milliseconds, a date the text of a calendar day (`YYYY-MM-DD`), and a multi
 * field a list of texts, such as a row's tags.
 */
export type DatasetFieldKind = "text" | "number" | "instant" | "boolean" | "date" | "multi";

/** One field of the dataset's allow-list. */
/** How a number field is aggregated: as a number, or as money in whole minor units of one currency. */
export type DatasetMeasure = { readonly kind: "number" } | { readonly kind: "money"; readonly currency: string };

export interface DatasetField {
  readonly name: string;
  readonly kind: DatasetFieldKind;
  readonly nullable: boolean;
  readonly sortable: boolean;
  readonly searchable: boolean;
  readonly facetable: boolean;
  readonly editable: boolean;
  /** The only values a text field takes, when it is a choice; otherwise `null`. */
  readonly options: readonly string[] | null;
  /** Whether a grid may group the rows by it. */
  readonly groupable: boolean;
  /** How a grid may aggregate it, on a number field only, or `null`. */
  readonly measure: DatasetMeasure | null;
}

/** How a change of a row ended. */
export type DatasetChangeOutcome =
  | { readonly kind: "applied"; readonly version: number }
  | { readonly kind: "missing" }
  | { readonly kind: "conflict"; readonly version: number }
  | { readonly kind: "rejected"; readonly issues: ReadonlyMap<string, string> };

/** A value an added row may hold: one value, or the texts of a list field. */
export type DatasetNewValue = DatasetCellValue | readonly string[];

/** How a change of many rows ended: how many it changed, or why none was. */
export type DatasetChangeManyOutcome =
  | { readonly kind: "applied"; readonly changed: number }
  | { readonly kind: "rejected"; readonly issues: ReadonlyMap<string, string> };

/** How an added row ended: its id and first version, or why it was refused. */
/** Where an added row or a copy goes: right after the row with this id, first when `null`, last when left out. */
export type DatasetPlace = string | null | undefined;

/** Why a row cannot go after a row: the dataset holds none with that id. */
const NO_SUCH_ROW = "No row has this id";

export type DatasetAddOutcome =
  | { readonly kind: "applied"; readonly rowId: string; readonly version: number }
  | { readonly kind: "rejected"; readonly issues: ReadonlyMap<string, string> }
  | { readonly kind: "misplaced"; readonly issue: string };

/** How a removal ended. */
export type DatasetRemoveOutcome =
  | { readonly kind: "applied" }
  | { readonly kind: "missing" }
  | { readonly kind: "conflict"; readonly version: number };

/** How a restore ended: the row back at its next version, or no removed row with the id. */
export type DatasetRestoreOutcome =
  | { readonly kind: "applied"; readonly rowId: string; readonly version: number }
  | { readonly kind: "missing" };

/**
 * How a move of a row in the manual order ended: the row's version after it, a row it does not hold, a version the row
 * is no longer at, a dataset with no manual order, or a place it cannot take (before a row it does not hold, or itself).
 */
export type DatasetMoveOutcome =
  | { readonly kind: "applied"; readonly version: number }
  | { readonly kind: "missing" }
  | { readonly kind: "conflict"; readonly version: number }
  | { readonly kind: "unordered" }
  | { readonly kind: "rejected"; readonly issue: string };

/** What the dataset is made from. */
export interface DatasetDefinition {
  readonly id: string;
  /** The field no two rows share. */
  readonly rowId: string;
  /** The text field that holds a row's parent id when the rows form a tree, or `null` (#51, D3). */
  readonly parentField?: string | null;
  /**
   * The number field that holds each row's place in a manual order (1 first), or `null`: a grid sorts by it to show
   * that order, and only a move changes it.
   */
  readonly orderField?: string | null;
  readonly fields: readonly DatasetField[];
  readonly rows: readonly DatasetRow[];
  /** The rule a written row passes through, such as fields worked out from others; none by default. */
  readonly afterWrite?: DatasetWriteRule | null;
  /** The rule every written row must keep, such as a limit a manager must approve past; none by default. */
  readonly guard?: DatasetWriteGuard | null;
  /** The rule that works other rows out again after a write, such as a parent's score from its children's; none by default. */
  readonly rollUp?: DatasetRollUp | null;
}

/**
 * A domain rule a row passes through on every write (a change, an added row, a copy), told the fields the write set:
 * it answers the row to store, such as one whose worked-out fields follow their inputs. Editable marks do not apply to
 * what it sets.
 */
export type DatasetWriteRule = (row: DatasetRow, changed: ReadonlySet<string>) => DatasetRow;

/**
 * A domain rule every written row (changed, added or copied) must keep: it answers, by field, why the row as it would
 * be stored breaks it, and no entry when it does not. A row that breaks it is not written.
 */
export type DatasetWriteGuard = (row: DatasetRow) => ReadonlyMap<string, string>;

/**
 * A domain rule over other rows than the one written, such as a tree whose parents are scored from their children:
 * `refused` answers, by field, why a write that sets `changed` on `row` is not made (a field the rule works out for
 * that row), and `above` the rows it works out again over `rows`, the dataset after a write of `from` (changed,
 * added, copied, removed or put back). Each row it answers replaces the row of its id, at its next version.
 */
export interface DatasetRollUp {
  readonly refused: (row: DatasetRow, changed: ReadonlySet<string>) => ReadonlyMap<string, string>;
  readonly above: (rows: readonly DatasetRow[], from: DatasetRow) => readonly DatasetRow[];
}

/** A dataset that breaks its own rules: a mistake in the stored data, found when it is loaded. */
export class DatasetDefinitionError extends Error {
  public override readonly name: string = "DatasetDefinitionError";
}

/** Whether a value is text. */
export function isDatasetText(value: DatasetJson | undefined): value is string {
  return value === String(value);
}

/** The text of a calendar day: four digits of the year, two of the month and two of the day. */
const CALENDAR_DAY = /^\d{4}-(?:0[1-9]|1[0-2])-(?:0[1-9]|[12]\d|3[01])$/u;

/** Whether a value is the text of a calendar day, such as `2026-03-07`. */
export function isDatasetDay(value: DatasetJson | undefined): value is string {
  return isDatasetText(value) && CALENDAR_DAY.test(value);
}

/** Whether a value is a list, as the JSON of a list field is: an object whose prototype is the array one. */
export function isDatasetJsonList(value: DatasetJson | undefined): value is DatasetJson[] {
  return value !== null && value !== undefined && Object.getPrototypeOf(value) === Array.prototype;
}

/** Whether a value is a finite number. */
export function isDatasetNumber(value: DatasetJson | undefined): value is number {
  return value === Number(value) && Number.isFinite(value);
}

/** The id of a row, read from its id field. */
function idOf(row: DatasetRow, rowId: string): string {
  const id = row[rowId];
  if (!isDatasetText(id) && !isDatasetNumber(id)) {
    throw new DatasetDefinitionError(`A row has no usable ${rowId}`);
  }
  return String(id);
}

/** Why one value does not fit a field of one value (not a list field, which misfitNew checks), or `null` when it does. */
function misfit(field: DatasetField, kind: Exclude<DatasetFieldKind, "multi">, value: DatasetCellValue): string | null {
  if (value === null) return field.nullable ? null : "This field cannot be empty";
  switch (kind) {
    case "text":
      if (!isDatasetText(value)) return "This field takes text";
      return field.options === null || field.options.includes(value) ? null : "This field takes one of its choices";
    case "number":
    case "instant":
      return isDatasetNumber(value) ? null : "This field takes a number";
    case "boolean":
      return value === true || value === false ? null : "This field takes true or false";
    case "date":
      return isDatasetDay(value) ? null : "This field takes a date, as YYYY-MM-DD";
  }
}

/** The rows of a dataset, as they are now, and the fields a grid and a change may use. */
export class ShowcaseDataset {
  public readonly id: string;
  public readonly rowId: string;
  /** The field that holds a row's parent id when the rows form a tree, or `null`. */
  public readonly parentField: string | null;
  /** The number field that holds each row's place in a manual order, or `null`. */
  public readonly orderField: string | null;
  public readonly fields: readonly DatasetField[];
  private readonly afterWrite: DatasetWriteRule | null;
  private readonly guard: DatasetWriteGuard | null;
  private readonly rollUp: DatasetRollUp | null;
  private readonly current: DatasetRow[];
  private readonly positions = new Map<string, number>();
  private readonly versions = new Map<string, number>();
  private readonly byName = new Map<string, DatasetField>();
  /** Every id a row has had, in the order first held: an id is never given to a second row. */
  private readonly issued = new Set<string>();
  /** Each removed row, where it stood and its version, so a removal can be undone. */
  private readonly removed = new Map<string, { readonly row: DatasetRow; readonly position: number; readonly version: number }>();

  /**
   * Fails with `DatasetDefinitionError` when two rows share an id, the id field is not an allow-listed field, or the
   * parent field is not an allow-listed text field other than the id, or the order field is not an allow-listed number
   * field other than the id.
   */
  public constructor({
    id,
    rowId,
    parentField = null,
    orderField = null,
    fields,
    rows,
    afterWrite = null,
    guard = null,
    rollUp = null,
  }: DatasetDefinition) {
    this.id = id;
    this.rowId = rowId;
    this.parentField = parentField;
    this.orderField = orderField;
    this.fields = fields;
    this.afterWrite = afterWrite;
    this.guard = guard;
    this.rollUp = rollUp;
    for (const field of fields) this.byName.set(field.name, field);
    if (!this.byName.has(rowId)) throw new DatasetDefinitionError(`The id field ${rowId} is not a field of ${id}`);
    if (parentField !== null && (parentField === rowId || this.byName.get(parentField)?.kind !== "text")) {
      throw new DatasetDefinitionError(`The parent field ${parentField} is not a text field of ${id} other than its id`);
    }
    if (orderField !== null && (orderField === rowId || this.byName.get(orderField)?.kind !== "number")) {
      throw new DatasetDefinitionError(`The order field ${orderField} is not a number field of ${id} other than its id`);
    }
    this.current = [...rows];
    for (const [position, row] of rows.entries()) {
      const key = idOf(row, rowId);
      if (this.positions.has(key)) throw new DatasetDefinitionError(`Two rows of ${id} share the id ${key}`);
      this.positions.set(key, position);
      this.issued.add(key);
    }
  }

  /** How many rows it holds. */
  public get size(): number {
    return this.current.length;
  }

  /** The rows as they are now, in their stored order. */
  public rows(): readonly DatasetRow[] {
    return this.current;
  }

  /** The version of a row: 1 until it is first changed. */
  public versionOf(rowId: string): number {
    return this.versions.get(rowId) ?? 1;
  }

  /**
   * Sets some fields of a row. Each must be an editable field, and each value must fit it (a list field takes a list of
   * texts); the id never changes. With
   * a `version`, the row must still be at it. Nothing changes unless every field is accepted.
   */
  public change(rowId: string, changes: ReadonlyMap<string, DatasetNewValue>, version: number | null): DatasetChangeOutcome {
    const position = this.positions.get(rowId);
    const row = position === undefined ? undefined : this.current.at(position);
    if (position === undefined || row === undefined) return { kind: "missing" };
    const now = this.versionOf(rowId);
    if (version !== null && version !== now) return { kind: "conflict", version: now };

    const issues = this.changeIssues(changes);
    if (issues.size > 0) return { kind: "rejected", issues };
    const refused = this.rollUp?.refused(row, new Set(changes.keys())) ?? new Map<string, string>();
    if (refused.size > 0) return { kind: "rejected", issues: refused };

    const next = this.written({ ...row, ...storedValues(changes) }, changes.keys());
    const broken = this.brokenRules(next);
    if (broken.size > 0) return { kind: "rejected", issues: broken };
    this.current.splice(position, 1, next);
    this.versions.set(rowId, now + 1);
    this.rolledUp(next);
    return { kind: "applied", version: now + 1 };
  }

  /**
   * Sets the same fields on each of some rows, under the rules of `change`, whatever their versions ("all matching":
   * the person confirmed a filter, not versions). A row it does not hold is skipped. Nothing changes unless every
   * field is accepted.
   */
  public changeMany(rowIds: readonly string[], changes: ReadonlyMap<string, DatasetNewValue>): DatasetChangeManyOutcome {
    const issues = this.changeIssues(changes);
    if (issues.size > 0) return { kind: "rejected", issues };
    let changed = 0;
    for (const rowId of new Set(rowIds)) {
      if (this.change(rowId, changes, null).kind === "applied") changed += 1;
    }
    return { kind: "applied", changed };
  }

  /**
   * Rewrites a row by a domain rule, such as a booking of a site's visits: the rule, not an editor, decides what
   * changes, so the editable marks do not apply; the id never changes. `rule` answers the new row, or `null` to leave
   * it. Answers whether the row changed; a row it does not hold is left. A change moves the row to its next version.
   */
  public revise(rowId: string, rule: (row: DatasetRow) => DatasetRow | null): boolean {
    const position = this.positions.get(rowId);
    const row = position === undefined ? undefined : this.current.at(position);
    if (position === undefined || row === undefined) return false;
    const next = rule(row);
    if (next === null) return false;
    const id = Object.entries(row).filter(([name]: [string, DatasetJson]): boolean => name === this.rowId);
    this.current.splice(position, 1, { ...next, ...Object.fromEntries(id) });
    this.versions.set(rowId, this.versionOf(rowId) + 1);
    return true;
  }

  /**
   * Moves a row in the manual order: just before `beforeRowId`, or last when that is `null`. Every row's place is then
   * numbered again from 1, in the new order, so the order field never holds a gap or a tie; each row whose place
   * changed moves to its next version. With a `version`, the moved row must still be at it. A domain rule, not an
   * edit: the order field need not be editable.
   */
  public move(rowId: string, beforeRowId: string | null, version: number | null): DatasetMoveOutcome {
    const { orderField } = this;
    if (orderField === null) return { kind: "unordered" };
    if (!this.positions.has(rowId)) return { kind: "missing" };
    const now = this.versionOf(rowId);
    if (version !== null && version !== now) return { kind: "conflict", version: now };
    if (beforeRowId === rowId) return { kind: "rejected", issue: "A row cannot go before itself" };
    if (beforeRowId !== null && !this.positions.has(beforeRowId)) return { kind: "rejected", issue: "No row has this id" };

    const others = this.inOrder(orderField).filter((id: string): boolean => id !== rowId);
    const at = beforeRowId === null ? others.length : others.indexOf(beforeRowId);
    this.numbered(orderField, [...others.slice(0, at), rowId, ...others.slice(at)]);
    return { kind: "applied", version: this.versionOf(rowId) };
  }

  /** Numbers every row's place in the manual order from 1, as `order` lists them; a row whose place changed is revised. */
  private numbered(orderField: string, order: readonly string[]): void {
    for (const [index, id] of order.entries()) {
      const place = index + 1;
      this.revise(id, (row: DatasetRow): DatasetRow | null =>
        row[orderField] === place ? null : { ...row, [orderField]: place },
      );
    }
  }

  /** Whether a row can go where `place` says: last, first, or after a row the dataset holds. */
  private canPlace(place: DatasetPlace): boolean {
    return place === undefined || place === null || this.positions.has(place);
  }

  /**
   * Puts the row just added last where `place` says: in the manual order, every place numbered again, when the dataset
   * keeps one (last there when no place is asked), and among the stored rows otherwise.
   */
  private placed(rowId: string, place: DatasetPlace): void {
    const { orderField } = this;
    if (orderField !== null) {
      const others = this.inOrder(orderField).filter((id: string): boolean => id !== rowId);
      const at = place === undefined ? others.length : place === null ? 0 : others.indexOf(place) + 1;
      this.numbered(orderField, [...others.slice(0, at), rowId, ...others.slice(at)]);
      // The row is new: its place is part of it, not a change of it.
      this.versions.delete(rowId);
      return;
    }
    if (place === undefined) return;
    const at = place === null ? 0 : this.current.findIndex((row: DatasetRow): boolean => idOf(row, this.rowId) === place) + 1;
    this.current.splice(at, 0, ...this.current.splice(-1, 1));
    this.reindexFrom(at);
  }

  /**
   * Adds a row at the end, with an id made here: the next number after the stored ids' own (`INV-0081` after
   * `INV-0080`), never one a row had before. Any field of the allow-list but the id may be given; a field left out is
   * empty (a list field an empty list), so a field that cannot be empty must be given. Nothing is added unless every
   * field is accepted. `place` puts it right after a row, or first, rather than last.
   */
  public add(values: ReadonlyMap<string, DatasetNewValue>, place: DatasetPlace = undefined): DatasetAddOutcome {
    if (!this.canPlace(place)) return { kind: "misplaced", issue: NO_SUCH_ROW };
    const { row, issues } = this.newRow(values);
    if (issues.size > 0) return { kind: "rejected", issues };

    const id = this.nextId();
    const idField = this.byName.get(this.rowId);
    row[this.rowId] = idField?.kind === "number" ? Number(id) : id;
    this.positions.set(id, this.current.length);
    this.issued.add(id);
    const added = this.written(row, values.keys());
    this.current.push(added);
    this.placed(id, place);
    this.rolledUp(added);
    return { kind: "applied", rowId: id, version: this.versionOf(id) };
  }

  /** Removes a row. With a `version`, the row must still be at it. Its id is never given to another row. */
  public remove(rowId: string, version: number | null): DatasetRemoveOutcome {
    const position = this.positions.get(rowId);
    const row = position === undefined ? undefined : this.current.at(position);
    if (position === undefined || row === undefined) return { kind: "missing" };
    const now = this.versionOf(rowId);
    if (version !== null && version !== now) return { kind: "conflict", version: now };

    this.current.splice(position, 1);
    this.removed.set(rowId, { row, position, version: now });
    this.positions.delete(rowId);
    this.versions.delete(rowId);
    this.reindexFrom(position);
    this.rolledUp(row);
    return { kind: "applied" };
  }

  /**
   * Puts a removed row back where it stood (or at the end, when fewer rows are left), every field as it was, at its
   * next version: the Undo of a removal. A row that was not removed is missing.
   */
  public restore(rowId: string): DatasetRestoreOutcome {
    const held = this.removed.get(rowId);
    if (held === undefined) return { kind: "missing" };
    const position = Math.min(held.position, this.current.length);
    this.removed.delete(rowId);
    this.current.splice(position, 0, held.row);
    this.versions.set(rowId, held.version + 1);
    this.reindexFrom(position);
    this.rolledUp(held.row);
    return { kind: "applied", rowId, version: held.version + 1 };
  }

  /**
   * Adds a copy of a row at the end (or right after a row, or first, by `place`), every stored field copied (those no
   * grid reads too), then `changes` set: any field of the allow-list but the id, each fitting its field. The copy gets
   * a new id, made as `add` makes one. Nothing is added unless every field is accepted.
   */
  public copy(
    rowId: string,
    changes: ReadonlyMap<string, DatasetNewValue>,
    place: DatasetPlace = undefined,
  ): DatasetAddOutcome | { readonly kind: "missing" } {
    const position = this.positions.get(rowId);
    const row = position === undefined ? undefined : this.current.at(position);
    if (row === undefined) return { kind: "missing" };
    if (!this.canPlace(place)) return { kind: "misplaced", issue: NO_SUCH_ROW };
    const issues = new Map<string, string>();
    for (const [name, value] of changes) {
      const field = this.byName.get(name);
      const problem =
        name === this.rowId
          ? "The API makes a new row's id"
          : field === undefined
            ? "This field cannot be set"
            : misfitNew(field, value);
      if (problem !== null) issues.set(name, problem);
    }
    if (issues.size > 0) return { kind: "rejected", issues };
    const id = this.nextId();
    const idField = this.byName.get(this.rowId);
    const copied: DatasetRow = { ...row, ...storedValues(changes) };
    const broken = this.brokenRules(copied);
    if (broken.size > 0) return { kind: "rejected", issues: broken };
    copied[this.rowId] = idField?.kind === "number" ? Number(id) : id;
    this.positions.set(id, this.current.length);
    this.issued.add(id);
    const written = this.written(copied, changes.keys());
    this.current.push(written);
    this.placed(id, place);
    this.rolledUp(written);
    return { kind: "applied", rowId: id, version: this.versionOf(id) };
  }

  /**
   * The dataset seen through a rule, such as a what-if: each row as `rule` answers it, the fields and order kept. It is
   * a reading of this moment, for a query: a write to it is stored nowhere.
   */
  public seenAs(rule: (row: DatasetRow) => DatasetRow): ShowcaseDataset {
    const { id, rowId, parentField, orderField, fields } = this;
    return new ShowcaseDataset({ id, rowId, parentField, orderField, fields, rows: this.current.map(rule) });
  }

  /** Why a row as it would be written breaks the dataset's guard, by field; none when it keeps it or there is none. */
  /**
   * Why a row of `values` would be refused, by field, as `add` checks it (an import's preview, say); empty when it would
   * be added. Nothing is stored.
   */
  public checkNew(values: ReadonlyMap<string, DatasetNewValue>): ReadonlyMap<string, string> {
    return this.newRow(values).issues;
  }

  /** The row `values` make, with why each field is refused: the fields first, then the dataset's rules. */
  private newRow(values: ReadonlyMap<string, DatasetNewValue>): {
    readonly row: DatasetRow;
    readonly issues: ReadonlyMap<string, string>;
  } {
    const issues = new Map<string, string>();
    for (const name of values.keys()) {
      if (name === this.rowId) issues.set(name, "The API makes a new row's id");
      else if (name === this.orderField) issues.set(name, "The API gives a new row its place: say where it goes instead");
      else if (!this.byName.has(name)) issues.set(name, "This field cannot be set");
    }
    const row: DatasetRow = {};
    for (const field of this.fields) {
      if (field.name === this.rowId || field.name === this.orderField) continue;
      const given = values.get(field.name);
      const value = given ?? (field.kind === "multi" ? [] : null);
      const problem = misfitNew(field, value);
      if (problem === null) row[field.name] = isDatasetList(value) ? [...value] : value;
      else issues.set(field.name, problem);
    }
    return { row, issues: issues.size > 0 ? issues : this.brokenRules(row) };
  }

  private brokenRules(row: DatasetRow): ReadonlyMap<string, string> {
    return this.guard === null ? new Map() : this.guard(row);
  }

  /** Works out again, by the dataset's roll-up, the rows a write of `from` moves; each that changed goes to its next version. */
  private rolledUp(from: DatasetRow): void {
    if (this.rollUp === null) return;
    for (const row of this.rollUp.above(this.current, from)) {
      this.revise(idOf(row, this.rowId), (held: DatasetRow): DatasetRow | null =>
        JSON.stringify(held) === JSON.stringify(row) ? null : row,
      );
    }
  }

  /** A written row after the dataset's write rule, told the fields the write set; as it is when there is none. */
  private written(row: DatasetRow, changed: Iterable<string>): DatasetRow {
    return this.afterWrite === null ? row : this.afterWrite(row, new Set(changed));
  }

  /** The ids of the rows in their manual order: by place, a row with none last, and in their stored order on a tie. */
  private inOrder(orderField: string): string[] {
    return this.current
      .map((row: DatasetRow, position: number): PlacedRow => ({
        id: idOf(row, this.rowId),
        place: placeOf(row[orderField]),
        position,
      }))
      .toSorted((left: PlacedRow, right: PlacedRow): number => left.place - right.place || left.position - right.position)
      .map(({ id }): string => id);
  }

  /** Records the position of every row from `position` on, after a row was taken out or put back there. */
  private reindexFrom(position: number): void {
    for (const [index, row] of this.current.entries()) {
      if (index >= position) this.positions.set(idOf(row, this.rowId), index);
    }
  }

  /** Why each field of a change is refused: a field that is not editable, the id, or a value that does not fit. */
  private changeIssues(changes: ReadonlyMap<string, DatasetNewValue>): Map<string, string> {
    const issues = new Map<string, string>();
    for (const [name, value] of changes) {
      const field = this.byName.get(name);
      const problem =
        field === undefined || !field.editable || name === this.rowId ? "This field cannot be changed" : misfitNew(field, value);
      if (problem !== null) issues.set(name, problem);
    }
    return issues;
  }

  /**
   * The id of the next added row. When the first stored id ends in digits (`INV-0080`, `17`), the number after the
   * largest such id, in as many digits; otherwise `added-1`, `added-2` and on. Never an id a row had.
   */
  private nextId(): string {
    const first = this.issued.values().next();
    const pattern = first.done === true ? null : NUMBERED_ID.exec(first.value);
    const prefix = pattern?.groups?.prefix;
    const digits = pattern?.groups?.digits;
    if (prefix === undefined || digits === undefined) {
      let serial = 1;
      while (this.issued.has(`added-${String(serial)}`)) serial += 1;
      return `added-${String(serial)}`;
    }
    let largest = 0;
    for (const id of this.issued) {
      const number = NUMBERED_ID.exec(id);
      if (number?.groups?.prefix === prefix) largest = Math.max(largest, Number(number.groups.digits));
    }
    return `${prefix}${String(largest + 1).padStart(digits.length, "0")}`;
  }
}

/** A row's id with its place in a manual order and its position in the stored order. */
interface PlacedRow {
  readonly id: string;
  readonly place: number;
  readonly position: number;
}

/** A row's place in a manual order: its number, or after every number when it holds none. */
function placeOf(value: DatasetJson | undefined): number {
  return isDatasetNumber(value) ? value : Number.MAX_SAFE_INTEGER;
}

/** An id that ends in digits, such as `INV-0080` or `17`. */
const NUMBERED_ID = /^(?<prefix>.*?)(?<digits>\d+)$/u;

/** Whether a new value is a list field's texts rather than one value. */
export function isDatasetList(value: DatasetNewValue): value is readonly string[] {
  return value !== null && value !== true && value !== false && value !== String(value) && value !== Number(value);
}

/** Values as a row stores them: a list of texts as a list of its own. */
function storedValues(values: ReadonlyMap<string, DatasetNewValue>): DatasetRow {
  return Object.fromEntries(
    [...values].map(([name, value]): [string, DatasetJson] => [name, isDatasetList(value) ? [...value] : value]),
  );
}

/** Why a value of an added or changed row does not fit a field, or `null` when it does. */
function misfitNew(field: DatasetField, value: DatasetNewValue): string | null {
  const { kind } = field;
  if (kind === "multi") return isDatasetList(value) ? null : "This field takes a list of texts";
  return isDatasetList(value) ? "This field takes one value" : misfit(field, kind, value);
}
