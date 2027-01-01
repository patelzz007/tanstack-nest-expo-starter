import { createArrayGridQueryPort, emptyGridQuery } from "@repo/ui-kit-logic";
import { afterEach, describe, expect, it, vi } from "vite-plus/test";

import { SAMPLE_QUERY_REPLACED, withSampleLatency } from "../sample-latency";

const ROWS = [{ id: "a" }, { id: "b" }, { id: "c" }];

afterEach(() => {
  vi.useRealTimers();
});

describe("withSampleLatency", () => {
  it("answers the port's page only once the latency has passed, with the port's capabilities", async () => {
    vi.useFakeTimers();
    const port = createArrayGridQueryPort(ROWS);
    const slow = withSampleLatency(port, 600);
    expect(slow.capabilities).toBe(port.capabilities);
    let answered = false;
    const pending = slow.load(emptyGridQuery(2), {}).then((result) => {
      answered = true;
      return result;
    });
    await vi.advanceTimersByTimeAsync(599);
    expect(answered).toBe(false);
    await vi.advanceTimersByTimeAsync(1);
    const result = await pending;
    expect(result.ok && result.value.rows).toEqual([{ id: "a" }, { id: "b" }]);
  });

  it("answers aborted for a query cancelled while it waits, without asking the port", async () => {
    const port = createArrayGridQueryPort(ROWS);
    const load = vi.spyOn(port, "load");
    const controller = new AbortController();
    const pending = withSampleLatency(port, 10_000).load(emptyGridQuery(2), { signal: controller.signal });
    controller.abort();
    expect(await pending).toEqual({ ok: false, error: SAMPLE_QUERY_REPLACED });
    expect(load).not.toHaveBeenCalled();
  });
});
