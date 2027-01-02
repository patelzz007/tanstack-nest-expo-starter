import * as fc from "fast-check";
import { describe, expect, it } from "vite-plus/test";

import {
  compileConditionalRules,
  DuplicateConditionalRuleIdError,
  MAX_CONDITIONAL_RULES,
  NO_CONDITIONAL_STYLE,
  resolveCellStyle,
  resolveRowStyle,
  type ConditionContext,
  type ConditionalFormattingPorts,
  type RowPredicate,
} from "../conditional-format";
import type { ConditionalRuleInput } from "../conditional-rule";
import type { CellScalar } from "../format-result";

interface Sale {
  readonly id: string;
  readonly region: string;
  readonly revenue: number | null;
  readonly target: number;
  readonly closedAt: number;
  readonly status: string;
}

const COLUMNS: ReadonlySet<string> = new Set(["region", "revenue", "target", "closedAt", "status"]);

/** The context of one sale, reading its fields by column id. */
function contextOf(sale: Sale): ConditionContext<Sale> {
  const fields = new Map<string, CellScalar>([
    ["region", sale.region],
    ["revenue", sale.revenue],
    ["target", sale.target],
    ["closedAt", sale.closedAt],
    ["status", sale.status],
  ]);
  return { row: sale, rowId: sale.id, getValue: (columnId) => fields.get(columnId) };
}

const SALE: Sale = {
  id: "s1",
  region: "Kuala Lumpur",
  revenue: 950,
  target: 1000,
  closedAt: Date.UTC(2026, 11, 15),
  status: "Overdue",
};

/** The compiled rules of `inputs`, failing the test on any warning. */
function compile(inputs: readonly ConditionalRuleInput[]): ReturnType<typeof compileConditionalRules>["compiled"] {
  const { compiled, warnings } = compileConditionalRules(inputs, { columnIds: COLUMNS });
  expect(warnings).toEqual([]);
  return compiled;
}

/** Whether one rule with `condition` matches the cell `columnId` of `sale`. */
function matches(
  condition: ConditionalRuleInput["condition"],
  sale: Sale = SALE,
  columnId = "revenue",
  ports: ConditionalFormattingPorts<Sale> = {},
): boolean {
  const compiled = compile([{ id: "r", columnId, condition, style: { tone: "danger" } }]);
  return resolveCellStyle(compiled, columnId, contextOf(sale), ports).tone === "danger";
}

