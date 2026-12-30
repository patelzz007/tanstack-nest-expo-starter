import type { MessageEvent } from "@nestjs/common";
import { ExecutionContextHost } from "@nestjs/core/helpers/execution-context-host.js";
import { contract, STREAM_PING_INTERVAL_MS, type TodoChange } from "@repo/contracts";
import { type Observable, Subject } from "rxjs";

import { StreamInterceptor } from "./stream.interceptor.js";

const change: TodoChange = { type: "todo.removed.v1", id: "0b0f3f4e-6c1d-4d3a-9a53-2f7f5f1f7a10" };
const PING: MessageEvent = { type: "ping", data: "" };

describe("StreamInterceptor", () => {
  let source: Subject<TodoChange>;
  let interceptor: StreamInterceptor<typeof contract.todos.changes>;

  beforeEach(() => {
    vi.useFakeTimers();
    source = new Subject();
    interceptor = new StreamInterceptor(contract.todos.changes, 1);
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  /** Opens the stream for one client. */
  const open = (): Observable<MessageEvent> => interceptor.intercept(new ExecutionContextHost([]), { handle: () => source });

  it("passes events on and pings in between", () => {
    const received: MessageEvent[] = [];
    const client = open().subscribe((event) => received.push(event));

    vi.advanceTimersByTime(STREAM_PING_INTERVAL_MS);
    source.next(change);
    vi.advanceTimersByTime(STREAM_PING_INTERVAL_MS);

    expect(received).toEqual([PING, { data: JSON.stringify(change) }, PING]);
    client.unsubscribe();
  });

  it("leaves no timer and no subscription behind when the client goes away", () => {
    const client = open().subscribe();
    expect(source.observed).toBe(true);

    client.unsubscribe();

    expect(source.observed).toBe(false);
    expect(vi.getTimerCount()).toBe(0);
  });

  it("ends when the handler's events end", () => {
    const completed = vi.fn<() => void>();
    open().subscribe({ complete: completed });

    source.complete();

    expect(completed).toHaveBeenCalledOnce();
    expect(vi.getTimerCount()).toBe(0);
  });

  it("refuses more clients than it may have, until one leaves", () => {
    const refused = vi.fn<(error: Error) => void>();
    const first = open().subscribe();
    open().subscribe({ error: refused });
    first.unsubscribe();
    const next = open().subscribe();

    expect(refused).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ code: "SERVICE_UNAVAILABLE" }));
    expect(next.closed).toBe(false);
    next.unsubscribe();
  });
});
