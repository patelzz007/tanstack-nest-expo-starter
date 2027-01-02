// The messages between the page and the import Web Worker. The page streams the file to the worker in chunks (each
// chunk's buffer transferred, not copied), the worker parses it with the pure parsers of `@repo/ui-kit-logic` and
// sends back progress and the outcome. Each side parses what it receives with these schemas: a message is data from
// another program, never trusted.

import { ImportContentKindSchema, ImportLimitsSchema, ParsedTableSchema, type ParseOutcome } from "@repo/ui-kit-logic";
import { z } from "zod";

/**
 * Bytes, checked without `instanceof`: a cloned message's arrays may come from another realm (a test environment,
 * an extension), where `instanceof Uint8Array` is false for real bytes.
 */
const BytesSchema = z.custom<Uint8Array>(
  (value) => ArrayBuffer.isView(value) && Object.prototype.toString.call(value) === "[object Uint8Array]",
  "Expected bytes",
);

/** What the page sends: the start of a parse, a chunk of the file, or its end. */
export const WorkerRequestSchema = z.discriminatedUnion("type", [
  z.object({
    type: z.literal("start"),
    kind: ImportContentKindSchema,
    name: z.string(),
    mediaType: z.string(),
    size: z.number().int().min(0),
    limits: ImportLimitsSchema,
    timeZone: z.string(),
  }),
  z.object({ type: z.literal("chunk"), bytes: BytesSchema }),
  z.object({ type: z.literal("end") }),
]);

/** What the page sends. */
export type WorkerRequest = z.output<typeof WorkerRequestSchema>;

/** A warning or an error, as a message carries it. */
const NoticeSchema = z.object({ code: z.string(), message: z.string() });

/** A parse outcome, as a message carries it. */
export const ParseOutcomeSchema = z.discriminatedUnion("ok", [
  z.object({ ok: z.literal(true), table: ParsedTableSchema, warnings: z.array(NoticeSchema) }),
  z.object({ ok: z.literal(false), error: NoticeSchema }),
]);

/** What the worker sends: progress, or the outcome. */
export const WorkerResponseSchema = z.discriminatedUnion("type", [
  z.object({
    type: z.literal("progress"),
    progress: z.object({
      phase: z.enum(["reading", "parsing", "validating", "committing"]),
      done: z.number(),
      total: z.number().nullable(),
    }),
  }),
  z.object({ type: z.literal("result"), outcome: ParseOutcomeSchema }),
]);

/** What the worker sends. */
export type WorkerResponse = z.output<typeof WorkerResponseSchema> | { readonly type: "result"; readonly outcome: ParseOutcome };
