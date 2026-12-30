// @vitest-environment jsdom
import type { TodoChange } from "@repo/contracts";
import { act, cleanup, renderHook, type RenderHookResult } from "@testing-library/react";
import { type ReactNode, StrictMode } from "react";
import { Subject } from "rxjs";
import { afterEach, describe, expect, it } from "vite-plus/test";

import { createApiClient } from "../src/api-client.js";
import { ApiProvider, useApi, useApiClient } from "../src/api-provider.js";
import type { StreamSignal } from "../src/event-stream.js";
import { cancelled, type RequestError } from "../src/request-error.js";
import { type SubscriptionStatus, useSubscription } from "../src/use-subscription.js";
import { clientConfig, FakeApi, failure } from "./fake-api.js";
import { todo } from "./fixtures.js";

const created: TodoChange = { type: "todo.created.v1", todo: todo(1) };

afterEach(cleanup);

describe("ApiProvider", () => {
  const client = createApiClient(clientConfig(new FakeApi(() => failure("NOT_FOUND"))));

  it("gives components the client and its calls", () => {
    const wrapper = ({ children }: { children: ReactNode }): ReactNode => <ApiProvider client={client}>{children}</ApiProvider>;

    expect(renderHook(() => useApiClient(), { wrapper }).result.current).toBe(client);
    expect(renderHook(() => useApi(), { wrapper }).result.current).toBe(client.api);
  });

  it("says what is missing", () => {
    expect(() => renderHook(() => useApi())).toThrow("need an <ApiProvider>");
  });
});

describe("useSubscription", () => {
  interface Props {
    readonly id?: string;
    readonly enabled?: boolean;
    readonly onData?: (event: TodoChange) => void;
    readonly onError?: (error: RequestError) => void;
  }

  interface Setup extends RenderHookResult<{ status: SubscriptionStatus }, Props> {
    readonly signals: Subject<StreamSignal<TodoChange>>;
  }

  /** Renders the hook on a stream that the test drives. */
  function setUp(initial: Props = {}, strict = false): Setup {
    const signals = new Subject<StreamSignal<TodoChange>>();
    const hook = renderHook(
      ({ id = "a", ...options }: Props) => useSubscription({ ...options, subscriptionKey: ["todos", id], signals }),
      { initialProps: initial, ...(strict ? { wrapper: StrictMode } : {}) },
    );
    return { signals, ...hook };
  }

  it("follows the state of the stream", () => {
    const { signals, result } = setUp();
    expect(result.current.status).toBe("connecting");

    for (const type of ["open", "paused", "connecting", "open"] satisfies StreamSignal<TodoChange>["type"][]) {
      act(() => signals.next({ type }));
      expect(result.current.status).toBe(type);
    }
    act(() => signals.next({ type: "missed" }));
    act(() => signals.next({ type: "event", event: created }));
    expect(result.current.status).toBe("open");
  });

  it("calls the handler of the latest render without connecting again", () => {
    const received: string[] = [];
    const { signals, rerender } = setUp({ onData: () => received.push("first") });
    const { observers } = signals;

    rerender({ onData: () => received.push("second") });
    act(() => signals.next({ type: "event", event: created }));

    expect(received).toEqual(["second"]);
    expect(signals.observers).toEqual(observers);
  });

  it("connects again when the input changes, and forgets the old state", () => {
    const { signals, result, rerender } = setUp();
    act(() => signals.next({ type: "open" }));

    rerender({ id: "b" });

    expect(result.current.status).toBe("connecting");
    expect(signals.observers).toHaveLength(1);
  });

  it("listens only while it is enabled and mounted", () => {
    const { signals, result, rerender, unmount } = setUp({ enabled: false }, true);
    expect(result.current.status).toBe("disabled");
    expect(signals.observed).toBe(false);

    rerender({ enabled: true });
    expect(signals.observers).toHaveLength(1);

    unmount();
    expect(signals.observed).toBe(false);
  });

  it("reports a stream that the server refuses", () => {
    const errors: RequestError[] = [];
    const { signals, result } = setUp({ onError: (error) => errors.push(error) });
    const refused = cancelled();

    act(() => signals.error(refused));

    expect(result.current.status).toBe("failed");
    expect(errors).toEqual([refused]);
  });

  it("needs no handlers", () => {
    const { signals, result } = setUp();
    act(() => signals.next({ type: "event", event: created }));
    act(() => signals.error(cancelled()));
    expect(result.current.status).toBe("failed");
  });
});
