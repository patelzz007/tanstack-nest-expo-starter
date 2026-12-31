import {
  DEFAULT_TODO_ORDER,
  DEFAULT_TODO_SORT,
  PageNumberSchema,
  type SortOrder,
  SortOrderSchema,
  TodoFiltersSchema,
  type TodoSort,
  TodoSortSchema,
} from "@repo/contracts";

import type { TodoPageRequest } from "../application/todo-queries";

/** An order of the todos, as the address has it. */
export interface TodoOrder {
  readonly sort: TodoSort;
  readonly order: SortOrder;
}

/** The page sizes the table offers. */
export const PAGE_SIZES: readonly number[] = [10, 20, 50, 100];
const DEFAULT_PAGE_SIZE = 10;

const { text: TextSchema, done: DoneSchema } = TodoFiltersSchema.shape;
/** The longest text the API searches for. */
const MAX_TEXT_LENGTH = Number(TextSchema.unwrap().maxLength);

/** Reads a text that is not one or is too long: a number becomes one, and what the API would refuse is cut off. */
function readText(value: string): string | undefined {
  return TextSchema.safeParse(value.trim().slice(0, MAX_TEXT_LENGTH)).data;
}

/**
 * What the table shows, as it stands in the address: `/todos?text=milk&done=false&sort=title&order=asc&page=2&size=20`.
 * A value that makes no sense is dropped, so that a mistyped address still opens the page.
 */
export const TodosSearchSchema = TodoFiltersSchema.extend({
  // The router reads `?text=2024` as a number, although it was typed as text.
  text: TextSchema.catch(({ value }): string | undefined => readText(String(value))),
  done: DoneSchema.catch(undefined),
  page: PageNumberSchema.optional().catch(undefined),
  size: PageNumberSchema.refine((size): boolean => PAGE_SIZES.includes(size))
    .optional()
    .catch(undefined),
  sort: TodoSortSchema.optional().catch(undefined),
  order: SortOrderSchema.optional().catch(undefined),
}).strip();

export interface TodosSearch {
  readonly text?: string | undefined;
  readonly done?: boolean | undefined;
  readonly page?: number | undefined;
  readonly size?: number | undefined;
  readonly sort?: TodoSort | undefined;
  readonly order?: SortOrder | undefined;
}

/**
 * Leaves out what is the same without it, so that the address of the plain page stays `/todos`. A chosen order stays,
 * also when it is the one the todos arrive in: with it a column is sorted, and without it none is.
 */
export function withoutDefaults({ text, done, page, size, sort, order }: TodosSearch): TodosSearch {
  return {
    text: text === "" ? undefined : text,
    done,
    page: page === 1 ? undefined : page,
    size: size === DEFAULT_PAGE_SIZE ? undefined : size,
    sort,
    order,
  };
}

/**
 * The order that an address asks for, or undefined when it asks for none and the todos stay as they arrive. The API fills
 * in the missing half of `?sort=title` or `?order=asc`, and so does this.
 */
export function toOrder({ sort, order }: TodosSearch): TodoOrder | undefined {
  if (sort === undefined && order === undefined) return undefined;
  return { sort: sort ?? DEFAULT_TODO_SORT, order: order ?? DEFAULT_TODO_ORDER };
}

/** The page of todos that an address asks for. The loader and the table both use it, so they mean the same query. */
export function toPageRequest(search: TodosSearch): TodoPageRequest {
  const { text, done, page = 1, size = DEFAULT_PAGE_SIZE } = search;
  return { filters: { text, done }, page, limit: size, ...toOrder(search) };
}
