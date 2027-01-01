// The page's side of the import Web Worker: an `ImportRecordParser` that parses in a worker, so a large file never
// blocks the page. It streams the file to the worker in chunks (each buffer transferred), stopping at the byte limit;
// relays the worker's progress; checks the worker's answer against the protocol's schemas; and cancels by
// terminating the worker. One worker per parse.

import {
  IMPORT_CANCELLED,
  SOURCE_CHUNK_BYTES,
  tooLarge,
  type FileSource,
  type ImportContentKind,
  type ImportRecordParser,
  type ParseContext,
  type ParseOutcome,
} from "@repo/ui-kit-logic";

import { WorkerResponseSchema, type WorkerRequest, type WorkerResponse } from "./import-worker-protocol";

/** What the page needs from a worker: to send it messages, to hear its answers and errors, and to stop it. */
export interface ImportWorkerPort {
  postMessage(message: WorkerRequest, transfer: Transferable[]): void;
  listen(onMessage: (event: MessageEvent<WorkerResponse>) => void, onError: (event: ErrorEvent) => void): void;
  terminate(): void;
}

/** Starts a worker. */
export type ImportWorkerFactory = () => ImportWorkerPort;

/** Starts the import worker of this package (Vite bundles the entry file as a module worker). */
export function createBrowserImportWorker(): ImportWorkerPort {
  const worker = new Worker(new URL("import-worker-entry.ts", import.meta.url), { type: "module", name: "grid-import" });
  return {
    postMessage: (message: WorkerRequest, transfer: Transferable[]): void => {
      worker.postMessage(message, transfer);
    },
    listen: (onMessage: (event: MessageEvent<WorkerResponse>) => void, onError: (event: ErrorEvent) => void): void => {
      worker.addEventListener("message", onMessage);
      worker.addEventListener("error", onError);
    },
    terminate: (): void => {
      worker.terminate();
    },
  };
}

/** The outcome of a worker that failed. */
function workerFailed(message: string): ParseOutcome {
  return { ok: false, error: { code: "worker-failed", message } };
}

/** The message of a thrown value. */
function messageOf<TThrown>(thrown: TThrown): string {
  return thrown instanceof Error ? thrown.message : String(thrown);
}

/**
 * Streams every chunk of the source to the worker until the parse ends, or says why it stopped: `null` when every
 * chunk was sent (or the parse already ended), else the outcome to give.
 */
async function streamSource(
  worker: ImportWorkerPort,
  source: FileSource,
  context: ParseContext,
  cleanup: AbortSignal,
): Promise<ParseOutcome | null> {
  let total = 0;
  for await (const chunk of source.chunks(SOURCE_CHUNK_BYTES, context.signal)) {
    if (cleanup.aborted) {
      // The parse already ended (the worker failed or answered early): stop reading.
      return null;
    }
    total += chunk.byteLength;
    if (total > context.limits.maxBytes) {
      return { ok: false, error: tooLarge(context.limits.maxBytes) };
    }
    // A copy owns its buffer, which can then be transferred instead of cloned.
    const bytes = chunk.slice();
    worker.postMessage({ type: "chunk", bytes }, [bytes.buffer]);
    context.onProgress?.({ phase: "reading", done: total, total: source.size });
  }
  // A cancel needs no answer here: the abort listener has already settled the parse.
  return null;
}

/** Sends the file to the worker and resolves with its answer, a failure, or a cancel, whichever comes first. */
function parseInWorker(
  worker: ImportWorkerPort,
  kind: ImportContentKind,
  source: FileSource,
  context: ParseContext,
  cleanup: AbortSignal,
): Promise<ParseOutcome> {
  return new Promise<ParseOutcome>((settle) => {
    context.signal?.addEventListener(
      "abort",
      (): void => {
        settle({ ok: false, error: IMPORT_CANCELLED });
      },
      { once: true, signal: cleanup },
    );
    worker.listen(
      (event: MessageEvent<WorkerResponse>): void => {
        const response = WorkerResponseSchema.safeParse(event.data);
        if (!response.success) {
          settle(workerFailed("The import worker sent an answer that does not follow the protocol."));
        } else if (response.data.type === "progress") {
          context.onProgress?.(response.data.progress);
        } else {
          settle(response.data.outcome);
        }
      },
      (event: ErrorEvent): void => {
        event.preventDefault();
        settle(workerFailed(`The import worker stopped with an error (${event.message}).`));
      },
    );
    const start: WorkerRequest = {
      type: "start",
      kind,
      name: source.name,
      mediaType: source.mediaType,
      size: source.size,
      limits: context.limits,
      timeZone: context.timeZone,
    };
    worker.postMessage(start, []);
    streamSource(worker, source, context, cleanup).then(
      (stopped: ParseOutcome | null): void => {
        if (stopped === null) {
          worker.postMessage({ type: "end" }, []);
        } else {
          settle(stopped);
        }
      },
      <TThrown>(error: TThrown): void => {
        settle({ ok: false, error: { code: "read-failed", message: `The file could not be read (${messageOf(error)}).` } });
      },
    );
  });
}

/**
 * An import parser that runs `kind`'s parser in a Web Worker.
 *
 * **How to use:** `parseImportFile(source, { parsers: [workerImportParser("xlsx"), workerImportParser("json")] })`.
 * **Design:** adapter of the `ImportRecordParser` port; the parsing itself is the domain's, in the worker.
 */
export function workerImportParser(
  kind: ImportContentKind,
  createWorker: ImportWorkerFactory = createBrowserImportWorker,
): ImportRecordParser {
  return {
    kind,
    parse: async (source: FileSource, context: ParseContext): Promise<ParseOutcome> => {
      if (context.signal?.aborted === true) {
        return { ok: false, error: IMPORT_CANCELLED };
      }
      // A page whose policy refuses workers (`worker-src`), or an environment without them, throws here: the import
      // reports that as its outcome rather than rejecting.
      let worker: ImportWorkerPort;
      try {
        worker = createWorker();
      } catch (thrown) {
        return workerFailed(`The import worker could not start (${messageOf(thrown)}).`);
      }
      const cleanup = new AbortController();
      try {
        return await parseInWorker(worker, kind, source, context, cleanup.signal);
      } finally {
        cleanup.abort();
        worker.terminate();
      }
    },
  };
}
