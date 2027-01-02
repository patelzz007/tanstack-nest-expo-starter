// The import worker and its page-side parser, joined by an in-memory worker that clones (and transfers) every
// message as a real one would. The parsers are the real ones, ExcelJS included.

import {
  buildWorkbook,
  createTableDocument,
  DEFAULT_IMPORT_LIMITS,
  memoryFileSource,
  type FileSource,
  type ImportProgress,
  type ImportRecordParser,
  type ParseContext,
  type ParseOutcome,
} from "@repo/ui-kit-logic";

import { createExcelJsWorkbookWriter } from "../../xlsx/exceljs-workbook";
import { defaultImportParsers, installImportWorker, selfImportWorkerScope, type ImportWorkerScope } from "../import-worker";
import type { WorkerRequest, WorkerResponse } from "../import-worker-protocol";
import { createBrowserImportWorker, workerImportParser, type ImportWorkerPort } from "../worker-import-parser";

/** A worker in this thread: messages are cloned, buffers transferred, and nothing arrives after `terminate`. */
class MemoryWorker implements ImportWorkerPort {
  public terminated = false;
  public readonly posted: WorkerRequest["type"][] = [];
  public readonly scope: ImportWorkerScope;
  private readonly listeners: ((event: MessageEvent<WorkerRequest>) => void)[] = [];
  private onMessage: (event: MessageEvent<WorkerResponse>) => void = (): void => undefined;
  private onError: (event: ErrorEvent) => void = (): void => undefined;

  /** A worker running `install` on its scope. */
  public constructor(install: (scope: ImportWorkerScope) => void) {
    this.scope = {
      listen: (listener: (event: MessageEvent<WorkerRequest>) => void): void => {
        this.listeners.push(listener);
      },
      reply: (message: WorkerResponse): void => {
        this.answer(structuredClone(message));
      },
    };
    install(this.scope);
  }

  /** Keeps the page's handlers. */
  public listen(onMessage: (event: MessageEvent<WorkerResponse>) => void, onError: (event: ErrorEvent) => void): void {
    this.onMessage = onMessage;
    this.onError = onError;
  }

  /** Fails as a crashed worker would. */
  public fail(message: string): void {
    queueMicrotask((): void => {
      this.onError(new ErrorEvent("error", { message, cancelable: true }));
    });
  }

  /** Delivers an answer to the page, unless terminated. */
  public answer(data: WorkerResponse): void {
    this.deliver(new MessageEvent<WorkerResponse>("message", { data }));
  }

  /** Delivers an answer written as JSON, which need not follow the protocol. */
  public answerJson(json: string): void {
    this.deliver(new MessageEvent<WorkerResponse>("message", { data: JSON.parse(json) }));
  }

  /** Delivers a request to the worker. */
  public postMessage(message: WorkerRequest, transfer: Transferable[]): void {
    this.posted.push(message.type);
    if (this.terminated) {
      return;
    }
    const data = structuredClone(message, { transfer });
    queueMicrotask((): void => {
      for (const listener of this.listeners) {
        listener(new MessageEvent<WorkerRequest>("message", { data }));
      }
    });
  }

  /** Stops the worker. */
  public terminate(): void {
    this.terminated = true;
  }

  /** Delivers an event to the page, unless terminated. */
  private deliver(event: MessageEvent<WorkerResponse>): void {
    queueMicrotask((): void => {
      if (!this.terminated) {
        this.onMessage(event);
      }
    });
  }
}

const CONTEXT: ParseContext = { limits: DEFAULT_IMPORT_LIMITS, timeZone: "UTC" };

/** A UTF-8 source. */
function textSource(text: string, name = "rows.json"): FileSource {
  return memoryFileSource(new TextEncoder().encode(text), name, "application/json");
}

/** A turn of the event loop. */
function nextTurn(): Promise<void> {
  return new Promise<void>((resolve) => {
    setTimeout(resolve, 0);
  });
}

/** A worker factory that keeps the workers it made. */
function memoryWorkers(parsers: readonly ImportRecordParser[] = defaultImportParsers()): {
  readonly made: MemoryWorker[];
  readonly create: () => MemoryWorker;
} {
  const made: MemoryWorker[] = [];
  return {
    made,
    create: (): MemoryWorker => {
      const worker = new MemoryWorker((scope: ImportWorkerScope) => {
        installImportWorker(scope, parsers);
      });
      made.push(worker);
      return worker;
    },
  };
}

