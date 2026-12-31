import type { JsonValue } from "@repo/contracts";

import type { Clock } from "../clock.js";
import { IDEMPOTENCY_TTL_MS, IdempotencyStore, MAX_IDEMPOTENCY_ENTRIES } from "./idempotency.store.js";

/** Work that does not finish. */
const hang = (): Promise<JsonValue> => new Promise(() => {});

describe("IdempotencyStore", () => {
  let now: number;
  let runs: number;
  let store: IdempotencyStore;

  beforeEach(() => {
    now = 0;
    runs = 0;
    const clock: Clock = { now: () => now };
    store = new IdempotencyStore(clock);
  });

  /** Counts how often the work was really done. */
  const work = (): Promise<JsonValue> => {
    runs += 1;
    return Promise.resolve(runs);
  };
  /** Adds this many requests. */
  const fill = async (count: number, job: () => Promise<JsonValue>): Promise<void> => {
    for (let index = 0; index < count; index += 1) void store.run(`key-${index}`, "a", job);
    await Promise.resolve();
  };

  it("forgets a response after a day", async () => {
    await store.run("key", "a", work);
    now = IDEMPOTENCY_TTL_MS - 1;
    expect(await store.run("key", "a", work)).toBe(1);

    now = IDEMPOTENCY_TTL_MS;
    expect(await store.run("key", "b", work)).toBe(2);
  });

  it("keeps an old request that is still being handled", () => {
    const first = store.run("key", "a", hang);
    now = IDEMPOTENCY_TTL_MS;

    expect(store.run("key", "a", work)).toBe(first);
    expect(runs).toBe(0);
  });

  it("forgets the oldest finished response when it is full", async () => {
    const busy = store.run("busy", "a", hang);
    await fill(MAX_IDEMPOTENCY_ENTRIES - 1, work);
    await store.run("one-more", "a", work);
    const before = runs;

    expect(store.run("busy", "a", work)).toBe(busy);
    await store.run("key-1", "a", work);
    expect(runs).toBe(before);

    await store.run("key-0", "a", work);
    expect(runs).toBe(before + 1);
  });

  it("refuses more work when everything it holds is unfinished", async () => {
    await fill(MAX_IDEMPOTENCY_ENTRIES, hang);

    expect(() => store.run("another", "a", work)).toThrow("Too many changes at once");
    expect(runs).toBe(0);
  });
});
