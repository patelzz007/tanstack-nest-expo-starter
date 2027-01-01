import { runInThisContext } from "node:vm";

import { loadServer } from "@repo/seo/testing";
import { afterAll, describe, expect, it, vi } from "vite-plus/test";
import { builtinEnvironments } from "vite-plus/test/runtime";

import { todo } from "../../../../packages/query/test/fixtures";
import { browserFetch, StubApi } from "../../../../packages/query/test/stub-api";
import { localSessionCookie } from "../auth/local-session";
import { FakeTodoGridApi, serveTodoGrid } from "../todos/fake-todo-grid-api";

const TODOS = [todo(2, { title: "Buy milk" }), todo(1, { title: "Call Ann" })];
/** The todos need signing in: the server reads this cookie, and the browser below has it too. */
const SIGNED_IN = await localSessionCookie();

// The page is rendered before there is a browser, because the server must not see one.
const stub = await StubApi.start(TODOS);
serveTodoGrid(stub.api);
vi.stubEnv("API_URL", stub.url);
const server = await loadServer(new URL("../../dist/server/server.js", import.meta.url));
const html = await (await server.fetch(new Request("http://localhost/todos", { headers: { cookie: SIGNED_IN } }))).text();
await stub.stop();

const browser = await builtinEnvironments.jsdom.setup(globalThis, { jsdom: { url: "http://localhost/todos" } });
document.cookie = `${SIGNED_IN}; Path=/`;

afterAll(async () => {
  await browser.teardown(globalThis);
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe("the todos page in the browser", () => {
  it("takes the server's data over and fetches none of it again", async () => {
    const api = new FakeTodoGridApi(TODOS);
    vi.stubGlobal("fetch", browserFetch(api));
    vi.stubGlobal("scrollTo", () => undefined);
    // jsdom has none, and the table measures its header with one.
    vi.stubGlobal(
      "ResizeObserver",
      class {
        public observe(): void {}
        public unobserve(): void {}
        public disconnect(): void {}
      },
    );
    vi.stubEnv("SSR", false);
    vi.stubEnv("DEV", false);
    const failures = vi.spyOn(console, "error").mockImplementation(() => undefined);
    const recovered = vi.fn();

    const page = new DOMParser().parseFromString(html, "text/html");
    document.replaceChild(document.adoptNode(page.documentElement), document.documentElement);
    // A parsed document does not run its scripts, and these carry the data. They remove themselves when they are done.
    const currentScript = vi.spyOn(document, "currentScript", "get");
    for (const script of document.querySelectorAll<HTMLScriptElement>("script:not([type])")) {
      currentScript.mockReturnValue(script);
      runInThisContext(String(script.textContent));
    }

    // Imported this late because React looks for a browser when it loads.
    const [{ act, screen }, { hydrateRoot }, { RouterClient }, { getRouter }] = await Promise.all([
      import("@testing-library/react"),
      import("react-dom/client"),
      import("@tanstack/react-router/ssr/client"),
      import("../../src/router"),
    ]);
    const root = await act(async () =>
      hydrateRoot(document, <RouterClient router={getRouter()} />, { onRecoverableError: recovered }),
    );

    // The live stream only starts once the page works, so everything before it has had its chance to fetch.
    expect(await screen.findByText("Live")).toBeDefined();
    // The grid renders its rows in the browser, from the data the server sent.
    expect(await screen.findAllByRole("button", { name: "Buy milk, show details" })).not.toEqual([]);
    expect(screen.getByText("API: ok, running for 2 minutes")).toBeDefined();
    expect(api.log).toEqual(["GET /todos/changes"]);
    expect(recovered).not.toHaveBeenCalled();
    expect(failures.mock.calls.map(String).filter((call) => /hydrat|didn't match/i.test(call))).toEqual([]);

    await act(async () => root.unmount());
  });
});
