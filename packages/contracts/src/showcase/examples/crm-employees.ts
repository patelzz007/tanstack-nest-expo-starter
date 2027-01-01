// The rows of the showcase's crm-employees dataset (#51): the CRM recipe's staff directory.

import { z } from "zod";

/** Whether an employee is at work. */
export const EmployeeStatusSchema = z.enum(["active", "on-leave", "offboarding"]);
export type EmployeeStatus = z.output<typeof EmployeeStatusSchema>;

/** One employee. */
export const EmployeeRowSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  email: z.email(),
  title: z.string().min(1),
  department: z.string().min(1),
  location: z.string().min(1),
  status: EmployeeStatusSchema,
});
export type EmployeeRow = z.output<typeof EmployeeRowSchema>;