describe("workerImportParser with the import worker", () => {
  it("parses JSON in the worker, relaying progress, and terminates it", async () => {
    const workers = memoryWorkers();
    const progress: ImportProgress["phase"][] = [];
    const outcome = await workerImportParser("json", workers.create).parse(textSource('[{"a":1},{"a":2}]'), {
      ...CONTEXT,
      onProgress: (step: ImportProgress) => progress.push(step.phase),
    });
    expect(outcome.ok && outcome.table.rows.length).toBe(2);
    expect(progress).toEqual(["reading", "reading", "parsing"]);
    expect(workers.made.at(0)?.posted).toEqual(["start", "chunk", "end"]);
    expect(workers.made.at(0)?.terminated).toBe(true);
  });

  it("parses XLSX in the worker with ExcelJS", async () => {
    const { document } = createTableDocument({
      title: "S",
      columns: [{ id: "n", header: "N", type: "number", widthHint: null, formulas: false }],
      rows: [{ kind: "data", id: "1", depth: 0, cells: [{ value: { kind: "number", number: 7 }, text: "7" }] }],
    });
    const { workbook } = buildWorkbook([{ document }], { values: "raw", formulas: "keep", timeZone: "UTC" });
    const bytes = await createExcelJsWorkbookWriter().write(workbook);
    const outcome = await workerImportParser("xlsx", memoryWorkers().create).parse(
      memoryFileSource(bytes, "s.xlsx", ""),
      CONTEXT,
    );
    expect(outcome.ok && outcome.table.rows.at(0)?.cells).toEqual([{ kind: "number", number: 7 }]);
  });

  it("parses a CSV file with the default parsers, off the page", async () => {
    const outcome = await workerImportParser("text", memoryWorkers().create).parse(
      textSource("email,age\nada@x.io,36\n", "a.csv"),
      CONTEXT,
    );
    expect(outcome.ok && outcome.table.headers).toEqual(["email", "age"]);
    expect(outcome.ok && outcome.table.rows.at(0)?.cells).toEqual([
      { kind: "text", text: "ada@x.io" },
      { kind: "text", text: "36" },
    ]);
  });

  it("reports a kind the worker cannot parse, and a parser that throws", async () => {
    expect(await workerImportParser("text", memoryWorkers([]).create).parse(textSource("a,b"), CONTEXT)).toEqual({
      ok: false,
      error: { code: "unsupported-content", message: "The import worker has no text parser." },
    });
    const throwing: ImportRecordParser = { kind: "json", parse: (): Promise<ParseOutcome> => Promise.reject(new Error("boom")) };
    const stringly: ImportRecordParser = { kind: "text", parse: (): Promise<ParseOutcome> => Promise.reject("bang") };
    expect(await workerImportParser("json", memoryWorkers([throwing]).create).parse(textSource("[]"), CONTEXT)).toEqual({
      ok: false,
      error: { code: "parse-failed", message: "The file could not be parsed (boom)." },
    });
    expect(await workerImportParser("text", memoryWorkers([stringly]).create).parse(textSource("x"), CONTEXT)).toMatchObject({
      error: { message: "The file could not be parsed (bang)." },
    });
  });

  it("stops streaming at the byte limit, even when the size lied", async () => {
    const lying: FileSource = { ...textSource("[1,2,3,4]"), size: 1 };
    const workers = memoryWorkers();
    const limits = { ...DEFAULT_IMPORT_LIMITS, maxBytes: 4 };
    const outcome = await workerImportParser("json", workers.create).parse(lying, { ...CONTEXT, limits });
    expect(outcome).toMatchObject({ ok: false, error: { code: "too-large" } });
    expect(workers.made.at(0)?.posted).toEqual(["start"]);
  });

  it("is cancelled before starting a worker, or by terminating it", async () => {
    const workers = memoryWorkers();
    const cancelled = await workerImportParser("json", workers.create).parse(textSource("[]"), {
      ...CONTEXT,
      signal: AbortSignal.abort(),
    });
    expect(cancelled).toEqual({ ok: false, error: { code: "cancelled", message: "The import was cancelled." } });
    expect(workers.made).toEqual([]);

    const controller = new AbortController();
    const hanging: ImportRecordParser = {
      kind: "json",
      parse: (): Promise<ParseOutcome> => new Promise<ParseOutcome>(() => undefined),
    };
    const slow = memoryWorkers([hanging]);
    const parse = workerImportParser("json", slow.create).parse(textSource("[]"), { ...CONTEXT, signal: controller.signal });
    await nextTurn();
    controller.abort();
    expect(await parse).toMatchObject({ ok: false, error: { code: "cancelled" } });
    expect(slow.made.at(0)?.terminated).toBe(true);
  });

  it("reports a cancel during streaming", async () => {
    const controller = new AbortController();
    const source: FileSource = {
      ...textSource("[]"),
      chunks: async function* chunks(): AsyncGenerator<Uint8Array> {
        controller.abort();
        yield new Uint8Array(0);
      },
    };
    const outcome = await workerImportParser("json", memoryWorkers().create).parse(source, {
      ...CONTEXT,
      signal: controller.signal,
    });
    expect(outcome).toMatchObject({ ok: false, error: { code: "cancelled" } });
  });

  it("reports a source that cannot be read", async () => {
    /** A source whose reading fails with `reason`. */
    const failing = (reason: Error | string): FileSource => ({
      ...textSource("[]"),
      chunks: async function* chunks(): AsyncGenerator<Uint8Array> {
        yield* [];
        throw reason;
      },
    });
    expect(await workerImportParser("json", memoryWorkers().create).parse(failing(new Error("gone")), CONTEXT)).toEqual({
      ok: false,
      error: { code: "read-failed", message: "The file could not be read (gone)." },
    });
    expect(await workerImportParser("json", memoryWorkers().create).parse(failing("denied"), CONTEXT)).toMatchObject({
      error: { message: "The file could not be read (denied)." },
    });
  });

  it("stops reading once the worker has answered", async () => {
    const reads: number[] = [];
    const worker = memoryWorkers().create();
    const source: FileSource = {
      ...textSource("[]"),
      chunks: async function* chunks(): AsyncGenerator<Uint8Array> {
        reads.push(1);
        yield new Uint8Array(1);
        worker.answer({ type: "result", outcome: { ok: false, error: { code: "x", message: "early" } } });
        await nextTurn();
        reads.push(2);
        yield new Uint8Array(1);
        reads.push(3);
      },
    };
    expect(await workerImportParser("json", () => worker).parse(source, CONTEXT)).toMatchObject({ error: { message: "early" } });
    await nextTurn();
    expect(reads).toEqual([1, 2]);
  });
});

