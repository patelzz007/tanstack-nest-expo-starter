// The benchmarks' one helper in this package (answer 46): a test that runs a workload through Vitest 5's `bench`
// fixture. `pnpm bench` runs every `*.bench.ts(x)` in a `__tests__/` folder; the results are in
// docs/data-grid/PERFORMANCE.md.

import { test, type TestContext } from "vite-plus/test";

/** How long one benchmark samples for, in milliseconds, and how few runs it takes at least. */
const OPTIONS = { time: 1500, iterations: 5, warmupIterations: 1 };

/** Work done around each run of a workload, outside the measured time. */
export interface BenchHooks {
  readonly beforeEach?: () => void;
  readonly afterEach?: () => void;
}

/**
 * Registers one benchmark: a test that runs `workload` through the `bench` fixture, with `hooks` around each run and
 * outside its time. The reporter prints its latency (mean, p75, p99) and throughput after the test.
 */
export function benchmark(name: string, workload: () => void | Promise<void>, hooks: BenchHooks = {}): void {
  test(name, { timeout: 300_000 }, async ({ bench }: TestContext): Promise<void> => {
    await bench(name, hooks, workload).run(OPTIONS);
  });
}