describe("conditions", () => {
  it("compares a value with a threshold", () => {
    expect(matches({ kind: "threshold", operator: "lt", value: 1000 })).toBe(true);
    expect(matches({ kind: "threshold", operator: "lte", value: 950 })).toBe(true);
    expect(matches({ kind: "threshold", operator: "gt", value: 950 })).toBe(false);
    expect(matches({ kind: "threshold", operator: "gte", value: 950 })).toBe(true);
    expect(matches({ kind: "threshold", operator: "eq", value: 950 })).toBe(true);
    expect(matches({ kind: "threshold", operator: "neq", value: 950 })).toBe(false);
    expect(matches({ kind: "threshold", operator: "lt", value: 1000 }, { ...SALE, revenue: null })).toBe(false);
  });

  it("tests a numeric range, both ends included, or outside it", () => {
    expect(matches({ kind: "range", min: 900, max: 950 })).toBe(true);
    expect(matches({ kind: "range", min: 951, max: 999 })).toBe(false);
    expect(matches({ kind: "range", min: 951, max: 999, negate: true })).toBe(true);
    expect(matches({ kind: "range", min: 0, max: 2000, negate: true }, { ...SALE, revenue: null })).toBe(false);
  });

  it("matches text, ignoring case unless asked", () => {
    expect(matches({ kind: "text", operator: "equals", value: "overdue" }, SALE, "status")).toBe(true);
    expect(matches({ kind: "text", operator: "equals", value: "overdue", caseSensitive: true }, SALE, "status")).toBe(false);
    expect(matches({ kind: "text", operator: "notEquals", value: "Paid" }, SALE, "status")).toBe(true);
    expect(matches({ kind: "text", operator: "contains", value: "lump" }, SALE, "region")).toBe(true);
    expect(matches({ kind: "text", operator: "notContains", value: "lump" }, SALE, "region")).toBe(false);
    expect(matches({ kind: "text", operator: "startsWith", value: "kuala" }, SALE, "region")).toBe(true);
    expect(matches({ kind: "text", operator: "endsWith", value: "pur" }, SALE, "region")).toBe(true);
    expect(matches({ kind: "text", operator: "empty" }, { ...SALE, status: "  " }, "status")).toBe(true);
    expect(matches({ kind: "text", operator: "notEmpty" }, SALE, "status")).toBe(true);
    expect(matches({ kind: "text", operator: "empty" }, { ...SALE, revenue: null })).toBe(true);
    expect(matches({ kind: "text", operator: "equals", value: "950" })).toBe(true);
  });

  it("tests an instant against a half-open date range", () => {
    const december = { from: Date.UTC(2026, 11, 1), to: Date.UTC(2027, 0, 1) };
    expect(matches({ kind: "dateRange", ...december }, SALE, "closedAt")).toBe(true);
    expect(matches({ kind: "dateRange", from: SALE.closedAt, to: null }, SALE, "closedAt")).toBe(true);
    expect(matches({ kind: "dateRange", from: null, to: SALE.closedAt }, SALE, "closedAt")).toBe(false);
    expect(matches({ kind: "dateRange" }, SALE, "closedAt")).toBe(true);
    expect(matches({ kind: "dateRange", from: Date.UTC(2027, 0, 1) }, SALE, "closedAt")).toBe(false);
  });

  it("tests a percentage of a constant or of another column", () => {
    expect(matches({ kind: "percentage", operator: "lt", percent: 100, of: { kind: "column", columnId: "target" } })).toBe(true);
    expect(matches({ kind: "percentage", operator: "gte", percent: 95, of: { kind: "column", columnId: "target" } })).toBe(true);
    expect(matches({ kind: "percentage", operator: "gte", percent: 50, of: { kind: "constant", value: 1900 } })).toBe(true);
    expect(matches({ kind: "percentage", operator: "gte", percent: 0, of: { kind: "constant", value: 0 } })).toBe(false);
    expect(matches({ kind: "percentage", operator: "gte", percent: 0, of: { kind: "column", columnId: "region" } })).toBe(false);
  });

  it("evaluates a formula through the port, and never matches without one or on a failure", () => {
    const formula: ConditionalFormattingPorts<Sale>["formula"] = {
      evaluate: (expression, context) =>
        expression === "fail" ? { ok: false } : { ok: true, value: context.getValue("revenue") === 950 },
    };
    expect(matches({ kind: "formula", expression: "=revenue=950" }, SALE, "revenue", { formula })).toBe(true);
    expect(matches({ kind: "formula", expression: "fail" }, SALE, "revenue", { formula })).toBe(false);
    expect(matches({ kind: "formula", expression: "=revenue=950" })).toBe(false);
    expect(matches({ kind: "formula", expression: "=x" }, { ...SALE, revenue: 1 }, "revenue", { formula })).toBe(false);
  });

  it("calls a registered typed predicate", () => {
    const isLondon: RowPredicate<Sale> = (context) => context.row.region === "London";
    const predicates = new Map([["isLondon", isLondon]]);
    expect(matches({ kind: "predicate", predicateId: "isLondon" }, { ...SALE, region: "London" }, "region", { predicates })).toBe(
      true,
    );
    expect(matches({ kind: "predicate", predicateId: "isLondon" }, SALE, "region", { predicates })).toBe(false);
    expect(matches({ kind: "predicate", predicateId: "missing" }, SALE, "region", { predicates })).toBe(false);
    expect(matches({ kind: "predicate", predicateId: "isLondon" }, SALE, "region")).toBe(false);
  });
});

