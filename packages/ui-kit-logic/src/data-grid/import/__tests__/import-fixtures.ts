// Shared fixtures of the import tests: parsed tables built from plain values, text sources, and a recording committer.

import { z } from "zod";

import { toDocumentValue, type CellInput, type ColumnValueType } from "../../export/document-value";
import type { CommitBatch, CommitOutcome, FileSource, ImportCommitter, ParseContext } from "../../ports/import-ports";
import type { ImportField } from "../column-mapping";
import { DEFAULT_IMPORT_LIMITS, type ParsedTable } from "../parsed-table";
import { memoryFileSource } from "../source-bytes";

/** A parsed table of text-typed cells (numbers stay numbers, booleans booleans), rows numbered from 2 like a sheet. */
export function parsedTable(
  headers: readonly string[],
  rows: readonly (readonly CellInput[])[],
  type: ColumnValueType = "text",
): ParsedTable {
  return {
    headers,
    keys: headers,
    columnTypes: headers.map((): null => null),
    rows: rows.map((cells, index: number) => ({
      sourceRow: index + 2,
      cells: cells.map((cell: CellInput) => toDocumentValue(cell, type)),
    })),
  };
}

/** A UTF-8 text source. */
export function textSource(text: string, name = "data.json", mediaType = "application/json"): FileSource {
  return memoryFileSource(new TextEncoder().encode(text), name, mediaType);
}

/** A parse context with the default limits. */
export const PARSE_CONTEXT: ParseContext = { limits: DEFAULT_IMPORT_LIMITS, timeZone: "UTC" };

/** The fields of the contact import the tests use. */
export const CONTACT_FIELDS: readonly ImportField[] = [
  { id: "email", label: "Email", type: "text", required: true, aliases: ["e-mail", "mail"] },
  { id: "name", label: "Full name", type: "text" },
  { id: "age", label: "Age", type: "number" },
  { id: "active", label: "Active", type: "boolean" },
  { id: "joinedAt", label: "Joined", type: "date" },
];

/** The contact record the consumer's schema produces. */
export const ContactSchema = z.object({
  email: z.email(),
  name: z.string().nullable(),
  age: z.number().int().min(0).nullable(),
  active: z.boolean().nullable(),
  joinedAt: z.number().nullable(),
});

/** A contact. */
export type Contact = z.output<typeof ContactSchema>;

/** A committer that records each batch and answers with the next scripted outcome (committed by default). */
export class RecordingCommitter implements ImportCommitter<Contact> {
  public readonly batches: CommitBatch<Contact>[] = [];
  public readonly supportsAtomic: boolean;
  private readonly outcomes: (CommitOutcome | Error)[];

  /** A committer answering with `outcomes` in turn. */
  public constructor(supportsAtomic: boolean, outcomes: readonly (CommitOutcome | Error)[] = []) {
    this.supportsAtomic = supportsAtomic;
    this.outcomes = [...outcomes];
  }

  /** Records the batch and answers. */
  public commit(batch: CommitBatch<Contact>): Promise<CommitOutcome> {
    this.batches.push(batch);
    const next = this.outcomes.shift() ?? { kind: "committed", rejected: [] };
    return next instanceof Error ? Promise.reject(next) : Promise.resolve(next);
  }
}
