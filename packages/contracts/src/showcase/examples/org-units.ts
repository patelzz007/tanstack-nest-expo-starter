// The rows of the showcase's org-units dataset (#51): the tree-variants recipe's organisation. A row is a department,
// holding its teams, each holding its people.

import { z } from "zod";

/** What a unit of the organisation is. */
export const OrgUnitKindSchema = z.enum(["Department", "Team", "Person"]);
export type OrgUnitKind = z.output<typeof OrgUnitKindSchema>;

/** One unit: a department, a team in it, or a person in a team. A department and a team hold the units under them. */
export interface OrgUnitRow {
  readonly id: string;
  readonly name: string;
  readonly kind: OrgUnitKind;
  readonly headcount: number;
  readonly children?: readonly OrgUnitRow[] | undefined;
}

/** Reads one unit and every unit under it. */
export const OrgUnitRowSchema: z.ZodType<OrgUnitRow> = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  kind: OrgUnitKindSchema,
  headcount: z.int().nonnegative(),
  /** The units under it: lazily, as the schema holds itself. */
  get children(): z.ZodOptional<z.ZodArray<z.ZodType<OrgUnitRow>>> {
    return z.array(OrgUnitRowSchema).optional();
  },
});
