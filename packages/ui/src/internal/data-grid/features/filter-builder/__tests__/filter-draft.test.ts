import {
  GRID_FILTER_MAX_CHILDREN,
  GRID_FILTER_MAX_CONDITIONS,
  type GridFilterCondition,
  type GridFilterGroup,
  type GridFilterNode,
} from "@repo/contracts";
import {
  type GridDayFilterError,
  gridInstantDayFilter,
  gridInstantDayRangeFilter,
  type GridResult,
  startOfLocalDateInTimeZone,
} from "@repo/ui-kit-logic";
import { describe, expect, it } from "vite-plus/test";

import {
  blankCondition,
  countDraftConditions,
  type DraftCondition,
  type DraftContext,
  type DraftGroup,
  draftRoom,
  editFilterDraft,
  type FilterBuilderField,
  type FilterBuilderOperator,
  type FilterDraft,
  isOperatorOf,
  readFilterDraft,
  writeFilterDraft,
} from "../filter-draft";

const KL = "Asia/Kuala_Lumpur";
const field = (
  id: string,
  kind: FilterBuilderField["kind"],
  options: FilterBuilderField["options"] = [],
): FilterBuilderField => ({
  id,
  label: id,
  kind,
  options,
});
const title = field("title", "text");
const count = field("count", "number");
const done = field("done", "boolean");
const created = field("createdAt", "instant");
const due = field("due", "date");
const status = field("status", "enum", [
  { value: "open", label: "Open" },
  { value: 2, label: "Two" },
]);
const tags = field("tags", "multi", [{ value: "bug", label: "Bug" }]);
const context: DraftContext = { fields: [title, count, done, created, due, status, tags], timeZone: KL };

const and = (...children: GridFilterNode[]): GridFilterGroup => ({ kind: "group", combinator: "and", children });
const or = (...children: GridFilterNode[]): GridFilterGroup => ({ kind: "group", combinator: "or", children });
const cond = (condition: GridFilterCondition): GridFilterCondition => condition;

/** A day filter node, or a failing test. */
function day(result: GridResult<GridFilterNode, GridDayFilterError>): GridFilterNode {
  if (!result.ok) throw new Error(result.error.message);
  return result.value;
}

/** The written filter of a draft, or a failing test. */
function written(draft: FilterDraft): GridFilterGroup | null {
  const result = writeFilterDraft(draft, context);
  if (!result.ok) throw new Error([...result.problems.values()].join(", "));
  return result.filter;
}

/** The first condition of the root. */
function first(draft: FilterDraft): DraftCondition {
  const node = draft.root.children.at(0);
  if (node?.kind !== "condition") throw new Error("The first child is not a condition");
  return node;
}

