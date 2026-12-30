import { ADMIN_KEY_HEADER } from "@repo/contracts/admin";
import { RequestError } from "@repo/query";
import { toastMessage } from "@repo/ui/components/toast";
import { afterEach, describe, expect, it, vi } from "vite-plus/test";

import { failure } from "../../../packages/query/test/fake-api";
import { DemoApi } from "../../../packages/query/test/stub-api";
import { startApiClient } from "../src/lib/api-client";
import { apiUrl } from "../src/lib/api-url";
import { getRouter } from "../src/router";
import { callsServerFunction, startInstance } from "../src/start";

/** The error of a call that never arrived, with the API's address in its cause. */
const unreachable = new RequestError(
  "undelivered",
  0,
  { code: "SERVICE_UNAVAILABLE", message: "The server could not be reached", fieldErrors: {}, requestId: "" },
  { cause: new Error("connect ECONNREFUSED 10.0.0.5:4000") },
);

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

/** Stands in for the network, and keeps the addresses that were called. */
function stubNetwork(handler: DemoApi["handler"]): string[] {
  const api = new DemoApi([]);
  api.handler = handler;
  const urls: string[] = [];
  vi.stubGlobal("fetch", (...[url, init]: Parameters<DemoApi["fetch"]>) => {
    urls.push(url);
    return api.fetch(url, init);
  });
  return urls;
}

describe("apiUrl", () => {
  it("is the address of a local API unless another is set", () => {
    vi.stubEnv("API_URL", undefined);
    expect(apiUrl()).toBe("http://localhost:4000");

    vi.stubEnv("API_URL", "http://10.0.0.5:4000");
    expect(apiUrl()).toBe("http://10.0.0.5:4000");
  });

  it("refuses what is not a web address", () => {
    vi.stubEnv("API_URL", "localhost:4000");
    expect(() => apiUrl()).toThrow();
  });
});

describe("the API client", () => {
  it.each([
    { where: "the server", ssr: true, url: "http://10.0.0.5:4000/health" },
    { where: "the browser", ssr: false, url: "/api/health" },
  ])("calls $url from $where", async ({ ssr, url }) => {
    vi.stubEnv("SSR", ssr);
    vi.stubEnv("API_URL", "http://10.0.0.5:4000");
    const urls = stubNetwork(() => failure("NOT_FOUND"));
    const { api, queryClient } = startApiClient();

    await queryClient.prefetchQuery(api.health.check.queryOptions({}, { batch: false }));

    expect(urls).toEqual([url]);
  });

  it.each([
    { where: "the server", ssr: true, key: "k".repeat(32), sent: "k".repeat(32) },
    { where: "a server without one", ssr: true, key: undefined, sent: undefined },
    { where: "the browser", ssr: false, key: "k".repeat(32), sent: undefined },
  ])("sends the admin key $sent from $where", async ({ ssr, key, sent }) => {
    vi.stubEnv("SSR", ssr);
    vi.stubEnv("ADMIN_API_KEY", key);
    const api = new DemoApi([]);
    vi.stubGlobal("fetch", api.fetch);
    const { adminApi, queryClient } = startApiClient();

    await queryClient.prefetchQuery(adminApi.overview.queryOptions());

    expect(api.requests.map(({ headers }) => headers[ADMIN_KEY_HEADER])).toEqual([sent]);
  });

  it("tells the visitor about a change that failed", async () => {
    const showError = vi.spyOn(toastMessage, "error");
    stubNetwork(() => failure("CONFLICT", "The list is locked"));
    const { api, queryClient } = startApiClient();
    const change = queryClient.getMutationCache().build(queryClient, api.todos.create.mutationOptions());

    await expect(change.execute({ body: { title: "Buy milk" } })).rejects.toThrow("The list is locked");

    expect(showError).toHaveBeenCalledWith({
      title: "Your change was not saved",
      description: "The list is locked",
    });
  });

  it("lets only our own errors through to the browser", () => {
    const shouldRedact = getRouter().options.context.client.queryClient.getDefaultOptions().dehydrate?.shouldRedactErrors;

    expect(shouldRedact?.(unreachable)).toBe(false);
    expect(shouldRedact?.(new Error("connect ECONNREFUSED 10.0.0.5:4000"))).toBe(true);
  });
});

describe("the start options", () => {
  it("carry an error to the browser without its cause", async () => {
    const { serializationAdapters = [] } = await startInstance.getOptions();
    const adapter = serializationAdapters.at(0);

    expect(adapter?.test(unreachable)).toBe(true);
    expect(adapter?.test(new Error("other"))).toBe(false);

    const sent = JSON.stringify(adapter?.toSerializable(unreachable));
    expect(sent).not.toContain("10.0.0.5");
    expect(adapter?.fromSerializable(JSON.parse(sent))).toMatchObject({
      reason: "undelivered",
      status: 0,
      code: "SERVICE_UNAVAILABLE",
      message: "The server could not be reached",
    });
  });

  it("guard server functions only, because /api guards itself", () => {
    expect(callsServerFunction({ handlerType: "serverFn" })).toBe(true);
    expect(callsServerFunction({ handlerType: "router" })).toBe(false);
  });
});
