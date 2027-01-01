// The todos page's address (#51): the grid's own parameters (`gridUrlParamNames()`: v, sort, q, f, page, size, cursor,
// group), which the grid writes and reads itself through `useGridUrlState`. The router keeps search values as JSON, so a
// page number arrives as a number and a filter as an array; the route keeps each as it is and drops everything else.

import { z } from "zod";

const ValueSchema = z.json().optional().catch(undefined);

/** The grid's parameters of the address, each as the router parsed it. What the grid cannot read, it drops itself. */
export const TodosSearchSchema = z
  .object({
    v: ValueSchema,
    sort: ValueSchema,
    q: ValueSchema,
    f: ValueSchema,
    page: ValueSchema,
    size: ValueSchema,
    cursor: ValueSchema,
    group: ValueSchema,
  })
  .strip();

/** The grid's parameters of the address. */
export type TodosSearch = z.output<typeof TodosSearchSchema>;

/** Whether the address holds any of the grid's parameters: then the grid opens on what it says. */
export function hasGridQuery(search: TodosSearch): boolean {
  return Object.values(search).some((value): boolean => value !== undefined);
}