describe("the page side, against a misbehaving worker", () => {
  /** A worker that does nothing but run `answer` when a parse starts. */
  function scripted(answer: (worker: MemoryWorker) => void): () => MemoryWorker {
    return (): MemoryWorker => {
      const worker = new MemoryWorker((): void => undefined);
      const post = worker.postMessage.bind(worker);
      worker.postMessage = (message: WorkerRequest, transfer: Transferable[]): void => {
        post(message, transfer);
        if (message.type === "start") {
          answer(worker);
        }
      };
      return worker;
    };
  }

  it("refuses an answer that does not follow the protocol", async () => {
    const parser = workerImportParser(
      "json",
      scripted((worker: MemoryWorker) => {
        worker.answerJson('{"type":"result","outcome":{"ok":true,"table":{"headers":[1]}}}');
      }),
    );
    expect(await parser.parse(textSource("[]"), CONTEXT)).toEqual({
      ok: false,
      error: { code: "worker-failed", message: "The import worker sent an answer that does not follow the protocol." },
    });
  });

  it("reports a worker that stops with an error", async () => {
    const parser = workerImportParser(
      "json",
      scripted((worker: MemoryWorker) => {
        worker.fail("out of memory");
      }),
    );
    expect(await parser.parse(textSource("[]"), CONTEXT)).toEqual({
      ok: false,
      error: { code: "worker-failed", message: "The import worker stopped with an error (out of memory)." },
    });
  });

  it("reports a worker that cannot start, as where a page's policy or environment has no workers", async () => {
    const noWorker = (): ImportWorkerPort => {
      throw new ReferenceError("Worker is not defined");
    };
    const refused = (): ImportWorkerPort => {
      throw "blocked by worker-src";
    };
    expect(await workerImportParser("json", noWorker).parse(textSource("[]"), CONTEXT)).toEqual({
      ok: false,
      error: { code: "worker-failed", message: "The import worker could not start (Worker is not defined)." },
    });
    expect(await workerImportParser("xlsx", refused).parse(textSource("x"), CONTEXT)).toMatchObject({
      error: { code: "worker-failed", message: "The import worker could not start (blocked by worker-src)." },
    });
  });
});

