import type { GeneratedRecord, GridPage, GridQuery } from "@repo/contracts";

/**
 * The generated records of the million-row grid test (answer 34), as a grid reads them. An adapter makes each record
 * from its index when it is read, and checks the query against the fields a grid may use.
 */
export const GeneratedRecordReader = Symbol("GeneratedRecordReader");
export interface GeneratedRecordReader {
  /** One page of the records the query asks for. */
  page(query: GridQuery): GridPage<GeneratedRecord>;
}
