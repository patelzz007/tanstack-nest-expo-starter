import { afterEach, describe, expect, it, vi } from "vite-plus/test";

import { getHealth } from "../src/server/health";

// The Start compiler turns a server function into an RPC; a test calls the handler it wraps.
vi.mock("@tanstack/react-start", () => ({
  createServerFn: () => ({ handler: <T>(run: T): T => run }),
}));

const healthy = { status: "ok", uptime: 1, timestamp: "2026-01-02T03:04:05.000Z" };
const request = vi.fn<(url: string) => Promise<Response>>();
vi.stubGlobal("fetch", request);

afterEach(() => {
  vi.unstubAllEnvs();
  request.mockReset();
});

describe("getHealth", () => {
  it("asks the local API by default and returns its answer", async () => {
    vi.stubEnv("API_URL", undefined);
    request.mockResolvedValue(Response.json(healthy));

    await expect(getHealth()).resolves.toEqual(healthy);
    expect(request).toHaveBeenCalledWith("http://localhost:4000/health");
  });

  it("asks the configured API", async () => {
    vi.stubEnv("API_URL", "https://api.test");
    request.mockResolvedValue(Response.json(healthy));

    await getHealth();

    expect(request).toHaveBeenCalledWith("https://api.test/health");
  });

  it.each([
    ["answers with an error status", () => Response.json(healthy, { status: 503 })],
    ["answers outside the contract", () => Response.json({ status: "down" })],
    ["answers with something other than JSON", () => new Response("<html>")],
  ])("is null when the API %s", async (_reason, respond) => {
    request.mockResolvedValue(respond());

    await expect(getHealth()).resolves.toBeNull();
  });

  it("is null when the API cannot be reached", async () => {
    request.mockRejectedValue(new TypeError("fetch failed"));

    await expect(getHealth()).resolves.toBeNull();
  });
});