describe("installImportWorker", () => {
  /** A message event carrying a request. */
  function request(data: WorkerRequest): MessageEvent<WorkerRequest> {
    return new MessageEvent<WorkerRequest>("message", { data });
  }

  /** A message event carrying JSON, which need not follow the protocol. */
  function rawRequest(json: string): MessageEvent<WorkerRequest> {
    return new MessageEvent<WorkerRequest>("message", { data: JSON.parse(json) });
  }

  /** The answers of a worker to message events. */
  async function answers(...events: readonly MessageEvent<WorkerRequest>[]): Promise<WorkerResponse[]> {
    const received: WorkerResponse[] = [];
    const listeners: ((event: MessageEvent<WorkerRequest>) => void)[] = [];
    installImportWorker(
      {
        listen: (listener: (event: MessageEvent<WorkerRequest>) => void): void => {
          listeners.push(listener);
        },
        reply: (message: WorkerResponse): void => {
          received.push(message);
        },
      },
      defaultImportParsers(),
    );
    for (const event of events) {
      for (const listener of listeners) {
        listener(event);
      }
    }
    await nextTurn();
    return received;
  }

  it("refuses messages it does not understand, and an end without a start", async () => {
    expect(await answers(rawRequest('{"type":"chunk","bytes":"not bytes"}'), request({ type: "end" }))).toEqual([
      {
        type: "result",
        outcome: {
          ok: false,
          error: { code: "invalid-request", message: "The import worker received a message it does not understand." },
        },
      },
      {
        type: "result",
        outcome: {
          ok: false,
          error: { code: "invalid-request", message: "The import worker received the end of a file it was never sent." },
        },
      },
    ]);
  });

  it("starts afresh on a new start", async () => {
    const start: WorkerRequest = {
      type: "start",
      kind: "json",
      name: "a.json",
      mediaType: "",
      size: 2,
      limits: DEFAULT_IMPORT_LIMITS,
      timeZone: "UTC",
    };
    const received = await answers(
      request(start),
      request({ type: "chunk", bytes: new TextEncoder().encode("garbage") }),
      request(start),
      request({ type: "chunk", bytes: new TextEncoder().encode("[1]") }),
      request({ type: "end" }),
    );
    expect(received.at(-1)).toEqual({
      type: "result",
      outcome: {
        ok: false,
        error: { code: "invalid-json", message: "The JSON is neither a grid export nor an array of objects." },
      },
    });
  });
});

describe("the browser worker", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("is a module worker started from the entry file, which the port drives", () => {
    const calls: string[] = [];
    vi.stubGlobal(
      "Worker",
      class FakeWorker {
        /** Records how the worker was started. */
        public constructor(url: URL, options: WorkerOptions) {
          calls.push(`start ${String(/import-worker-entry\.ts/.test(url.href))} ${options.type ?? ""}`);
        }

        /** Records a message. */
        public postMessage(message: WorkerRequest, transfer: Transferable[]): void {
          calls.push(`post ${message.type} ${String(transfer.length)}`);
        }

        /** Records a listener. */
        public addEventListener(type: string): void {
          calls.push(`listen ${type}`);
        }

        /** Records the stop. */
        public terminate(): void {
          calls.push("terminate");
        }
      },
    );
    const worker = createBrowserImportWorker();
    worker.postMessage({ type: "end" }, []);
    worker.listen(
      (): void => undefined,
      (): void => undefined,
    );
    worker.terminate();
    expect(calls).toEqual(["start true module", "post end 0", "listen message", "listen error", "terminate"]);
  });

  it("has a global scope that hears the page and answers it", () => {
    const added = vi.spyOn(self, "addEventListener");
    const posted = vi.spyOn(self, "postMessage").mockImplementation((): void => undefined);
    const scope = selfImportWorkerScope();
    const listener = (): void => undefined;
    scope.listen(listener);
    scope.reply({ type: "progress", progress: { phase: "parsing", done: 0, total: null } });
    expect(added).toHaveBeenCalledWith("message", listener);
    expect(posted).toHaveBeenCalledWith(
      { type: "progress", progress: { phase: "parsing", done: 0, total: null } },
      { transfer: [] },
    );
  });

  it("has an entry file that installs the worker on its global scope", async () => {
    const added = vi.spyOn(self, "addEventListener");
    await import("../import-worker-entry");
    expect(added).toHaveBeenCalledWith("message", expect.any(Function));
  });
});
