import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { createServer, type IncomingMessage, type Server, type ServerResponse } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { afterEach, describe, expect, it, vi } from "vite-plus/test";
import { z } from "zod";

import {
  API_ENTRY,
  machineDetails,
  macCpu,
  main,
  nodeMillionPorts,
  queryMillionPage,
  startProcess,
  waitForHealth,
} from "../grid-million-node.ts";
import type { MillionPage, MillionPorts, RunningApi, WireQuery } from "../grid-million.ts";

const QUERY: WireQuery = {
  sorting: [],
  filter: null,
  search: "",
  pagination: { kind: "cursor", cursor: null, pageSize: 2 },
  grouping: [],
};

/**
 * A stand-in for the built API, written to `apps/api/dist/main.js` under a temporary root: it serves /health and the
 * generated-records endpoint over 3,000 records, and only when started as the scenario starts the real API.
 */
const FAKE_API = `
import { createServer } from "node:http";
const total = 3000;
const ready = process.env.GRID_FIXTURES_ENABLED === "true" && process.env.NODE_ENV === "development";
createServer((request, response) => {
  if (request.url === "/health") return response.end("{}");
  let body = "";
  request.on("data", (chunk) => (body += chunk));
  request.on("end", () => {
    if (!ready || request.method !== "QUERY") { response.statusCode = 404; return response.end("{}"); }
    const { pagination } = JSON.parse(body);
    const start = pagination.kind === "offset" ? pagination.pageIndex * pagination.pageSize : Number(pagination.cursor ?? "0");
    const rows = Array.from({ length: Math.max(0, Math.min(pagination.pageSize, total - start)) }, (_, i) => ({ id: String(start + i) }));
    const end = start + pagination.pageSize;
    response.setHeader("content-type", "application/json");
    response.end(JSON.stringify({ success: true, data: { rows, total, nextCursor: end < total ? String(end) : null }, meta: {} }));
  });
}).listen(Number(process.env.PORT), "127.0.0.1");
`;

const servers: Server[] = [];
const roots: string[] = [];

/** An HTTP server on a free port of 127.0.0.1, answering with `handle`; closed after the test. */
async function serve(handle: (request: IncomingMessage, response: ServerResponse) => void): Promise<string> {
  const server = createServer(handle);
  servers.push(server);
  await new Promise<void>((resolve: () => void): void => {
    server.listen(0, "127.0.0.1", resolve);
  });
  const { port } = z.object({ port: z.number() }).parse(server.address());
  return `http://127.0.0.1:${String(port)}`;
}

/** A port nothing listens on, from the system's free ones. */
async function freePort(): Promise<number> {
  const origin = await serve((_request: IncomingMessage, response: ServerResponse): void => void response.end());
  const server = servers.pop();
  await new Promise<void>((resolve: () => void): void => {
    server?.close((): void => resolve());
  });
  return Number(new URL(origin).port);
}

/** A temporary repository root, with the fake API as its built API when `withApi`. */
function tempRoot(withApi: boolean): string {
  const root = mkdtempSync(join(tmpdir(), "grid-million-"));
  roots.push(root);
  if (withApi) {
    mkdirSync(join(root, "apps/api/dist"), { recursive: true });
    writeFileSync(join(root, API_ENTRY), FAKE_API);
  }
  return root;
}

/** Whether a process with this pid is running. */
function running(pid: number): boolean {
  try {
    process.kill(pid, 0);
    return true;
  } catch {
    return false;
  }
}

afterEach(async () => {
  await Promise.all(
    servers.splice(0).map(
      (server: Server): Promise<void> =>
        new Promise<void>((resolve: () => void): void => {
          server.close((): void => resolve());
        }),
    ),
  );
  roots.splice(0).forEach((root: string): void => rmSync(root, { recursive: true, force: true }));
});

describe("startProcess", () => {
  it("starts a process and stops it by its pid with SIGTERM", async () => {
    const api = startProcess(process.execPath, ["-e", "setInterval(() => {}, 1000)"], process.env);
    expect(running(api.pid)).toBe(true);
    await api.stop();
    expect(running(api.pid)).toBe(false);
  });

  it("sends SIGKILL to a process that ignores SIGTERM past its grace period", async () => {
    const stubborn = "process.on('SIGTERM', () => {}); setInterval(() => {}, 1000); process.stdout.write('')";
    const api = startProcess(process.execPath, ["-e", stubborn], process.env, 200);
    // Give it time to install its handler, so SIGTERM really is ignored.
    await new Promise((resolve) => setTimeout(resolve, 300));
    await api.stop();
    expect(running(api.pid)).toBe(false);
  });

  it("does nothing to a process that has already exited", async () => {
    const api = startProcess(process.execPath, ["-e", ""], process.env);
    await vi.waitFor(() => expect(running(api.pid)).toBe(false));
    await expect(api.stop()).resolves.toBeUndefined();
  });

  it("throws when the command cannot start", () => {
    expect(() => startProcess(join(tmpdir(), "no-such-command-46"), [], process.env)).toThrow("did not start");
  });
});

describe("waitForHealth", () => {
  it("waits until /health answers 200", async () => {
    let calls = 0;
    const origin = await serve((_request: IncomingMessage, response: ServerResponse): void => {
      calls += 1;
      response.statusCode = calls < 3 ? 503 : 200;
      response.end();
    });
    await waitForHealth(origin, 5000, 10);
    expect(calls).toBe(3);
  });

  it("gives up after its timeout when nothing answers", async () => {
    const origin = `http://127.0.0.1:${String(await freePort())}`;
    await expect(waitForHealth(origin, 100, 10)).rejects.toThrow(`${origin} did not answer its health check within 100 ms.`);
  });
});

