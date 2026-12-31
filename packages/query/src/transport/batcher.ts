import { type BatchCall, isReadMethod, MAX_BATCH_CALLS } from "@repo/contracts";

import { cancelled, type RequestError, toRequestError } from "../request-error.js";
import type { Answer, CallToSend, HttpTransport } from "./http.js";

interface WaitingCall extends CallToSend {
  readonly resolve: (answer: Answer) => void;
  readonly reject: (error: RequestError) => void;
}

/** Writes a call as one entry of a batch. */
function toBatchCall({ request, idempotencyKey }: CallToSend): BatchCall {
  return { ...request, ...(idempotencyKey === undefined ? {} : { idempotencyKey }) };
}

/** Splits a list into parts of at most `size`. */
function chunk<TItem>(items: readonly TItem[], size: number): TItem[][] {
  const count = Math.ceil(items.length / size);
  return Array.from({ length: count }, (_, index): TItem[] => items.slice(index * size, (index + 1) * size));
}

/**
 * Collects the calls made at the same moment and sends them as one request. Reads and writes go apart, so that a slow
 * write does not hold up a screen, and a call that is alone goes out as an ordinary request.
 */
export class Batcher {
  private waiting: WaitingCall[] = [];

  public constructor(private readonly transport: HttpTransport) {}

  /** Sends a call with the others of this moment. Aborting its signal ends this call and leaves the others alone. */
  public send(call: CallToSend): Promise<Answer> {
    return new Promise((resolve, reject): void => {
      call.signal.addEventListener("abort", (): void => reject(cancelled()));
      // A timer and not a microtask: TanStack Query starts queries and mutations a few microtasks apart.
      if (this.waiting.length === 0) setTimeout((): void => this.flush(), 0);
      this.waiting.push({ ...call, resolve, reject });
    });
  }

  /** Sends everything that has collected. */
  private flush(): void {
    const calls = this.waiting.filter(({ signal }): boolean => !signal.aborted);
    this.waiting = [];

    const reads = calls.filter(({ request }): boolean => isReadMethod(request.method));
    const writes = calls.filter(({ request }): boolean => !isReadMethod(request.method));
    for (const group of [...chunk(reads, MAX_BATCH_CALLS), ...chunk(writes, MAX_BATCH_CALLS)]) void this.dispatch(group);
  }

  /** Sends one group and settles each of its calls. It never rejects, because the calls carry the failure. */
  private async dispatch(calls: readonly WaitingCall[]): Promise<void> {
    try {
      const answers = await this.exchange(calls);
      // A missing answer means the server broke the contract. The endpoint's own parser then reports it.
      for (const [index, call] of calls.entries()) call.resolve(answers.at(index) ?? { status: 200, body: undefined });
    } catch (error) {
      const failure = toRequestError(error);
      for (const call of calls) call.reject(failure);
    }
  }

  /** Sends one group: a single call directly, more as a batch that stops once nobody waits for it any more. */
  private async exchange(calls: readonly WaitingCall[]): Promise<readonly Answer[]> {
    const [only, ...others] = calls;
    if (others.length === 0) return [await this.transport.send(only)];

    const controller = new AbortController();
    for (const { signal } of calls) {
      signal.addEventListener("abort", (): void => {
        if (calls.every((call): boolean => call.signal.aborted)) controller.abort();
      });
    }

    return this.transport.sendBatch(calls.map(toBatchCall), controller.signal);
  }
}