describe("priority, scope and conflicts", () => {
  const rules: readonly ConditionalRuleInput[] = [
    {
      id: "below-target",
      priority: 1,
      columnId: "revenue",
      condition: { kind: "threshold", operator: "lt", value: 1000 },
      style: { tone: "warning", surface: "soft" },
    },
    {
      id: "far-below",
      priority: 0,
      columnId: "revenue",
      condition: { kind: "threshold", operator: "lt", value: 960 },
      style: { tone: "danger" },
    },
    {
      id: "bold-overdue",
      priority: 2,
      scope: "row",
      columnId: "status",
      condition: { kind: "text", operator: "equals", value: "Overdue" },
      style: { weight: "strong", tone: "muted" },
    },
  ];

  it("takes each facet from the highest-priority rule that sets it, and combines the rest", () => {
    const style = resolveCellStyle(compile(rules), "revenue", contextOf(SALE));
    expect(style).toEqual({
      tone: "danger",
      surface: "soft",
      weight: "strong",
      ruleIds: ["far-below", "below-target", "bold-overdue"],
    });
  });

  it("styles the other cells of the row with row rules only", () => {
    expect(resolveCellStyle(compile(rules), "region", contextOf(SALE))).toEqual({
      tone: "muted",
      surface: null,
      weight: "strong",
      ruleIds: ["bold-overdue"],
    });
    expect(resolveRowStyle(compile(rules), contextOf(SALE))).toMatchObject({ ruleIds: ["bold-overdue"] });
  });

  it("puts a cell rule before a row rule of equal priority, then orders by id", () => {
    const compiled = compile([
      { id: "b", priority: 0, scope: "row", columnId: "revenue", condition: { kind: "dateRange" }, style: { tone: "info" } },
      { id: "z", priority: 0, columnId: "revenue", condition: { kind: "dateRange" }, style: { tone: "success" } },
      { id: "a", priority: 0, columnId: "revenue", condition: { kind: "dateRange" }, style: { tone: "warning" } },
    ]);
    expect(compiled.rules.map((rule) => rule.id)).toEqual(["a", "z", "b"]);
    expect(resolveCellStyle(compiled, "revenue", contextOf(SALE)).tone).toBe("warning");
  });

  it("stops at a matching rule with stopIfTrue", () => {
    const compiled = compile([
      {
        id: "first",
        priority: 0,
        columnId: "revenue",
        condition: { kind: "dateRange" },
        style: { tone: "info" },
        stopIfTrue: true,
      },
      { id: "second", priority: 1, columnId: "revenue", condition: { kind: "dateRange" }, style: { weight: "strong" } },
    ]);
    expect(resolveCellStyle(compiled, "revenue", contextOf(SALE))).toEqual({
      tone: "info",
      surface: null,
      weight: null,
      ruleIds: ["first"],
    });
  });

  it("lets a later rule set a facet an earlier match left out", () => {
    const compiled = compile([
      { id: "bold", priority: 0, columnId: "revenue", condition: { kind: "dateRange" }, style: { weight: "strong" } },
      {
        id: "tint",
        priority: 1,
        columnId: "revenue",
        condition: { kind: "dateRange" },
        style: { tone: "success", surface: "solid" },
      },
    ]);
    expect(resolveCellStyle(compiled, "revenue", contextOf(SALE))).toEqual({
      tone: "success",
      surface: "solid",
      weight: "strong",
      ruleIds: ["bold", "tint"],
    });
  });

  it("returns the shared empty style when nothing matches", () => {
    const compiled = compile([
      {
        id: "none",
        columnId: "revenue",
        condition: { kind: "threshold", operator: "gt", value: 1e9 },
        style: { tone: "danger" },
      },
    ]);
    expect(resolveCellStyle(compiled, "revenue", contextOf(SALE))).toBe(NO_CONDITIONAL_STYLE);
    expect(resolveRowStyle(compiled, contextOf(SALE))).toBe(NO_CONDITIONAL_STYLE);
  });

  it("gives the same style whatever order the rules come in (property)", () => {
    const arbitraryRule = fc.record({
      priority: fc.integer({ min: 0, max: 3 }),
      scope: fc.constantFrom("cell", "row"),
      columnId: fc.constantFrom("revenue", "status"),
      threshold: fc.integer({ min: 0, max: 2000 }),
      tone: fc.constantFrom("success", "warning", "danger", "info", "neutral", "muted"),
      weight: fc.constantFrom("regular", "strong", undefined),
      stopIfTrue: fc.boolean(),
    });
    fc.assert(
      fc.property(
        fc
          .array(arbitraryRule, { maxLength: 12 })
          .chain((drafts) =>
            fc.tuple(
              fc.constant(drafts),
              fc.shuffledSubarray([...drafts.keys()], { minLength: drafts.length, maxLength: drafts.length }),
            ),
          ),
        fc.integer({ min: 0, max: 2000 }),
        ([drafts, order], revenue) => {
          const inputs: ConditionalRuleInput[] = drafts.map((draft, index) => ({
            id: `rule-${String(index)}`,
            priority: draft.priority,
            scope: draft.scope,
            columnId: draft.columnId,
            condition: { kind: "threshold", operator: "lte", value: draft.threshold },
            style: { tone: draft.tone, weight: draft.weight },
            stopIfTrue: draft.stopIfTrue,
          }));
          const sale = { ...SALE, revenue };
          const forward = resolveCellStyle(compile(inputs), "revenue", contextOf(sale));
          const shuffled = order.flatMap((index) => inputs.filter((_, position) => position === index));
          expect(resolveCellStyle(compile(shuffled), "revenue", contextOf(sale))).toEqual(forward);
          expect(resolveCellStyle(compile(inputs.toReversed()), "revenue", contextOf(sale))).toEqual(forward);
          expect(resolveCellStyle(compile(inputs), "revenue", contextOf(sale))).toEqual(forward);
        },
      ),
    );
  });

  it("never changes the records it reads", () => {
    const frozen = Object.freeze({ ...SALE });
    const compiled = compile(rules);
    expect(() => resolveCellStyle(compiled, "revenue", contextOf(frozen))).not.toThrow();
    expect(frozen).toEqual(SALE);
  });
});

