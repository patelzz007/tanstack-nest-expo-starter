import { z } from "zod";

export const DEFAULT_PAGE_SIZE = 20;
export const MAX_PAGE_SIZE = 100;
const MAX_CURSOR_LENGTH = 512;

/** A position in a list. Only the API knows what is in it; a caller passes back what it was given. */
export const CursorSchema = z.string().min(1).max(MAX_CURSOR_LENGTH);

/** The query string of every list. Numbers arrive as text in a URL, so `limit` is converted. */
export const PageQuerySchema = z.strictObject({
  cursor: CursorSchema.optional(),
  limit: z.coerce.number<number>().int().min(1).max(MAX_PAGE_SIZE).default(DEFAULT_PAGE_SIZE),
});
export type PageQuery = z.output<typeof PageQuerySchema>;

/** The number of a page, counted from 1. */
export const PageNumberSchema = z.coerce.number<number>().int().min(1);

export const SortOrderSchema = z.enum(["asc", "desc"]);
export type SortOrder = z.infer<typeof SortOrderSchema>;

/** How the numbered pages of a list are chosen. */
interface NumberedPart<TSort extends string> {
  page?: number | undefined;
  sort?: TSort | undefined;
  order?: SortOrder | undefined;
}

/** A `SortablePageQuery` as a caller passes it. */
export interface SortablePageInput<TSort extends string> extends NumberedPart<TSort>, z.input<typeof PageQuerySchema> {}

/** The query string of a list that can be read by cursor and by numbered page, after parsing. */
export interface SortablePageQuery<TSort extends string> extends NumberedPart<TSort>, PageQuery {}

/**
 * The query string of a list that can be read in two ways: from cursor to cursor, or by numbered page.
 *
 * - A cursor suits a list that grows as it is scrolled: no item is skipped or repeated when others come and go. It only
 *   leads to the next page, in the list's own order.
 * - A page number suits a table: any page can be opened, in any order. A number past the end gives the last page.
 *
 * `page` chooses the second way, so `sort` and `order` need it, and a cursor cannot be combined with it.
 */
export function sortablePageQuery<TSort extends string>(
  sort: z.ZodType<TSort, TSort>,
): z.ZodType<SortablePageQuery<TSort>, SortablePageInput<TSort>> {
  return PageQuerySchema.extend({
    page: PageNumberSchema.optional(),
    sort: sort.optional(),
    order: SortOrderSchema.optional(),
  })
    .refine(({ cursor, page }): boolean => cursor === undefined || page === undefined, {
      path: ["cursor"],
      error: "Use either a cursor or a page number",
    })
    .refine((query): boolean => query.page !== undefined || (query.sort === undefined && query.order === undefined), {
      path: ["page"],
      error: "Sorting needs a page number",
    });
}

/** The number of the last page. A list without items still has one page. */
export function lastPageNumber(total: number, limit: number): number {
  return Math.max(1, Math.ceil(total / limit));
}

/** `meta` of every list. */
export const PageMetaSchema = z.object({
  /** Null on the last page, and for a numbered page, which is not read by cursor. */
  nextCursor: CursorSchema.nullable(),
  limit: z.number().int().min(1).max(MAX_PAGE_SIZE),
  /** How many items there are on all pages together. Only a numbered page has it: a cursor has no use for the count. */
  total: z.number().int().nonnegative().optional(),
});
export type PageMeta = z.infer<typeof PageMetaSchema>;
