import { TEST_EMAILS } from "@repo/auth/testing";
import type { Session } from "@repo/contracts";
import { afterEach, describe, expect, it, vi } from "vite-plus/test";

import { signInBrowser, signOutBrowser } from "../../../test/auth/session";
import { getRouter } from "../../router";

afterEach(() => {
  signOutBrowser();
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe("the router", () => {
  it("reads who is signed in before every page", async () => {
    vi.stubEnv("SSR", false);
    vi.stubGlobal("scrollTo", () => {});
    window.history.replaceState(null, "", "/nowhere");
    const router = getRouter();

    // The root route comes first.
    const rootSession = (): Session | null | undefined => router.state.matches.at(0)?.context.session;
    await router.load();
    expect(rootSession()).toBeNull();

    await signInBrowser();
    await router.invalidate();
    expect(rootSession()).toMatchObject({ user: { email: TEST_EMAILS.signsIn } });
  });
});