describe("queryMillionPage", () => {
  it("sends the query as a QUERY request and reads the page from its envelope", async () => {
    let seen = { method: "", body: "" };
    const origin = await serve((request: IncomingMessage, response: ServerResponse): void => {
      let body = "";
      request.on("data", (chunk: Buffer): void => void (body += chunk.toString()));
      request.on("end", (): void => {
        seen = { method: request.method ?? "", body };
        response.end(
          JSON.stringify({ success: true, data: { rows: [{ id: "a", name: "x" }], total: null, nextCursor: "n" }, meta: {} }),
        );
      });
    });
    expect(await queryMillionPage(origin, QUERY)).toEqual({ rows: 1, total: null, nextCursor: "n" });
    expect(seen.method).toBe("QUERY");
    expect(JSON.parse(seen.body)).toEqual(QUERY);
  });

  it("throws with the status and body of a refusal", async () => {
    const origin = await serve((_request: IncomingMessage, response: ServerResponse): void => {
      response.statusCode = 400;
      response.end("bad query");
    });
    await expect(queryMillionPage(origin, QUERY)).rejects.toThrow("/grid-fixtures/records answered 400: bad query");
  });
});

describe("machineDetails and macCpu", () => {
  it("names the processor, the memory, Node and the platform", () => {
    const lines = machineDetails(() => "Test CPU");
    expect(lines.at(0)).toBe("CPU: Test CPU");
    expect(lines.at(1)).toMatch(/^Memory: \d+ GiB$/);
    expect(lines.at(2)).toBe(`Node: ${process.version}`);
    expect(lines.at(3)).toBe(`Platform: ${process.platform} ${process.arch}`);
  });

  it("reads the processor from sysctl, trimmed, and falls back to Node's name for it", () => {
    expect(macCpu(() => "  Apple M9  \n")).toBe("Apple M9");
    expect(
      macCpu(() => {
        throw new Error("no sysctl");
      }),
    ).not.toBe("");
    expect(macCpu().length).toBeGreaterThan(0);
  });
});

describe("main", () => {
  it("runs every scenario against the built API on the given port, prints the machine and the table, and stops it", async () => {
    const root = tempRoot(true);
    const lines: string[] = [];
    const port = await freePort();

    expect(await main(["--port", String(port)], root, (line: string): void => void lines.push(line))).toBe(0);

    expect(lines.some((line: string): boolean => line.startsWith("CPU: "))).toBe(true);
    expect(
      lines.some((line: string): boolean =>
        line.startsWith("| every record, newest first, cursor pages of 1,000 | 3 | 3,000 | "),
      ),
    ).toBe(true);
    const pid = Number(/pid (?<pid>\d+)/.exec(lines.at(0) ?? "")?.groups?.["pid"]);
    expect(running(pid)).toBe(false);
  }, 30_000);

  it("refuses when the API is not built", async () => {
    const lines: string[] = [];
    expect(await main([], tempRoot(false), (line: string): void => void lines.push(line))).toBe(1);
    expect(lines).toEqual([
      "grid-million: apps/api/dist/main.js is missing. Build the API first: pnpm --filter @repo/api build.",
    ]);
  });

  it("refuses a port below 3100 or the dev API's", async () => {
    const lines: string[] = [];
    expect(await main(["--port", "4000"], tempRoot(true), (line: string): void => void lines.push(line))).toBe(1);
    expect(lines.at(0)).toMatch(/^grid-million: --port must be a port from 3100 to 65535 other than 4000/);
  });

  it("reports a failed request and exits with 1, the API stopped", async () => {
    const lines: string[] = [];
    let stopped = false;
    const ports: MillionPorts = {
      startApi: () => Promise.resolve({ pid: 7, stop: (): Promise<void> => Promise.resolve(void (stopped = true)) }),
      waitUntilReady: (): Promise<void> => Promise.resolve(),
      queryPage: (): Promise<MillionPage> => Promise.reject(new Error("refused")),
      now: (): number => 0,
      log: (line: string): void => void lines.push(line),
    };
    expect(await main([], tempRoot(true), (line: string): void => void lines.push(line), ports)).toBe(1);
    expect(lines.at(-1)).toBe("grid-million: refused");
    expect(stopped).toBe(true);
  });

  it("reports a thrown value that is not an Error", async () => {
    const lines: string[] = [];
    const ports = nodeMillionPorts(tempRoot(true), (line: string): void => void lines.push(line));
    const failing: MillionPorts = { ...ports, startApi: (): Promise<RunningApi> => Promise.reject("no port") };
    expect(await main([], tempRoot(true), (line: string): void => void lines.push(line), failing)).toBe(1);
    expect(lines).toEqual(["grid-million: no port"]);
  });
});

describe("grid-million-bin", () => {
  it("passes the process arguments to main and sets the exit code", async () => {
    const spy = vi.fn(() => Promise.resolve(5));
    vi.doMock("../grid-million-node.ts", () => ({ main: spy }));
    await import("../grid-million-bin.ts");

    expect(spy).toHaveBeenCalledWith(process.argv.slice(2), process.cwd(), console.log);
    expect(process.exitCode).toBe(5);
    process.exitCode = 0;
    vi.doUnmock("../grid-million-node.ts");
  });
});
