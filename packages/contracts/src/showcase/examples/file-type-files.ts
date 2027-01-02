// The rows of the showcase's file-type-files dataset (#51): the file-type example's (6) files and folders.

import { z } from "zod";

/**
 * One folder or file. A folder counts its `items` and has no `size`; a file has its `size` in bytes and no `items`.
 * `type` is the family the Type column shows ("Document", "DWG file"), and `folderRank` 0 for a folder and 1 for a
 * file, so a sort by name can put the folders first.
 */
export const FileTypeFileRowSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  kind: z.enum(["folder", "file"]),
  folderRank: z.union([z.literal(0), z.literal(1)]),
  type: z.string().min(1),
  items: z.int().nonnegative().nullable(),
  size: z.int().nonnegative().nullable(),
  modifiedAtEpochMs: z.int(),
  owner: z.string().min(1),
});
export type FileTypeFileRow = z.output<typeof FileTypeFileRowSchema>;