describe("readFilterDraft and writeFilterDraft", () => {
  it("reads no filter as an empty AND group, which writes back as no filter", () => {
    const draft = readFilterDraft(null, context);
    expect(draft.root).toEqual({ kind: "group", key: "n0", combinator: "and", children: [] });
    expect(written(draft)).toBeNull();
  });

  it("round-trips every operator the builder offers, nested groups included", () => {
    const filter = and(
      cond({ kind: "condition", field: "title", operator: "contains", value: "milk" }),
      cond({ kind: "condition", field: "title", operator: "eq", value: "Exact" }),
      or(
        cond({ kind: "condition", field: "count", operator: "between", from: 1, to: 9 }),
        cond({ kind: "condition", field: "count", operator: "gte", value: 3 }),
        and(
          cond({ kind: "condition", field: "due", operator: "between", from: "2027-01-01", to: "2027-01-31" }),
          cond({ kind: "condition", field: "due", operator: "lt", value: "2027-02-01" }),
        ),
      ),
      cond({ kind: "condition", field: "done", operator: "eq", value: true }),
      cond({ kind: "condition", field: "status", operator: "notIn", values: ["open", 2] }),
      cond({ kind: "condition", field: "tags", operator: "in", values: ["bug"] }),
      cond({ kind: "condition", field: "createdAt", operator: "isNotEmpty" }),
      cond({ kind: "condition", field: "title", operator: "isEmpty" }),
    );
    expect(written(readFilterDraft(filter, context))).toEqual(filter);
  });

  it("reads day filters on instants as days in the viewer's zone and writes them back the same", () => {
    const filter = and(
      day(gridInstantDayFilter("createdAt", "on", "2027-01-01", KL)),
      day(gridInstantDayFilter("createdAt", "notOn", "2027-01-02", KL)),
      day(gridInstantDayFilter("createdAt", "before", "2027-02-01", KL)),
      day(gridInstantDayFilter("createdAt", "onOrAfter", "2026-12-01", KL)),
      day(gridInstantDayRangeFilter("createdAt", "2027-01-01", "2027-01-31", KL)),
    );
    const draft = readFilterDraft(filter, context);
    expect(
      draft.root.children.map((child) => (child.kind === "condition" ? [child.operator, child.value, child.to] : child.kind)),
    ).toEqual([
      ["on", "2027-01-01", ""],
      ["notOn", "2027-01-02", ""],
      ["before", "2027-02-01", ""],
      ["onOrAfter", "2026-12-01", ""],
      ["days", "2027-01-01", "2027-01-31"],
    ]);
    expect(written(draft)).toEqual(filter);
  });

  it("reads a root that is itself a day filter into an AND group", () => {
    const root = day(gridInstantDayFilter("createdAt", "on", "2027-01-01", KL));
    if (root.kind !== "group") throw new Error("A day is a group");
    const draft = readFilterDraft(root, context);
    expect(draft.root.combinator).toBe("and");
    expect(first(draft).operator).toBe("on");
  });

  it("reads an enum's eq and neq as one ticked option", () => {
    const draft = readFilterDraft(
      and(
        cond({ kind: "condition", field: "status", operator: "eq", value: "open" }),
        cond({ kind: "condition", field: "status", operator: "neq", value: 2 }),
      ),
      context,
    );
    expect(draft.root.children).toMatchObject([
      { operator: "in", values: ["open"] },
      { operator: "notIn", values: ["2"] },
    ]);
  });

  it("keeps what it cannot show, and writes it back unchanged", () => {
    const noon = startOfLocalDateInTimeZone("2027-01-01", KL) + 43_200_000;
    const kept = [
      cond({ kind: "condition", field: "owner", operator: "eq", value: "me" }),
      cond({ kind: "condition", field: "createdAt", operator: "lt", value: noon }),
      cond({ kind: "condition", field: "title", operator: "in", values: ["a"] }),
      cond({ kind: "condition", field: "title", operator: "between", from: "a", to: "b" }),
      cond({ kind: "condition", field: "done", operator: "neq", value: true }),
      day(gridInstantDayFilter("due", "on", "2027-01-01", KL)),
    ];
    const draft = readFilterDraft(and(...kept), context);
    expect(draft.root.children.slice(0, 5).map((child) => child.kind)).toEqual(["kept", "kept", "kept", "kept", "kept"]);
    expect(draft.root.children.at(5)?.kind).toBe("group");
    expect(written(draft)).toEqual(and(...kept));
    expect(countDraftConditions(draft.root)).toBe(7);
  });

  it("names each condition that still needs something, by key", () => {
    const conditions: readonly Omit<DraftCondition, "kind" | "key">[] = [
      { field: "title", operator: "contains", value: "  ", to: "", values: [] },
      { field: "count", operator: "gt", value: "1,5", to: "", values: [] },
      { field: "count", operator: "between", value: "9", to: "1", values: [] },
      { field: "count", operator: "between", value: "", to: "1", values: [] },
      { field: "count", operator: "between", value: "1", to: "x", values: [] },
      { field: "due", operator: "between", value: "2027-02-01", to: "2027-01-01", values: [] },
      { field: "due", operator: "eq", value: "2027-13-01", to: "", values: [] },
      { field: "due", operator: "eq", value: "", to: "", values: [] },
      { field: "done", operator: "eq", value: "", to: "", values: [] },
      { field: "status", operator: "in", value: "", to: "", values: ["gone"] },
      { field: "createdAt", operator: "on", value: "", to: "", values: [] },
      { field: "createdAt", operator: "on", value: "soon", to: "", values: [] },
      { field: "createdAt", operator: "days", value: "2027-01-01", to: "", values: [] },
      { field: "createdAt", operator: "days", value: "2027-01-01", to: "later", values: [] },
      { field: "createdAt", operator: "days", value: "2027-01-05", to: "2027-01-01", values: [] },
      { field: "removed", operator: "eq", value: "x", to: "", values: [] },
    ];
    const root: DraftGroup = {
      kind: "group",
      key: "root",
      combinator: "and",
      children: conditions.map((condition, index): DraftCondition => ({
        kind: "condition",
        key: `c${String(index)}`,
        ...condition,
      })),
    };
    const result = writeFilterDraft({ root, nextKey: 99 }, context);
    expect(result.ok ? [] : [...result.problems.values()]).toEqual([
      "missing-value",
      "invalid-number",
      "invalid-range",
      "missing-value",
      "invalid-number",
      "invalid-range",
      "invalid-day",
      "missing-value",
      "missing-value",
      "no-options",
      "missing-value",
      "invalid-day",
      "missing-value",
      "invalid-day",
      "invalid-range",
      "missing-value",
    ]);
  });

  it("says a day cannot be written in a zone this runtime does not know", () => {
    const draft = editFilterDraft(readFilterDraft(null, context), { type: "add-condition", groupKey: "n0", field: created });
    const dated = editFilterDraft(draft, { type: "set-operand", key: first(draft).key, value: "2027-01-01" });
    const result = writeFilterDraft(dated, { ...context, timeZone: "Mars/Olympus" });
    expect(result.ok ? null : [...result.problems.values()]).toEqual(["invalid-day"]);
    const range = editFilterDraft(dated, { type: "set-operator", key: first(dated).key, operator: "days" });
    const ranged = editFilterDraft(range, { type: "set-operand", key: first(range).key, to: "2027-01-02" });
    const failed = writeFilterDraft(ranged, { ...context, timeZone: "Mars/Olympus" });
    expect(failed.ok ? null : [...failed.problems.values()]).toEqual(["invalid-day"]);
  });

  it("writes numbers, booleans and text as their kinds hold them", () => {
    const draft = readFilterDraft(null, context);
    const steps: readonly [FilterBuilderField, FilterBuilderOperator, string][] = [
      [count, "eq", "-2.5e1"],
      [done, "eq", "false"],
      [title, "startsWith", " Buy "],
      [due, "gte", "2027-01-01"],
    ];
    const filled = steps.reduce<FilterDraft>((current, [picked, operator, value]): FilterDraft => {
      const added = editFilterDraft(current, { type: "add-condition", groupKey: current.root.key, field: picked });
      const node = added.root.children.at(-1);
      if (node?.kind !== "condition" || !isOperatorOf(picked.kind, operator)) throw new Error("No condition");
      const withOperator = editFilterDraft(added, { type: "set-operator", key: node.key, operator });
      return editFilterDraft(withOperator, { type: "set-operand", key: node.key, value });
    }, draft);
    expect(written(filled)?.children).toEqual([
      { kind: "condition", field: "count", operator: "eq", value: -25 },
      { kind: "condition", field: "done", operator: "eq", value: false },
      { kind: "condition", field: "title", operator: "startsWith", value: "Buy" },
      { kind: "condition", field: "due", operator: "gte", value: "2027-01-01" },
    ]);
  });
});

