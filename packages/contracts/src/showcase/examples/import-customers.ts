// The rows of the showcase's import-customers dataset (#51), as `/showcase-datasets/import-customers` serves them: the
// customers the CSV import recipe adds to, each under an id the API makes.

import { z } from "zod";

/** The plans a customer can be on. */
export const CustomerPlanSchema = z.enum(["starter", "team", "business"]);
export type CustomerPlan = z.output<typeof CustomerPlanSchema>;

/** One customer. */
export const ImportCustomerRowSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  email: z.string().min(1),
  plan: CustomerPlanSchema,
});
export type ImportCustomerRow = z.output<typeof ImportCustomerRowSchema>;
