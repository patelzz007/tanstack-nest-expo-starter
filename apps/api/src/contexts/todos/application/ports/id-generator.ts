/** Where a new todo gets its ID when the caller did not choose one. */
export const IdGenerator = Symbol("IdGenerator");
export interface IdGenerator {
  /** An ID that no todo has had. */
  next(): string;
}