describe("editFilterDraft", () => {
  it("adds conditions and groups with stable keys, changes fields, operators and operands, and removes", () => {
    let draft = readFilterDraft(null, context);
    draft = editFilterDraft(draft, { type: "add-condition", groupKey: "n0", field: title });
    draft = editFilterDraft(draft, { type: "add-group", groupKey: "n0", field: status });
    expect(draft.nextKey).toBe(4);
    const group = draft.root.children.at(1);
    if (group?.kind !== "group") throw new Error("No group");
    draft = editFilterDraft(draft, { type: "set-combinator", groupKey: group.key, combinator: "or" });
    draft = editFilterDraft(draft, { type: "add-condition", groupKey: group.key, field: tags });
    draft = editFilterDraft(draft, { type: "set-operand", key: "n3", values: ["open"] });
    draft = editFilterDraft(draft, { type: "set-operand", key: "n4", values: ["bug"] });
    draft = editFilterDraft(draft, { type: "set-field", key: "n1", field: done });
    expect(first(draft)).toEqual(blankCondition(done, "n1"));
    draft = editFilterDraft(draft, { type: "set-operator", key: "n1", operator: "isEmpty" });
    expect(written(draft)).toEqual(
      and(
        { kind: "condition", field: "done", operator: "isEmpty" },
        or(
          { kind: "condition", field: "status", operator: "in", values: ["open"] },
          { kind: "condition", field: "tags", operator: "in", values: ["bug"] },
        ),
      ),
    );
    draft = editFilterDraft(draft, { type: "remove", key: "n4" });
    draft = editFilterDraft(draft, { type: "remove", key: "n1" });
    expect(written(draft)).toEqual(and(or({ kind: "condition", field: "status", operator: "in", values: ["open"] })));
    expect(editFilterDraft(draft, { type: "clear" }).root.children).toEqual([]);
  });
});

describe("draftRoom", () => {
  it("allows conditions and groups until a bound, and says which bound", () => {
    const empty = readFilterDraft(null, context);
    expect(draftRoom(empty, empty.root, 1)).toEqual({ condition: true, group: true, reason: null });
    expect(draftRoom(empty, empty.root, 4)).toEqual({ condition: true, group: false, reason: null });
    const full: DraftGroup = {
      ...empty.root,
      children: Array.from({ length: GRID_FILTER_MAX_CHILDREN }, (_unused, index) => blankCondition(title, `c${String(index)}`)),
    };
    expect(draftRoom({ root: full, nextKey: 0 }, full, 1)).toEqual({ condition: false, group: false, reason: "group-full" });
    const groups = Array.from({ length: GRID_FILTER_MAX_CONDITIONS / 10 }, (_unused, outer): DraftGroup => ({
      kind: "group",
      key: `g${String(outer)}`,
      combinator: "and",
      children: Array.from({ length: 10 }, (_none, inner) => blankCondition(title, `c${String(outer)}-${String(inner)}`)),
    }));
    const crowded: FilterDraft = { root: { ...empty.root, children: groups }, nextKey: 0 };
    const small = groups.at(0);
    if (small === undefined) throw new Error("No group");
    expect(draftRoom(crowded, small, 2)).toEqual({ condition: false, group: false, reason: "filter-full" });
  });
});
