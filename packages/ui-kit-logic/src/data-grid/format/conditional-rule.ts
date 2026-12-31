/**
 * Conditional formatting rules (spec §5.9): a condition on one column's value, the scope it styles (that cell, or the
 * whole row), a priority, and the style token it gives. The token is a semantic tone and a few named facets, never a
 * raw colour, and a rule never changes a record: it only says how a cell should look.
 *
 * Every rule is serialisable, so a saved view can keep it. A formula condition is evaluated through a port the formula
 * engine fills; a predicate condition names a typed function the consumer registers.
 */
import { z } from "zod";

import { CellToneSchema } from "./format-result";

/** The longest rule id, column id or predicate id accepted. */
const MAX_ID_LENGTH = 128;

/** The longest text a text condition compares or a formula condition holds. */
export const MAX_CONDITION_TEXT_LENGTH = 1000;

/** The highest priority number; lower numbers win. */
const MAX_PRIORITY = 1_000_000;

const IdSchema = z.string().min(1).max(MAX_ID_LENGTH);

/** A finite number. */
const FiniteSchema = z.number();

/** How a number is compared with a threshold. */
export const ComparisonOperatorSchema = z.enum(["gt", "gte", "lt", "lte", "eq", "neq"]);

/** One comparison operator. */
export type ComparisonOperator = z.output<typeof ComparisonOperatorSchema>;

/** How text is matched. `empty` and `notEmpty` ignore `value`. */
export const TextOperatorSchema = z.enum([
  "equals",
  "notEquals",
  "contains",
  "notContains",
  "startsWith",
  "endsWith",
  "empty",
  "notEmpty",
]);

/** One text operator. */
export type TextOperator = z.output<typeof TextOperatorSchema>;

/** What a percentage condition divides by: a fixed number, or another column of the same row (a target). */
export const PercentageReferenceSchema = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("constant"), value: FiniteSchema }),
  z.object({ kind: z.literal("column"), columnId: IdSchema }),
]);

/** One percentage reference. */
export type PercentageReference = z.output<typeof PercentageReferenceSchema>;

/** Every condition a rule can test. */
export const ConditionSchema = z.discriminatedUnion("kind", [
  /** The value against a threshold: `gt 100`. */
  z.object({ kind: z.literal("threshold"), operator: ComparisonOperatorSchema, value: FiniteSchema }),
  /** The value within `[min, max]`, both included, or outside it with `negate`. */
  z
    .object({ kind: z.literal("range"), min: FiniteSchema, max: FiniteSchema, negate: z.boolean().default(false) })
    .refine((range) => range.min <= range.max, { message: "A range's min must not exceed its max" }),
  /** The value as text. */
  z.object({
    kind: z.literal("text"),
    operator: TextOperatorSchema,
    value: z.string().max(MAX_CONDITION_TEXT_LENGTH).default(""),
    caseSensitive: z.boolean().default(false),
  }),
  /** An instant (epoch ms) in the half-open range `[from, to)`; `null` leaves that end open. */
  z
    .object({
      kind: z.literal("dateRange"),
      from: FiniteSchema.nullable().default(null),
      to: FiniteSchema.nullable().default(null),
    })
    .refine((range) => range.from === null || range.to === null || range.from <= range.to, {
      message: "A date range's start must not be after its end",
    }),
  /** `value / reference × 100` against a threshold in percent units: "at least 90 % of target". */
  z.object({
    kind: z.literal("percentage"),
    operator: ComparisonOperatorSchema,
    percent: FiniteSchema,
    of: PercentageReferenceSchema,
  }),
  /** A formula, evaluated by the formula engine through a port. */
  z.object({ kind: z.literal("formula"), expression: z.string().min(1).max(MAX_CONDITION_TEXT_LENGTH) }),
  /** A typed predicate the consumer registers under this id. */
  z.object({ kind: z.literal("predicate"), predicateId: IdSchema }),
]);

/** One parsed condition. */
export type Condition = z.output<typeof ConditionSchema>;

/** How a tone shows: as the text colour, a soft fill behind it, or a solid fill. */
export const ToneSurfaceSchema = z.enum(["text", "soft", "solid"]);

/** One tone surface. */
export type ToneSurface = z.output<typeof ToneSurfaceSchema>;

/** The weight of the text. */
export const TextWeightSchema = z.enum(["regular", "strong"]);

/** One text weight. */
export type TextWeight = z.output<typeof TextWeightSchema>;

/**
 * The style a rule gives: any of a tone, the surface the tone shows on, and a text weight. Each facet left out lets a
 * lower-priority rule set it, so two rules can combine (one colours, another makes bold).
 */
export const CellStyleTokenSchema = z
  .object({
    tone: CellToneSchema.optional(),
    surface: ToneSurfaceSchema.optional(),
    weight: TextWeightSchema.optional(),
  })
  .refine((style) => style.tone !== undefined || style.surface !== undefined || style.weight !== undefined, {
    message: "A style must set at least one facet",
  });

/** One parsed style token. */
export type CellStyleToken = z.output<typeof CellStyleTokenSchema>;

/** Which cells a rule styles: the cell whose value it reads, or every cell of that row. */
export const RuleScopeSchema = z.enum(["cell", "row"]);

/** One rule scope. */
export type RuleScope = z.output<typeof RuleScopeSchema>;

/** One conditional formatting rule. */
export const ConditionalRuleSchema = z.object({
  id: IdSchema,
  /** Lower numbers win. Rules of equal priority are ordered cell before row, then by id, so the order given never matters. */
  priority: z.int().min(0).max(MAX_PRIORITY).default(0),
  scope: RuleScopeSchema.default("cell"),
  /** The column whose value the condition reads; with `cell` scope, also the cell it styles. */
  columnId: IdSchema,
  condition: ConditionSchema,
  style: CellStyleTokenSchema,
  /** When it matches, no rule after it is applied to the same cell. */
  stopIfTrue: z.boolean().default(false),
});

/** One parsed rule. */
export type ConditionalRule = z.output<typeof ConditionalRuleSchema>;

/** What a rule may be written as, before defaults are filled. */
export type ConditionalRuleInput = z.input<typeof ConditionalRuleSchema>;
