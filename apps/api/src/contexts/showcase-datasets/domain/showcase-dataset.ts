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

/** What the dataset is made from. */
export interface DatasetDefinition {
  readonly id: string;
  /** The field no two rows share. */
  readonly rowId: string;
  readonly fields: readonly DatasetField[];
  readonly rows: readonly DatasetRow[];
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

/** Why a value does not fit a field, or `null` when it does. */
function misfit(field: DatasetField, value: DatasetCellValue): string | null {
  if (value === null) return field.nullable ? null : "This field cannot be empty";
  switch (field.kind) {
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
    case "multi":
      // A change sets one value, and a list is not one.
      return "This field cannot be changed";
  }
}

/** The rows of a dataset, as they are now, and the fields a grid and a change may use. */
export class ShowcaseDataset {
  public readonly id: string;
  public readonly rowId: string;
  public readonly fields: readonly DatasetField[];
  private readonly current: DatasetRow[];
  private readonly positions = new Map<string, number>();
  private readonly versions = new Map<string, number>();
  private readonly byName = new Map<string, DatasetField>();

  /** Fails with `DatasetDefinitionError` when two rows share an id or the id field is not an allow-listed field. */
  public constructor({ id, rowId, fields, rows }: DatasetDefinition) {
    this.id = id;
    this.rowId = rowId;
    this.fields = fields;
    for (const field of fields) this.byName.set(field.name, field);
    if (!this.byName.has(rowId)) throw new DatasetDefinitionError(`The id field ${rowId} is not a field of ${id}`);
    this.current = [...rows];
    for (const [position, row] of rows.entries()) {
      const key = idOf(row, rowId);
      if (this.positions.has(key)) throw new DatasetDefinitionError(`Two rows of ${id} share the id ${key}`);
      this.positions.set(key, position);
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
   * Sets some fields of a row. Each must be an editable field, and each value must fit it; the id never changes. With
   * a `version`, the row must still be at it. Nothing changes unless every field is accepted.
   */
  public change(rowId: string, changes: ReadonlyMap<string, DatasetCellValue>, version: number | null): DatasetChangeOutcome {
    const position = this.positions.get(rowId);
    const row = position === undefined ? undefined : this.current.at(position);
    if (position === undefined || row === undefined) return { kind: "missing" };
    const now = this.versionOf(rowId);
    if (version !== null && version !== now) return { kind: "conflict", version: now };

    const issues = new Map<string, string>();
    for (const [name, value] of changes) {
      const field = this.byName.get(name);
      const problem =
        field === undefined || !field.editable || name === this.rowId ? "This field cannot be changed" : misfit(field, value);
      if (problem !== null) issues.set(name, problem);
    }
    if (issues.size > 0) return { kind: "rejected", issues };

    this.current.splice(position, 1, { ...row, ...Object.fromEntries(changes) });
    this.versions.set(rowId, now + 1);
    return { kind: "applied", version: now + 1 };
  }
}
