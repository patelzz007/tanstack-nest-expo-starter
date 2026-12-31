// The import Web Worker's side: a thin adapter. It gathers the chunks the page streams, then runs the pure parser of
// the file's kind from `@repo/ui-kit-logic` and posts progress and the outcome back. No parsing logic lives here.

import {
  jsonImportParser,
  memoryFileSource,
  textImportParser,
  workbookImportParser,
  type ImportProgress,
  type ImportRecordParser,
  type ParseOutcome,
} from "@repo/ui-kit-logic";

import { createExcelJsWorkbookReader } from "../xlsx/exceljs-workbook";
import { WorkerRequestSchema, type WorkerRequest, type WorkerResponse } from "./import-worker-protocol";

/** What the worker needs from its global scope (`self` in a worker): to hear the page, and to answer it. */
export interface ImportWorkerScope {
  listen(listener: (event: MessageEvent<WorkerRequest>) => void): void;
  reply(message: WorkerResponse): void;
}

/** The worker's global scope as an import worker scope. */
export function selfImportWorkerScope(): ImportWorkerScope {
  return {
    listen: (listener: (event: MessageEvent<WorkerRequest>) => void): void => {
      self.addEventListener("message", listener);
    },
    reply: (message: WorkerResponse): void => {
      // A worker answers only its own page, so there is no origin to name; the options carry no transfer.
      self.postMessage(message, { transfer: [] });
    },
  };
}

/** The parsers a worker runs by default: delimited text (CSV, TSV) through the CSV module, JSON, and XLSX through ExcelJS. */
export function defaultImportParsers(): readonly ImportRecordParser[] {
  return [textImportParser(), jsonImportParser(), workbookImportParser(createExcelJsWorkbookReader())];
}

/** A failed outcome. */
function failure(code: string, message: string): ParseOutcome {
  return { ok: false, error: { code, message } };
}

/** The bytes of the chunks, in one array. */
function joined(chunks: readonly Uint8Array[]): Uint8Array {
  const bytes = new Uint8Array(chunks.reduce((total: number, chunk: Uint8Array): number => total + chunk.byteLength, 0));
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return bytes;
}

/** The message of a thrown value. */
function messageOf<TThrown>(thrown: TThrown): string {
  return thrown instanceof Error ? thrown.message : String(thrown);
}

/**
 * Makes `scope` an import worker: one parse per worker (the page creates a worker per import and terminates it to
 * cancel).
 *
 * **How to use:** in the worker's entry file, `installImportWorker(selfImportWorkerScope(), defaultImportParsers())`.
 * **Design:** adapter; the parsers are the domain's.
 */
export function installImportWorker(scope: ImportWorkerScope, parsers: readonly ImportRecordParser[]): void {
  let start: Extract<WorkerRequest, { readonly type: "start" }> | null = null;
  const chunks: Uint8Array[] = [];
  const respond = (outcome: ParseOutcome): void => {
    scope.reply({ type: "result", outcome });
  };
  const finish = async (begun: Extract<WorkerRequest, { readonly type: "start" }>): Promise<void> => {
    const parser = parsers.find((candidate: ImportRecordParser): boolean => candidate.kind === begun.kind);
    if (parser === undefined) {
      respond(failure("unsupported-content", `The import worker has no ${begun.kind} parser.`));
      return;
    }
    try {
      const source = memoryFileSource(joined(chunks), begun.name, begun.mediaType);
      respond(
        await parser.parse(source, {
          limits: begun.limits,
          timeZone: begun.timeZone,
          onProgress: (progress: ImportProgress): void => {
            scope.reply({ type: "progress", progress });
          },
        }),
      );
    } catch (error) {
      respond(failure("parse-failed", `The file could not be parsed (${messageOf(error)}).`));
    }
  };
  scope.listen((event: MessageEvent<WorkerRequest>): void => {
    const request = WorkerRequestSchema.safeParse(event.data);
    if (!request.success) {
      respond(failure("invalid-request", "The import worker received a message it does not understand."));
      return;
    }
    const message = request.data;
    if (message.type === "start") {
      start = message;
      chunks.length = 0;
    } else if (message.type === "chunk") {
      chunks.push(message.bytes);
    } else if (start === null) {
      respond(failure("invalid-request", "The import worker received the end of a file it was never sent."));
    } else {
      void finish(start);
    }
  });
}
