import { z } from "zod";

const MAX_FILE_NAME_LENGTH = 255;

/** The multipart field that carries the file. */
export const UPLOAD_FIELD = "file";

/** What an upload endpoint accepts. */
export interface UploadRules {
  readonly mimeTypes: readonly `${string}/${string}`[];
  readonly maxBytes: number;
}

/** What is known about a file before anyone reads it. A browser `File` has these fields as they are. */
export interface FileInfo {
  name: string;
  type: string;
  size: number;
}

/**
 * Checks a file against an endpoint's rules, before sending it and again when it arrives. `type` is what the sender
 * claims; an endpoint that stores files must still check their content.
 */
export function fileInfoSchema(rules: UploadRules): z.ZodType<FileInfo, FileInfo> {
  return z.object({
    name: z.string().min(1).max(MAX_FILE_NAME_LENGTH),
    type: z.string().refine((type): boolean => rules.mimeTypes.some((allowed): boolean => allowed === type), {
      error: `File type must be one of: ${rules.mimeTypes.join(", ")}`,
    }),
    size: z
      .number()
      .int()
      .positive({ error: "File must not be empty" })
      .max(rules.maxBytes, { error: `File must be at most ${rules.maxBytes} bytes` }),
  });
}
