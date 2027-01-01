// The rows of the showcase's team-members dataset (free-example data F1), as `/showcase-datasets/team-members` serves
// them: the people directory most of the free examples list. The API stores them as plain JSON; a table parses them
// with this schema, so the admin and the API agree on one shape.

import { z } from "zod";

/** A member's standing in the directory. */
export const TeamMemberStatusSchema = z.enum(["active", "pending", "inactive", "blocked"]);
export type TeamMemberStatus = z.output<typeof TeamMemberStatusSchema>;

/** Whether a member is online now. */
export const TeamMemberPresenceSchema = z.enum(["online", "away", "offline"]);
export type TeamMemberPresence = z.output<typeof TeamMemberPresenceSchema>;

/** One member. The balance is in sen; `joinedAt` and `lastActiveAt` are epoch milliseconds. */
export const TeamMemberRowSchema = z.object({
  id: z.string(),
  name: z.string(),
  initials: z.string().length(2),
  email: z.email(),
  company: z.string(),
  department: z.string(),
  team: z.string(),
  role: z.string(),
  country: z.string(),
  countryCode: z.string().length(2),
  flag: z.string().min(1),
  status: TeamMemberStatusSchema,
  presence: TeamMemberPresenceSchema,
  balance: z.int().min(0),
  transactions: z.int().min(0),
  joinedAt: z.int(),
  lastActiveAt: z.int(),
  bio: z.string().min(1),
});
export type TeamMemberRow = z.output<typeof TeamMemberRowSchema>;
