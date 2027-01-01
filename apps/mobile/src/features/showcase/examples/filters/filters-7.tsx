import type { GridFilterGroup, GridFilterNode, GridFilterOperator } from "@repo/contracts";
import { createFilterQuery, flattenFilterConditions, type FilterCondition, type FilterQuery } from "@repo/ui-kit-logic";
import { DataTable, type DataTableColumn } from "@repo/ui-native/components/data-table";
import { Filters } from "@repo/ui-native/components/filters";
import type { FilterBarField } from "@repo/ui-native/lib/filters";
import * as React from "react";
import { View } from "react-native";
import { z } from "zod";

import { lookupOr } from "../example-support";
import { useShowcaseTable } from "../showcase-table-source";
import { scalarText } from "./filters-sample";

/** A person as this example reads them from the API. */
const STAFF_ROWS = z.object({
  id: z.string(),
  name: z.string(),
  team: z.string(),
  role: z.string(),
  years: z.number(),
});

type Staff = z.output<typeof STAFF_ROWS>;

const TEAMS: readonly { readonly value: string; readonly label: string }[] = [
  { value: "platform", label: "Platform" },
  { value: "growth", label: "Growth" },
  { value: "design", label: "Design" },
];

const TEAM_LABELS: Readonly<Record<string, string>> = Object.fromEntries(
  TEAMS.map((team): [string, string] => [team.value, team.label]),
);

const FIELDS: readonly FilterBarField[] = [
  { id: "name", label: "Name", type: "text" },
  { id: "team", label: "Team", type: "multiselect", options: TEAMS },
  { id: "years", label: "Years", type: "number" },
];

const COLUMNS: readonly DataTableColumn<Staff>[] = [
  { id: "name", header: "Name", value: (row: Staff): string => row.name },
  { id: "team", header: "Team", width: "sm", value: (row: Staff): string => lookupOr(TEAM_LABELS, row.team, row.team) },
  { id: "role", header: "Role", width: "sm", value: (row: Staff): string => row.role },
  { id: "years", header: "Years", width: "sm", align: "end", value: (row: Staff): string => String(row.years) },
];

/** The grid operator of a bar operator, and the one it turns into when the chip is negated. */
const OPERATORS: Readonly<Record<string, readonly GridFilterOperator[]>> = {
  contains: ["contains", "notContains"],
  not_contains: ["notContains", "contains"],
  is_any_of: ["in", "notIn"],
  has_any_of: ["in", "notIn"],
  is_none_of: ["notIn", "in"],
  has_none_of: ["notIn", "in"],
  gt: ["gt", "lte"],
  gte: ["gte", "lt"],
  lt: ["lt", "gte"],
  lte: ["lte", "gt"],
  eq: ["eq", "neq"],
};

/** A bar operator the grid has no match for. */
const NO_OPERATOR: readonly GridFilterOperator[] = [];

/**
 * One chip as the wire's filter: the server runs it, as it would run SQL. A negated chip takes the opposite operator (a
 * negated range is "below it or above it"). A chip these three fields do not offer, or one with no value yet, is left out.
 */
export function staffConditionOf(condition: FilterCondition): GridFilterNode | null {
  const { field, negated } = condition;
  const [first = null, second = null] = condition.values;
  if (condition.operator === "between") {
    const from = Number(first);
    const to = Number(second);
    return negated
      ? {
          kind: "group",
          combinator: "or",
          children: [
            { kind: "condition", field, operator: "lt", value: from },
            { kind: "condition", field, operator: "gt", value: to },
          ],
        }
      : { kind: "condition", field, operator: "between", from, to };
  }
  const pair = lookupOr(OPERATORS, condition.operator, NO_OPERATOR);
  const operator = negated ? pair.at(1) : pair.at(0);
  switch (operator) {
    case "contains":
    case "notContains":
      return scalarText(first) === "" ? null : { kind: "condition", field, operator, value: scalarText(first) };
    case "in":
    case "notIn":
      return { kind: "condition", field, operator, values: condition.values.map(scalarText) };
    case "gt":
    case "gte":
    case "lt":
    case "lte":
    case "eq":
    case "neq":
      return { kind: "condition", field, operator, value: Number(first) };
    default:
      return null;
  }
}

/** The bar's chips as one filter (the bar joins them with "and"), or `null` while it has none. */
export function staffFilterOf(query: FilterQuery): GridFilterGroup | null {
  const children = flattenFilterConditions(query).flatMap((condition: FilterCondition): GridFilterNode[] => {
    const node = staffConditionOf(condition);
    return node === null ? [] : [node];
  });
  return children.length === 0 ? null : { kind: "group", combinator: "and", children };
}

/** A person's id, which the table tracks rows by. */
function staffId(row: Staff): string {
  return row.id;
}

// The bar drives a table: each chip goes to the server (`mobile-staff`) as part of one filter, as soon as it has a
// value, and the API answers with the rows it keeps.
export function Filters7Example(): React.JSX.Element {
  const [query, setQuery] = React.useState<FilterQuery>(createFilterQuery());
  const filter = React.useMemo((): GridFilterGroup | null => staffFilterOf(query), [query]);
  const { source } = useShowcaseTable("mobile-staff", STAFF_ROWS);
  return (
    <View className="w-full gap-3">
      <Filters fields={FIELDS} query={query} onQueryChange={setQuery} />
      <DataTable
        source={source}
        getRowId={staffId}
        filter={filter}
        columns={COLUMNS}
        title="Staff"
        description="Filtered on the server by the bar above."
      />
    </View>
  );
}
