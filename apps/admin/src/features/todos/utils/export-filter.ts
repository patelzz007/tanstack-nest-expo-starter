// The table's filter in the API's terms, for the export of every matching todo. The table's query is the API's but for
// one condition: the status filter keeps the address's words, "done" or "to-do", and the API's `done` is a boolean.

import type { GridFilterCondition, GridFilterGroup, GridFilterNode } from "@repo/contracts";

import { STATUS_FILTER } from "./table-query";

/** The status filter's condition as the API reads it: `done` true or false; none when both choices are in it. */
function statusCondition(condition: GridFilterCondition): readonly GridFilterNode[] {
  if (condition.field !== STATUS_FILTER.column || condition.operator !== "in") return [condition];
  const done = condition.values.includes(STATUS_FILTER.done);
  const toDo = condition.values.includes(STATUS_FILTER.toDo);
  return done === toDo ? [] : [{ kind: "condition", field: STATUS_FILTER.column, operator: "eq", value: done }];
}

/** The table's filter in the API's terms: the column filters are one flat group, whose status condition is translated. */
export function toApiFilter(filter: GridFilterGroup | null): GridFilterGroup | null {
  if (filter === null) return null;
  const children = filter.children.flatMap((child: GridFilterNode): readonly GridFilterNode[] =>
    child.kind === "condition" ? statusCondition(child) : [child],
  );
  return children.length === 0 ? null : { ...filter, children };
}
