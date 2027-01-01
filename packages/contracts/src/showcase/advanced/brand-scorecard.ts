// The rows of the showcase's brand-scorecard dataset (Advanced scenario 25), as `/showcase-datasets/brand-scorecard`
// serves them: one row per metric, with a value and twelve months for each of eight invented brands. The API stores
// them as plain JSON; a table parses them with this schema.

import { z } from "zod";

/** A brand column: its id, its name and its two-letter mark. */
export interface BrandColumn {
  readonly id: string;
  readonly name: string;
  readonly mark: string;
}

const BRAND_NAMES = ["Zolvar", "Varinth", "Kestora", "Lumarq", "Quazen", "Orthavi", "Pexalon", "Nimbrel"];

/** The brand columns: eight invented brands, keyed `b1` … `b8` in the rows. */
export const BRAND_SCORECARD_BRANDS: readonly BrandColumn[] = BRAND_NAMES.map((name: string, index: number): BrandColumn => ({
  id: `b${String(index + 1)}`,
  name,
  mark: name.slice(0, 2).toUpperCase(),
}));

/** One metric row. `values` and `monthly` are keyed by brand id; `revenue`'s values are whole sen. */
export const BrandScorecardRowSchema = z.object({
  id: z.string(),
  metric: z.string(),
  format: z.enum(["percentage", "number", "currency"]),
  polarity: z.enum(["higher", "lower"]),
  values: z.record(z.string(), z.number()),
  monthly: z.record(z.string(), z.array(z.number()).length(12)),
  portfolioAverage: z.number(),
  leader: z.string(),
});
export type BrandScorecardRow = z.output<typeof BrandScorecardRowSchema>;