describe("compiling rules", () => {
  it("throws for a duplicate id, which would make the order ambiguous", () => {
    const rule: ConditionalRuleInput = {
      id: "same",
      columnId: "revenue",
      condition: { kind: "dateRange" },
      style: { tone: "info" },
    };
    expect(() => compileConditionalRules([rule, rule], { columnIds: COLUMNS })).toThrow(DuplicateConditionalRuleIdError);
    expect(() => compileConditionalRules([rule, { ...rule, priority: 3 }], { columnIds: COLUMNS })).toThrow(
      expect.objectContaining({ name: "DuplicateConditionalRuleIdError", ruleId: "same" }),
    );
  });

  it("warns about and leaves out every other problem", () => {
    const { compiled, warnings } = compileConditionalRules(
      [
        { id: "bad-range", columnId: "revenue", condition: { kind: "range", min: 5, max: 1 }, style: { tone: "info" } },
        { id: "no-style", columnId: "revenue", condition: { kind: "dateRange" }, style: {} },
        { id: "bad-dates", columnId: "closedAt", condition: { kind: "dateRange", from: 10, to: 5 }, style: { tone: "info" } },
        { id: "", columnId: "revenue", condition: { kind: "dateRange" }, style: { tone: "info" } },
        { id: "orphan", columnId: "nowhere", condition: { kind: "dateRange" }, style: { tone: "info" } },
        {
          id: "orphan-ref",
          columnId: "revenue",
          condition: { kind: "percentage", operator: "gt", percent: 1, of: { kind: "column", columnId: "gone" } },
          style: { tone: "info" },
        },
        {
          id: "no-predicate",
          columnId: "revenue",
          condition: { kind: "predicate", predicateId: "nope" },
          style: { tone: "info" },
        },
        { id: "kept", columnId: "revenue", condition: { kind: "predicate", predicateId: "known" }, style: { tone: "info" } },
      ],
      { columnIds: COLUMNS, predicateIds: new Set(["known"]) },
    );
    expect(compiled.rules.map((rule) => rule.id)).toEqual(["kept"]);
    expect(warnings.map((warning) => [warning.code, warning.ruleId])).toEqual([
      ["invalid-rule", "bad-range"],
      ["invalid-rule", "no-style"],
      ["invalid-rule", "bad-dates"],
      ["invalid-rule", ""],
      ["unknown-column", "orphan"],
      ["unknown-reference-column", "orphan-ref"],
      ["unknown-predicate", "no-predicate"],
    ]);
    expect(warnings.at(0)?.message).toContain("A range's min must not exceed its max");
  });

  it("warns about input without a readable id", () => {
    const { warnings } = compileConditionalRules(
      // A saved view read from storage may hold anything; the id is the only part checked before parsing.
      [JSON.parse('{"columnId":"revenue"}')],
      { columnIds: COLUMNS },
    );
    expect(warnings).toMatchObject([{ code: "invalid-rule", ruleId: null }]);
  });

  it("keeps a predicate rule unchecked when no predicate ids are given", () => {
    const { compiled } = compileConditionalRules(
      [{ id: "p", columnId: "revenue", condition: { kind: "predicate", predicateId: "any" }, style: { tone: "info" } }],
      { columnIds: COLUMNS },
    );
    expect(compiled.rules).toHaveLength(1);
  });

  it("keeps at most the rule limit", () => {
    const inputs: ConditionalRuleInput[] = Array.from({ length: MAX_CONDITIONAL_RULES + 2 }, (_, index) => ({
      id: `r${String(index)}`,
      columnId: "revenue",
      condition: { kind: "dateRange" },
      style: { tone: "info" },
    }));
    const { compiled, warnings } = compileConditionalRules(inputs, { columnIds: COLUMNS });
    expect(compiled.rules).toHaveLength(MAX_CONDITIONAL_RULES);
    expect(warnings.map((warning) => warning.code)).toEqual(["too-many-rules", "too-many-rules"]);
  });
});
