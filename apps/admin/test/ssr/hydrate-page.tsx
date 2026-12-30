import { runInThisContext } from "node:vm";

import { loadServer } from "@repo/seo/testing";
import { expect, vi } from "vite-plus/test";
import { builtinEnvironments } from "vite-plus/test/runtime";

import { todo } from "../../../../packages/query/test/fixtures";
import { browserFetch, DemoApi, StubApi } from "../../../../packages/query/test/stub-api";
import { sessionCookie } from "../auth/sessions";
import { FakeAdminApi } from "../todos/fake-admin-api";

const TODOS = [todo(2, { title: "Buy milk" }), todo(1, { title: "Call Ann" })];
const WATER = todo(3, { title: "Water plants" });

/**
 * Renders a page on the built server, takes it over in a browser, and checks that the two agree and that nothing is
 * fetched twice. A file can do this once, because the router keeps the page it has taken over.
 */
export async function expectHydration(address: string, shown: string): Promise<void> {
  // The page is rendered before there is a browser, because the server must not see one.
  const stub = await StubApi.start(TODOS);
  const admin = FakeAdminApi.addTo(stub.api);
  admin.trash = [{ ...WATER, deletedAt: Date.now() }];
  admin.record("deleted", WATER);
  vi.stubEnv("API_URL", stub.url);
  const server = await loadServer(new URL("../../dist/server/server.js", import.meta.url));
  const url = `http://localhost${address}`;
  // Signed in as an admin, since every todos page asks for one.
  const cookie = await sessionCookie("admin");
  const html = await (await server.fetch(new Request(url, { headers: { cookie } }))).text();
  await stub.stop();
  const browser = await builtinEnvironments.jsdom.setup(globalThis, { jsdom: { url } });
  document.cookie = `${cookie}; Path=/`;

  try {
    const api = new DemoApi(TODOS);
    vi.stubGlobal("fetch", browserFetch(api));
    vi.stubGlobal("scrollTo", () => undefined);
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
    expect(screen.getByText(shown)).toBeDefined();
    expect(screen.getByText("API: ok, running for 2 minutes")).toBeDefined();
    expect(api.log).toEqual(["GET /todos/changes"]);
    expect(recovered).not.toHaveBeenCalled();
    expect(failures.mock.calls.map(String).filter((call) => /hydrat|didn't match/i.test(call))).toEqual([]);

    await act(async () => root.unmount());
  } finally {
    await browser.teardown(globalThis);
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  }
}
