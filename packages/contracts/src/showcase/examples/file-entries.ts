// The rows of the showcase's file-entries dataset (#51): the file-browser recipe's shared drive, one row per folder or
// file. A row names the folder it is in, so a table reads one folder at a time.

import { z } from "zod";

/** What an entry is: a folder, or a file of one family. */
export const FileEntryKindSchema = z.enum(["folder", "document", "image", "other"]);
export type FileEntryKind = z.output<typeof FileEntryKindSchema>;

/**
 * One folder or file. `parentId` is the id of the folder it is in, `null` at the top of the drive. `folderRank` is 0
 * for a folder and 1 for a file, so a sort can put the folders first.
 */
export const FileEntryRowSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  kind: FileEntryKindSchema,
  sizeBytes: z.int().nonnegative(),
  modifiedEpochMs: z.int(),
  parentId: z.string().min(1).nullable(),
  folderRank: z.union([z.literal(0), z.literal(1)]),
});
export type FileEntryRow = z.output<typeof FileEntryRowSchema>;
