import type {
  GridAnalyticsRequest,
  GridAnalyticsResult,
  GridExportRequest,
  GridFacetRequest,
  GridFacets,
  GridMatch,
  GridPage,
  GridQuery,
  Todo as TodoView,
} from "@repo/contracts";

/** The headings and rows of an export, as text. The rows are made only as the file is written. */
export interface TodoExportTable {
  readonly header: readonly string[];
  readonly rows: Iterable<readonly string[]>;
}

/**
 * The todos as a grid reads them (#51): a page of a grid query, the counts of some columns' values, the analytics of a
 * grouped view or a pivot, and every match for an export. An adapter checks the query against the fields a grid may use, and fails as invalid input for any
 * other, before it reads anything.
 */
export const TodoGridReader = Symbol("TodoGridReader");
export interface TodoGridReader {
  /** One page of the todos the query asks for, with the total of all matches. */
  page(query: GridQuery): GridPage<TodoView>;
  /** How often each value of some columns occurs among the matching todos. */
  facets(request: GridFacetRequest): GridFacets;
  /** The matching todos grouped and counted, with a page of every open group's todos, or a pivot of them. */
  analytics(request: GridAnalyticsRequest): GridAnalyticsResult<TodoView>;
  /** Every matching todo, in the order asked for, in the columns asked for. */
  exportTable(request: GridExportRequest): TodoExportTable;
}

/** Which todos on the list a bulk command's "everything matching" means, read when the command runs. */
export const TodoSelector = Symbol("TodoSelector");
export interface TodoSelector {
  /** The IDs of the todos on the list that the match matches, in no particular order. */
  idsMatching(match: GridMatch): string[];
}
