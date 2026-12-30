import { DEMO_EMAILS, DEMO_PASSWORD } from "@repo/auth/mock";
import { ServerCookieWriteError } from "@repo/auth/web/cookie-session-store";
import type { Session } from "@repo/contracts";
import { afterEach, describe, expect, it, vi } from "vite-plus/test";

import { readSession } from "../../src/features/auth/application/auth-queries";
import { BROWSER_LATENCY_MS, SESSION_COOKIE, startAuthGateway } from "../../src/features/auth/infrastructure/auth-gateway";
import { getRouter } from "../../src/router";
import { sessionValueFor, signInBrowser, signOutBrowser } from "./session";

const server = vi.hoisted(() => ({ cookies: new Map<string, string>() }));

// What TanStack Start gives a server render: the cookies of the request being rendered.
vi.mock("@tanstack/react-start/server", () => ({
  getCookie: (name: string): string | undefined => server.cookies.get(name),
}));

afterEach(() => {
  signOutBrowser();
  server.cookies.clear();
  vi.unstubAllEnvs();
  vi.useRealTimers();
});

describe("the auth gateway in the browser", () => {
  it("keeps the session in the app's own cookie", async () => {
    vi.stubEnv("SSR", false);
    const gateway = startAuthGateway();

    await expect(readSession(gateway)).resolves.toBeNull();
    vi.useFakeTimers();
    const signingIn = gateway.signIn({ email: DEMO_EMAILS.signsIn, password: DEMO_PASSWORD });
    await vi.advanceTimersByTimeAsync(BROWSER_LATENCY_MS);
    await expect(signingIn).resolves.toMatchObject({ kind: "signedIn" });

    expect(document.cookie).toContain(`${SESSION_COOKIE}=`);
    await expect(readSession(gateway)).resolves.toMatchObject({ user: { email: DEMO_EMAILS.signsIn } });
  });

  it("takes as long as a server would to answer a command", async () => {
    vi.stubEnv("SSR", false);
    vi.useFakeTimers();
    const signingIn = startAuthGateway().signIn({ email: DEMO_EMAILS.signsIn, password: DEMO_PASSWORD });
    const answered = vi.fn();
    void signingIn.then(answered);

    await vi.advanceTimersByTimeAsync(BROWSER_LATENCY_MS - 1);
    expect(answered).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(1);
    expect(answered).toHaveBeenCalled();
  });
});

describe("the auth gateway on the server", () => {
  it("reads the session from the request's cookie, at once", async () => {
    vi.stubEnv("SSR", true);
    server.cookies.set(SESSION_COOKIE, await sessionValueFor(DEMO_EMAILS.signsIn));

    await expect(readSession(startAuthGateway())).resolves.toMatchObject({ user: { email: DEMO_EMAILS.signsIn } });
  });

  it("is signed out without the cookie, and with a cookie that is not a session", async () => {
    vi.stubEnv("SSR", true);
    const gateway = startAuthGateway();

    await expect(readSession(gateway)).resolves.toBeNull();
    server.cookies.set(SESSION_COOKIE, "not a session");
    await expect(readSession(gateway)).resolves.toBeNull();
  });

  it("leaves changing the session to the browser", async () => {
    vi.stubEnv("SSR", true);

    await expect(startAuthGateway().signIn({ email: DEMO_EMAILS.signsIn, password: DEMO_PASSWORD })).rejects.toThrow(
      ServerCookieWriteError,
    );
  });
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
    expect(rootSession()).toMatchObject({ user: { email: DEMO_EMAILS.signsIn } });
    vi.unstubAllGlobals();
  });
});
