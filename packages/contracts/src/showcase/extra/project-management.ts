// The rows of the showcase's project-management dataset (extra scenario E5), as `/showcase-datasets/project-management`
// serves them: the tasks of several projects. Money is in sen; days are calendar days.

import { z } from "zod";

/** One task. */
export const ProjectTaskSchema = z.object({
  id: z.string(),
  project: z.string(),
  title: z.string(),
  owner: z.string(),
  status: z.enum(["todo", "in-progress", "review", "blocked", "done"]),
  priority: z.enum(["Low", "Medium", "High"]),
  progress: z.int().min(0).max(100),
  budget: z.int().min(0),
  spent: z.int().min(0),
  estimateHours: z.int().min(1),
  loggedHours: z.int().min(0),
  startDate: z.iso.date(),
  dueDate: z.iso.date(),
});
export type ProjectTask = z.output<typeof ProjectTaskSchema>;
