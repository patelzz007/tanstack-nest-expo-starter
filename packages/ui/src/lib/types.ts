/** Concrete shapes for values whose exact type is decided by the caller. */
export type Primitive = string | number | boolean | bigint | symbol | null | undefined;

export type DataValue = Primitive | Date | File | readonly DataValue[] | DataObject;

export interface DataObject {
  readonly [key: string]: DataValue;
}
