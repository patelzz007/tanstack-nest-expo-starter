// The rows of the showcase's role-permissions dataset (#51), as `/showcase-datasets/role-permissions` serves them: each
// permission, and whether each role holds it, one field a role (D1). The owner's field cannot be changed, so no change
// locks the owner out.

import { z } from "zod";

/** The roles, from the least to the most trusted. */
export const PermissionRoleSchema = z.enum(["viewer", "editor", "admin", "owner"]);
export type PermissionRole = z.output<typeof PermissionRoleSchema>;

/** One permission, and whether each role holds it. */
export const RolePermissionRowSchema = z.object({
  id: z.string().min(1),
  area: z.string().min(1),
  permission: z.string().min(1),
  viewer: z.boolean(),
  editor: z.boolean(),
  admin: z.boolean(),
  owner: z.boolean(),
});
export type RolePermissionRow = z.output<typeof RolePermissionRowSchema>;
