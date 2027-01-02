// The real ports of the million-record scenario (#51): the API as a child process stopped by its pid, its health
// check, the endpoint over HTTP, and the machine the numbers were measured on. `pnpm bench:million` runs `main`.

import { type ChildProcess, execFileSync, spawn } from "node:child_process";
import { existsSync } from "node:fs";
import { cpus, totalmem } from "node:os";
import { join } from "node:path";
import { performance } from "node:perf_hooks";
import { setTimeout as sleep } from "node:timers/promises";

import { z } from "zod";

import {
  formatMillionReport,
  GRID_MILLION_DEFAULT_PORT,
  GRID_MILLION_PATH,
  MillionPageSchema,
  MillionPortSchema,
  runGridMillion,
  type MillionPage,
  type MillionPorts,
  type RunningApi,
  type WireQuery,
} from "./grid-million.ts";

/** The built API's entry, from the repository's root. `pnpm bench:million` builds it first. */
export const API_ENTRY = "apps/api/dist/main.js";

/** How long a process has to exit after SIGTERM before it gets SIGKILL. */
const STOP_GRACE_MS = 5000;

/** Sends `signal` to `pid`; a process that has already gone is not an error. */
function signal(pid: number, name: NodeJS.Signals): void {
  try {
    process.kill(pid, name);
  } catch {
    // It exited between the check and the signal.
  }
}

/**
 * Starts `command` with `args` and `env`, and stops it by its pid: SIGTERM, then SIGKILL when it has not exited after
 * `graceMs`.
 */
export function startProcess(
  command: string,
  args: readonly string[],
  env: NodeJS.ProcessEnv,
  graceMs = STOP_GRACE_MS,
): RunningApi {
  const child: ChildProcess = spawn(command, args, { env, stdio: "ignore" });
  // A command that cannot start reports it as an event; without a listener that would end this process.
  child.once("error", (): void => {});
  const { pid } = child;
  if (pid === undefined) throw new Error(`${command} did not start.`);
  const exited = new Promise<void>((resolve: () => void): void => {
    child.once("exit", (): void => resolve());
  });
  return {
    pid,
    stop: async (): Promise<void> => {
      if (child.exitCode !== null || child.signalCode !== null) return;
      signal(pid, "SIGTERM");
      const stopped = await Promise.race([exited.then((): boolean => true), sleep(graceMs).then((): boolean => false)]);
      if (!stopped) {
        signal(pid, "SIGKILL");
        await exited;
      }
    },
  };
}

/** Resolves once `origin/health` answers 200; rejects after `timeoutMs`. */
export async function waitForHealth(origin: string, timeoutMs = 30_000, intervalMs = 100): Promise<void> {
  const deadline = performance.now() + timeoutMs;
  while (performance.now() < deadline) {
    try {
      const response = await fetch(`${origin}/health`);
      if (response.ok) return;
    } catch {
      // Not listening yet.
    }
    await sleep(intervalMs);
  }
  throw new Error(`${origin} did not answer its health check within ${String(timeoutMs)} ms.`);
}

/** Asks the generated-records endpoint at `origin` for one page, with the QUERY method the contract uses. */
export async function queryMillionPage(origin: string, query: WireQuery): Promise<MillionPage> {
  const response = await fetch(`${origin}${GRID_MILLION_PATH}`, {
    method: "QUERY",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(query),
  });
  if (!response.ok) throw new Error(`${GRID_MILLION_PATH} answered ${String(response.status)}: ${await response.text()}`);
  const { data } = MillionPageSchema.parse(await response.json());
  return { rows: data.rows.length, total: data.total, nextCursor: data.nextCursor };
}

/** The machine's processor, memory and Node version, for the report. */
export function machineDetails(readCpu: () => string = macCpu): string[] {
  return [
    `CPU: ${readCpu()}`,
    `Memory: ${String(Math.round(totalmem() / 1024 ** 3))} GiB`,
    `Node: ${process.version}`,
    `Platform: ${process.platform} ${process.arch}`,
  ];
}

/** `sysctl -n machdep.cpu.brand_string`, which names the processor on a Mac. */
function sysctlCpu(): string {
  return execFileSync("sysctl", ["-n", "machdep.cpu.brand_string"], { encoding: "utf8" });
}

/** The processor's name: from `read` (sysctl on a Mac), or Node's own name where that fails. */
export function macCpu(read: () => string = sysctlCpu): string {
  try {
    return read().trim();
  } catch {
    return cpus()
      .slice(0, 1)
      .map((cpu): string => cpu.model)
      .join("");
  }
}

/** The real ports: the built API started from `root`, Node's fetch and clock, and `log`. */
export function nodeMillionPorts(root: string, log: (line: string) => void): MillionPorts {
  return {
    startApi: (port: number): Promise<RunningApi> =>
      Promise.resolve(
        startProcess(process.execPath, [join(root, API_ENTRY)], {
          ...process.env,
          NODE_ENV: "development",
          PORT: String(port),
          GRID_FIXTURES_ENABLED: "true",
        }),
      ),
    waitUntilReady: (origin: string): Promise<void> => waitForHealth(origin),
    queryPage: queryMillionPage,
    now: (): number => performance.now(),
    log,
  };
}

const ArgsSchema = z.object({ port: MillionPortSchema.default(GRID_MILLION_DEFAULT_PORT) });

/** `--port 4610` as `{ port: "4610" }`; anything else is ignored. */
function readArgs(args: readonly string[]): { readonly port?: string } {
  const index = args.indexOf("--port");
  const port = index === -1 ? undefined : args.at(index + 1);
  return port === undefined ? {} : { port };
}

/**
 * `pnpm bench:million [--port 4610]`: runs the scenario against the built API and prints the machine and a Markdown
 * table of the latencies. Returns the exit code: 1 when the API is not built or a request fails.
 */
export async function main(
  args: readonly string[],
  root: string,
  log: (line: string) => void,
  ports: MillionPorts = nodeMillionPorts(root, log),
): Promise<number> {
  const parsed = ArgsSchema.safeParse(readArgs(args));
  if (!parsed.success) {
    log(`grid-million: --port must be a port from 3100 to 65535 other than 4000 (${z.prettifyError(parsed.error)}).`);
    return 1;
  }
  const { port } = parsed.data;
  if (!existsSync(join(root, API_ENTRY))) {
    log(`grid-million: ${API_ENTRY} is missing. Build the API first: pnpm --filter @repo/api build.`);
    return 1;
  }
  try {
    const results = await runGridMillion(port, ports);
    [...machineDetails(), "", ...formatMillionReport(results)].forEach((line: string): void => log(line));
    return 0;
  } catch (error) {
    log(`grid-million: ${error instanceof Error ? error.message : String(error)}`);
    return 1;
  }
}
